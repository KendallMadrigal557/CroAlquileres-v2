import { randomBytes } from "node:crypto";
import type { Response } from "express";
import { localDemo } from "../config";
import { rated } from "./catalog";
import { Types } from "mongoose";
import bcrypt from "bcryptjs";
import { credentials, registration, password, id } from "@cro/shared";
import { z } from "zod";
import { User, Session, Property, Review, Reset } from "../db";
import {
  api,
  auth,
  hashToken,
  signedIn,
  clearWebSession,
  Problem,
} from "../http";
import { background, sendReset } from "../mail";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";
const limit = rateLimit({
  windowMs: 60000,
  limit: 20,
  message: { error: "RATE_LIMIT" },
});
// Only wrong passwords count, whichever address they come from.
const failures = {
  windowMs: 15 * 60000,
  limit: 10,
  message: { error: "TOO_MANY_ATTEMPTS" },
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_: unknown, res: Response) =>
    ![401, 403].includes(res.statusCode),
};
const loginLimit = rateLimit({
  ...failures,
  keyGenerator: (req) => {
    const email = credentials.shape.email.safeParse(req.body?.email);
    return email.success ? email.data : ipKeyGenerator(req.ip ?? "");
  },
});
const passwordLimit = rateLimit({
  ...failures,
  keyGenerator: (_, res) => res.locals.uid,
});
// Compared when the email is unknown so both failures take the same time.
const decoy = bcrypt.hashSync(randomBytes(16).toString("hex"), 12);
api.post("/auth/register", limit, async (req, res) => {
  const { name, email, password } = registration.parse(req.body);
  if (email.endsWith("@demo.test")) throw new Problem(400, "INVALID");
  const user = await User.create({
    name,
    email,
    hash: await bcrypt.hash(password, 12),
  });
  await signedIn(req, res, user, 201);
});
api.post("/auth/login", limit, loginLimit, async (req, res) => {
  const { email, password } = credentials.parse(req.body);
  const user = await User.findOne({ email });
  const valid = await bcrypt.compare(password, user?.hash ?? decoy);
  if (!user || !valid || (!localDemo && email.endsWith("@demo.test")))
    throw new Problem(401, "LOGIN");
  await signedIn(req, res, user, 200);
});
const resetLimit = rateLimit({
  windowMs: 3600000,
  limit: 5,
  message: { error: "TOO_MANY_ATTEMPTS" },
  keyGenerator: (req) => {
    const email = credentials.shape.email.safeParse(req.body?.email);
    return email.success ? email.data : ipKeyGenerator(req.ip ?? "");
  },
});
api.post("/auth/forgot", limit, resetLimit, async (req, res) => {
  const { email } = credentials.pick({ email: true }).parse(req.body);
  // Answering first hides whether the account exists.
  res.sendStatus(204);
  background("password_reset", async () => {
    const user = await User.findOne({ email });
    if (!user || (!localDemo && email.endsWith("@demo.test"))) return;
    const token = randomBytes(32).toString("hex");
    await Reset.deleteMany({ userId: user.id });
    await Reset.create({
      digest: hashToken(token),
      authVersion: user.authVersion,
      userId: user.id,
      expiresAt: new Date(Date.now() + 30 * 60000),
    });
    await sendReset(user, token);
  });
});
api.post("/auth/reset", limit, async (req, res) => {
  const data = z
    .object({ token: z.string().regex(/^[a-f0-9]{64}$/), password })
    .parse(req.body);
  // Deleting the token while reading it makes the link work only once.
  const reset = await Reset.findOneAndDelete({
    digest: hashToken(data.token),
    expiresAt: { $gt: new Date() },
  });
  if (!reset) throw new Problem(400, "RESET_EXPIRED");
  const hash = await bcrypt.hash(data.password, 12);
  const user = await User.findOneAndUpdate(
    { _id: reset.userId, authVersion: reset.authVersion },
    { $set: { hash }, $inc: { authVersion: 1 } },
  );
  if (!user) throw new Problem(400, "RESET_EXPIRED");
  await Reset.deleteMany({ userId: user.id });
  await Session.deleteMany({ userId: user.id });
  loginLimit.resetKey(user.email);
  res.sendStatus(204);
});
api.get("/me", auth, (_, res) => {
  const { name, email, favorites } = res.locals.user;
  res.json({ name, email, favorites });
});
api.delete("/auth/session", auth, async (req, res) => {
  clearWebSession(req, res);
  await Session.deleteOne({ _id: res.locals.sid });
  res.sendStatus(204);
});
api.put("/me/password", auth, limit, passwordLimit, async (req, res) => {
  const data = z.object({ current: password, password }).parse(req.body);
  const user = await User.findById(res.locals.uid).orFail();
  if (!(await bcrypt.compare(data.current, user.hash)))
    throw new Problem(403, "LOGIN");
  const hash = await bcrypt.hash(data.password, 12);
  const changed = await User.updateOne(
    { _id: user._id, authVersion: res.locals.user.authVersion },
    { $set: { hash }, $inc: { authVersion: 1 } },
  );
  if (!changed.modifiedCount) throw new Problem(401, "AUTH");
  await Reset.deleteMany({ userId: user.id });
  await Session.deleteMany({ userId: user.id });
  clearWebSession(req, res);
  res.sendStatus(204);
});
api.put("/me/favorites/:id", auth, async (req, res) => {
  const propertyId = id.parse(req.params.id);
  const { saved } = z.object({ saved: z.boolean() }).parse(req.body);
  if (
    saved &&
    !(await Property.exists({ _id: propertyId, published: { $ne: false } }))
  )
    throw new Problem(404, "NOT_FOUND");
  await User.updateOne(
    { _id: res.locals.uid },
    saved
      ? { $addToSet: { favorites: propertyId } }
      : { $pull: { favorites: propertyId } },
  );
  res.sendStatus(204);
});
api.get("/me/favorites", auth, async (_, res) => {
  res.json(
    await rated({
      _id: {
        $in: res.locals.user.favorites.map(
          (v: string) => new Types.ObjectId(v),
        ),
      },
    }),
  );
});
api.patch("/me", auth, async (req, res) => {
  const { name } = registration.pick({ name: true }).parse(req.body);
  await User.updateOne({ _id: res.locals.uid }, { name });
  await Review.updateMany({ userId: res.locals.uid }, { author: name });
  res.sendStatus(204);
});
api.get("/me/reviews", auth, async (_, res) => {
  const rows = await Review.find({ userId: res.locals.uid })
    .sort({ updatedAt: -1 })
    .lean();
  const homes = await Property.find({
    _id: { $in: rows.map((r) => r.propertyId) },
  }).select("name");
  const names = new Map(homes.map((h) => [h.id, h.name]));
  res.json(rows.map((r) => ({ ...r, name: names.get(r.propertyId) })));
});
