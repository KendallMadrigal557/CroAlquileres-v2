import { beforeAll, afterAll, it, expect } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { app } from "./app";
import { connect, Property, Stay, Insurance, Session } from "./db";
import { hashToken } from "./http";
import { today, dayMs } from "@cro/shared";
const testDB = "cro_test_" + randomUUID().replaceAll("-", "");
const api = request(app);
const root = "/api/v1";
const day = (n: number) =>
  new Date(Date.parse(today()) + n * dayMs).toISOString().slice(0, 10);
const user = {
  name: "Test",
  email: "ana@example.com",
  password: randomUUID(),
};
let owner: string, other: string, propertyId: string, insuranceId: string;
beforeAll(async () => {
  await connect("mongodb://127.0.0.1:27029/" + testDB);
  propertyId = (
    await Property.create({
      name: "Casa A",
      capacity: 4,
      price: 80,
      province: "Limón",
      canton: "Uno",
      district: "Dos",
    })
  ).id;
  await Property.create({
    name: "Casa B",
    capacity: 3,
    price: 150,
    province: "Alajuela",
  });
  insuranceId = (await Insurance.create({ name: "Test", price: 20 })).id;
  const create = async (email: string) =>
    "Bearer " +
    (
      await api
        .post(root + "/auth/register")
        .send({ ...user, email })
        .expect(201)
    ).body.token;
  owner = await create(user.email);
  other = await create("luis@example.com");
}, 20000);
afterAll(async () => {
  if (mongoose.connection.name === testDB)
    await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
it("checks availability of API and docs", async () => {
  await api.get("/health").expect(200);
  expect(
    (await api.get("/openapi.json")).body.paths["/reservations"].post,
  ).toBeDefined();
});
it("validates registration, login, logout and private endpoints", async () => {
  await api.get(root + "/me").expect(401);
  await api
    .post(root + "/auth/register")
    .send({ email: "invalid" })
    .expect(400);
  await api
    .post(root + "/auth/login")
    .send({ ...user, password: randomUUID() })
    .expect(401);
  const res = await api
    .post(root + "/auth/login")
    .send(user)
    .expect(200);
  const token = "Bearer " + res.body.token;
  expect(
    (await api.get(root + "/me").set("Authorization", token)).body.hash,
  ).toBeUndefined();
  await api
    .delete(root + "/auth/session")
    .set("Authorization", token)
    .expect(204);
  await api
    .get(root + "/me")
    .set("Authorization", token)
    .expect(401);
});
it("filters, paginates and handles invalid input", async () => {
  const search = (q: object) => api.get(root + "/properties").query(q);
  expect((await search({ limit: 1, page: 2 })).body.items[0].price).toBe(150);
  expect(
    (await search({ province: "Limón", q: "casa", maxPrice: 100 })).body.total,
  ).toBe(1);
  expect((await search({ q: ".*" })).body.total).toBe(0);
  await search({ minPrice: 200, maxPrice: 1 }).expect(400);
  await api.get(root + "/properties/bad").expect(400);
});
it("keeps personal favorites separate and updates reviews", async () => {
  const fav = root + "/me/favorites";
  for (const saved of [true, true])
    await api
      .put(fav + "/" + propertyId)
      .set("Authorization", owner)
      .send({ saved })
      .expect(204);
  expect((await api.get(fav).set("Authorization", owner)).body).toHaveLength(1);
  expect((await api.get(fav).set("Authorization", other)).body).toHaveLength(0);
  const reviews = root + "/properties/" + propertyId + "/reviews";
  const session = await Session.findOne({
    digest: hashToken(owner.replace("Bearer ", "")),
  }).orFail();
  await Stay.create({
    userId: session.userId,
    propertyId,
    name: "Casa A",
    start: day(-3),
    end: day(-1),
    status: "confirmed",
  });
  for (const rating of [3, 5])
    await api
      .put(reviews)
      .set("Authorization", owner)
      .send({ rating, comment: "Bien" })
      .expect(204);
  expect(
    (await api.get(reviews)).body.map((x: { rating: number }) => x.rating),
  ).toEqual([5]);
});
it("matches accents, exposes aggregated ratings and lists personal reviews", async () => {
  const found = await api
    .get(root + "/properties")
    .query({ q: "limon", guests: 4, sort: "rating" })
    .expect(200);
  expect(found.body.items).toMatchObject([
    { name: "Casa A", rating: 5, reviewCount: 1 },
  ]);
  await api
    .patch(root + "/me")
    .set("Authorization", owner)
    .send({ name: "Ana Test" })
    .expect(204);
  const reviews = await api
    .get(root + "/me/reviews")
    .set("Authorization", owner)
    .expect(200);
  expect(reviews.body).toMatchObject([
    { propertyId, name: "Casa A", author: "Ana Test" },
  ]);
});
const reserve = (a: number, b: number, extra = {}) =>
  api
    .post(root + "/reservations")
    .set("Authorization", owner)
    .send({ propertyId, start: day(a), end: day(b), guests: 2, ...extra });
const action = (id: string, method: string, token = owner) =>
  api
    .post(root + "/reservations/" + id + "/" + method)
    .set("Authorization", token);
it("rejects invalid dates, excess guests and client prices", async () => {
  await reserve(1, 1).expect(400);
  await reserve(-1, 3).expect(400);
  await reserve(1, 32).expect(400);
  await reserve(1, 3, { guests: 5 }).expect(400);
  await reserve(1, 3, { total: 1 }).expect(400);
});
it("atomically holds nights, protects ownership and releases cancelled dates", async () => {
  const results = await Promise.all([
    reserve(2, 4, { insuranceId }),
    reserve(3, 5, { insuranceId }),
  ]);
  expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  const stay = results.find((r) => r.status === 201)!.body;
  expect(stay.total).toBe(180);
  const available = async () =>
    (
      await api
        .get(root + "/properties/" + propertyId + "/availability")
        .query({ start: day(3), end: day(4) })
    ).body.available;
  const calendar = async () =>
    (
      await api
        .get(root + "/properties/" + propertyId + "/calendar")
        .query({ start: day(3), end: day(4) })
        .expect(200)
    ).body;
  expect(await calendar()).toEqual([day(3)]);
  expect(await available()).toBe(false);
  await action(stay._id, "cancel", other).expect(409);
  await action(stay._id, "confirm").expect(200);
  await action(stay._id, "confirm").expect(409);
  await action(stay._id, "cancel").expect(200);
  expect(await calendar()).toEqual([]);
  expect(await available()).toBe(true);
  await reserve(3, 4).expect(201);
  await reserve(4, 5).expect(201);
});
it("expires unpaid holds", async () => {
  const id = (await reserve(8, 10).expect(201)).body._id;
  await Stay.updateOne({ _id: id }, { expiresAt: new Date(0) });
  await action(id, "confirm").expect(409);
  await reserve(8, 10).expect(201);
});
it("revokes sessions on password change", async () => {
  await api
    .put(root + "/me/password")
    .set("Authorization", other)
    .send({ current: user.password, password: randomUUID() })
    .expect(204);
  await api
    .get(root + "/me")
    .set("Authorization", other)
    .expect(401);
});
