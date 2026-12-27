import express from "express";
import { rateLimit } from "express-rate-limit";
import sharp from "sharp";
import { Types } from "mongoose";
import {
  dates,
  id,
  listing,
  today,
  MAX_PHOTOS,
  type HostStay,
  type HostMonth,
  nights,
} from "@cro/shared";
import { expire, range } from "../calendar";
import { Insurance, Photo, Property, Stay, User } from "../db";
import { api, auth, Problem } from "../http";
import { perAccount } from "../security";
const MAX_HOMES = 20;
const uploads = rateLimit({
  windowMs: 10 * 60000,
  limit: 40,
  message: { error: "RATE_LIMIT" },
  keyGenerator: (_, res) => res.locals.uid,
});
// Someone else's home answers the same as a missing one.
async function owned(propertyId: unknown, ownerId: string) {
  const home = await Property.findOne({ _id: id.parse(propertyId), ownerId });
  if (!home) throw new Problem(404, "NOT_FOUND");
  return home;
}
api.get("/host/summary", auth, async (req, res) => {
  const month = req.query.month;
  if (typeof month !== "string" || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))
    throw new Problem(400, "INVALID");
  const start = month + "-01";
  const next = new Date(start);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const end = next.toISOString().slice(0, 10);
  const homes = await Property.find({ ownerId: res.locals.uid }).select("_id");
  const rows = new Map<string, HostMonth>();
  for (const h of homes)
    rows.set(h.id, {
      propertyId: h.id,
      booked: 0,
      blocked: 0,
      available: nights(start, end),
      revenue: 0,
      arrivals: 0,
    });
  const stays = await Stay.find({
    propertyId: { $in: [...rows.keys()] },
    start: { $lt: end },
    end: { $gt: start },
    status: { $in: ["blocked", "confirmed"] },
  })
    .select("propertyId start end status total insurancePrice insuranceId")
    .lean();
  // Older demo stays predate the insurance price snapshot.
  const legacy = stays
    .filter((x) => x.insuranceId && x.insurancePrice == null)
    .map((x) => x.insuranceId);
  const rates = new Map(
    (legacy.length ? await Insurance.find({ _id: { $in: legacy } }) : []).map(
      (p) => [p.id, p.price],
    ),
  );
  for (const stay of stays) {
    const row = rows.get(stay.propertyId)!;
    const n = nights(
      stay.start < start ? start : stay.start,
      stay.end > end ? end : stay.end,
    );
    if (stay.status === "blocked") {
      row.blocked += n;
      row.available -= n;
      continue;
    }
    row.booked += n;
    if (stay.start >= start) {
      row.arrivals++;
      row.revenue +=
        (stay.total ?? 0) -
        (stay.insurancePrice ?? rates.get(stay.insuranceId ?? "") ?? 0);
    }
  }
  res.json([...rows.values()]);
});
api.get("/host/properties", auth, async (_, res) => {
  res.json(
    await Property.find({ ownerId: res.locals.uid })
      .select("-ownerId")
      .sort({ name: 1 }),
  );
});
api.post("/host/properties", auth, perAccount(12), async (req, res) => {
  const data = listing.parse(req.body);
  const ownerId: string = res.locals.uid;
  if ((await Property.countDocuments({ ownerId })) >= MAX_HOMES)
    throw new Problem(409, "TOO_MANY");
  const home = await Property.create({ ...data, ownerId });
  // Checked again so parallel requests cannot exceed the limit.
  if ((await Property.countDocuments({ ownerId })) > MAX_HOMES) {
    await Property.deleteOne({ _id: home._id });
    throw new Problem(409, "TOO_MANY");
  }
  res.status(201).json({ _id: home.id });
});
api.get("/host/properties/:id", auth, async (req, res) => {
  const { ownerId: _, ...home } = (
    await owned(req.params.id, res.locals.uid)
  ).toObject();
  res.json(home);
});
api.put("/host/properties/:id", auth, async (req, res) => {
  const data = listing.parse(req.body);
  const home = await owned(req.params.id, res.locals.uid);
  await Property.updateOne(
    { _id: home._id, ownerId: res.locals.uid },
    { $set: data },
  );
  res.sendStatus(204);
});
api.post(
  "/host/properties/:id/photos",
  auth,
  uploads,
  express.raw({ type: ["image/*", "application/octet-stream"], limit: "10mb" }),
  async (req, res) => {
    const home = await owned(req.params.id, res.locals.uid);
    if (home.photos.length >= MAX_PHOTOS) throw new Problem(409, "TOO_MANY");
    if (!Buffer.isBuffer(req.body)) throw new Problem(400, "PHOTO");
    let data: Buffer;
    try {
      const image = sharp(req.body, { limitInputPixels: 50_000_000 });
      const { format } = await image.metadata();
      if (!["jpeg", "png", "webp"].includes(format ?? "")) throw Error();
      // Encoding again removes metadata such as the GPS position.
      data = await image
        .rotate()
        .resize(1600, 1200, { fit: "inside", withoutEnlargement: true })
        .flatten({ background: "white" })
        .jpeg({ quality: 80 })
        .toBuffer();
    } catch {
      throw new Problem(400, "PHOTO");
    }
    const photo = await Photo.create({ propertyId: home.id, data });
    const added = await Property.updateOne(
      {
        _id: home._id,
        ownerId: res.locals.uid,
        ["photos." + (MAX_PHOTOS - 1)]: { $exists: false },
      },
      { $push: { photos: photo.id } },
    );
    if (!added.modifiedCount) {
      await Photo.deleteOne({ _id: photo._id });
      throw new Problem(409, "TOO_MANY");
    }
    res.status(201).json({ _id: photo.id });
  },
);
api.delete("/host/properties/:id/photos/:photo", auth, async (req, res) => {
  const home = await owned(req.params.id, res.locals.uid);
  const photo = id.parse(req.params.photo);
  await Property.updateOne({ _id: home._id }, { $pull: { photos: photo } });
  await Photo.deleteOne({ _id: photo, propertyId: home.id });
  res.sendStatus(204);
});
api.get("/photos/:id", async (req, res) => {
  const photo = await Photo.findById(id.parse(req.params.id));
  if (
    !photo ||
    !(await Property.exists({
      _id: photo.propertyId,
      photos: photo.id,
      published: { $ne: false },
    }))
  )
    throw new Problem(404, "NOT_FOUND");
  res
    .set({
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      // The development web app and the API use different origins.
      "Cross-Origin-Resource-Policy": "cross-origin",
    })
    .send(photo.data);
});
api.get("/host/properties/:id/stays", auth, async (req, res) => {
  const home = await owned(req.params.id, res.locals.uid);
  await expire();
  const stays = await Stay.find({
    propertyId: home.id,
    status: { $in: ["pending", "confirmed", "blocked"] },
    end: { $gte: today() },
  }).sort({ start: 1 });
  const guests = await User.find({
    _id: { $in: stays.map((s) => new Types.ObjectId(s.userId)) },
  }).select("name");
  const names = new Map(guests.map((g) => [g.id, g.name]));
  res.json(
    stays.map((s): HostStay => ({
      _id: s.id,
      start: s.start,
      end: s.end,
      status: s.status as HostStay["status"],
      ...(s.status === "blocked"
        ? {}
        : {
            guests: s.guests ?? undefined,
            total: s.total ?? undefined,
            guest: names.get(s.userId),
          }),
    })),
  );
});
// A block uses the same unique night index as a booking, so they can never overlap.
api.post("/host/properties/:id/blocks", auth, async (req, res) => {
  const home = await owned(req.params.id, res.locals.uid);
  const { start, end } = dates.parse(req.body);
  const occupied = range(start, end, 365);
  await expire();
  const block = await Stay.create({
    userId: res.locals.uid,
    propertyId: home.id,
    name: home.name,
    start,
    end,
    occupied,
    status: "blocked",
  });
  res.status(201).json({ _id: block.id });
});
api.delete("/host/blocks/:id", auth, async (req, res) => {
  const { deletedCount } = await Stay.deleteOne({
    _id: id.parse(req.params.id),
    userId: res.locals.uid,
    status: "blocked",
  });
  if (!deletedCount) throw new Problem(404, "NOT_FOUND");
  res.sendStatus(204);
});
