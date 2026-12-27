import { beforeAll, afterAll, it, expect, vi } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { today, dayMs } from "@cro/shared";
import { app } from "./app";
import { settings } from "./config";
import { connect, Property, Stay, User } from "./db";
import { issue } from "./http";
const testDB = "cro_test_" + randomUUID().replaceAll("-", "");
const api = request(app);
const root = "/api/v1";
const password = randomUUID();
const day = (n: number) =>
  new Date(Date.parse(today()) + n * dayMs).toISOString().slice(0, 10);
let propertyId: string, hash: string;
async function account(name: string) {
  const email = name + "@example.com";
  const user = await User.create({ name, email, hash });
  const bearer = "Bearer " + (await issue(user.id)).token;
  return { id: user.id as string, email, bearer };
}
const reserve = (bearer: string, start: number, end = start + 1) =>
  api
    .post(root + "/reservations")
    .set("Authorization", bearer)
    .send({ propertyId, start: day(start), end: day(end), guests: 1 });
beforeAll(async () => {
  await connect("mongodb://127.0.0.1:27029/" + testDB);
  hash = await bcrypt.hash(password, 4);
  propertyId = (await Property.create({ name: "Casa", capacity: 2, price: 50 }))
    .id;
}, 20000);
afterAll(async () => {
  if (mongoose.connection.name === testDB)
    await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
it("defaults to production without trusting proxies", () => {
  expect(settings.parse({})).toMatchObject({
    NODE_ENV: "production",
    TRUST_PROXY: 0,
  });
});
it("blocks an account after repeated wrong passwords only", async () => {
  const [target, free] = [await account("target"), await account("free")];
  const login = (email: string, password: string) =>
    api.post(root + "/auth/login").send({ email, password });
  await login(target.email, password).expect(200);
  for (let i = 0; i < 10; i++)
    await login(target.email, randomUUID()).expect(401);
  const blocked = await login(target.email.toUpperCase(), password).expect(429);
  expect(blocked.body.error).toBe("TOO_MANY_ATTEMPTS");
  await login(free.email, password).expect(200);
}, 20000);
it("checks a password hash even when the email is unknown", async () => {
  const compare = vi.spyOn(bcrypt, "compare");
  await api
    .post(root + "/auth/login")
    .send({ email: "nobody@example.com", password })
    .expect(401);
  expect(compare).toHaveBeenCalledTimes(1);
  compare.mockRestore();
});
it("limits pending holds, also with parallel requests", async () => {
  const { id, bearer } = await account("holder");
  const results = await Promise.all(
    [1, 2, 3, 4, 5, 6].map((n) => reserve(bearer, n)),
  );
  expect(results.every((r) => [201, 429].includes(r.status))).toBe(true);
  expect(
    await Stay.countDocuments({ userId: id, status: "pending" }),
  ).toBeLessThanOrEqual(3);
  await Stay.deleteMany({ userId: id });
  for (const n of [1, 2, 3]) await reserve(bearer, n).expect(201);
  expect((await reserve(bearer, 4).expect(429)).body.error).toBe("HOLDS");
  await Stay.deleteMany({ userId: id });
});
it("stops an account from renewing expired holds all day", async () => {
  const { id, bearer } = await account("renewer");
  for (let i = 0; i < 10; i++) {
    await reserve(bearer, 10).expect(201);
    await Stay.updateMany({ userId: id }, { expiresAt: new Date(0) });
  }
  await reserve(bearer, 10).expect(429);
  const other = await account("other");
  await reserve(other.bearer, 10).expect(201);
});
it("limits how far ahead a stay can be booked", async () => {
  const { bearer } = await account("planner");
  await reserve(bearer, 364, 365).expect(201);
  await reserve(bearer, 365, 366).expect(400);
});
it("accepts reviews only after a completed confirmed stay", async () => {
  const { id, bearer } = await account("reviewer");
  const review = () =>
    api
      .put(root + "/properties/" + propertyId + "/reviews")
      .set("Authorization", bearer)
      .send({ rating: 5, comment: "Bien" });
  const stay = (
    status: "confirmed" | "cancelled",
    start: number,
    end: number,
  ) =>
    Stay.create({
      userId: id,
      propertyId,
      name: "Casa",
      start: day(start),
      end: day(end),
      status,
    });
  expect((await review().expect(403)).body.error).toBe("STAY_REQUIRED");
  await stay("cancelled", -5, -3);
  await stay("confirmed", -1, 1);
  await review().expect(403);
  await stay("confirmed", -2, 0);
  await review().expect(204);
});
