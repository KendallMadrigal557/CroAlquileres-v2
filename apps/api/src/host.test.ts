import { afterAll, beforeAll, expect, it, vi } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { dayMs, listing, quote, today } from "@cro/shared";
import { app } from "./app";
import { connect, Photo, Property, Stay, User } from "./db";
import { issue } from "./http";
import { outbox, remind } from "./mail";
const testDB = "cro_test_" + randomUUID().replaceAll("-", "");
const root = "/api/v1";
const api = request(app);
const day = (n: number) =>
  new Date(Date.parse(today()) + n * dayMs).toISOString().slice(0, 10);
const home = (changes = {}) => ({
  name: "Casa " + randomUUID().slice(0, 8),
  description: "Una casa de prueba con espacio para descansar.",
  province: "Limón",
  canton: "Talamanca",
  district: "Cahuita",
  price: 100,
  capacity: 4,
  rooms: 2,
  baths: 1,
  amenities: ["wifi"],
  checkIn: "15:00",
  checkOut: "11:00",
  rules: "",
  location: { lat: 9.73456, lng: -82.84567 },
  seasons: [],
  weeklyDiscount: 0,
  published: true,
  ...changes,
});
async function account(name: string) {
  const user = await User.create({
    name,
    email: name + "@example.com",
    hash: await bcrypt.hash("Test123456789", 4),
  });
  return {
    id: user.id as string,
    bearer: "Bearer " + (await issue(user.id)).token,
  };
}
type Method = "get" | "post" | "put" | "delete";
const call = (who: { bearer: string }, method: Method, path: string) =>
  api[method](root + path).set("Authorization", who.bearer);
const publish = async (who: { bearer: string }, changes = {}) =>
  (await call(who, "post", "/host/properties").send(home(changes)).expect(201))
    .body._id as string;
let host: Awaited<ReturnType<typeof account>>;
let guest: typeof host;
beforeAll(async () => {
  await connect("mongodb://127.0.0.1:27029/" + testDB);
  [host, guest] = await Promise.all([account("host"), account("guest")]);
}, 20000);
afterAll(async () => {
  if (mongoose.connection.name === testDB)
    await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
it("prices each night by season and discounts whole weeks", () => {
  const rental = {
    price: 100,
    seasons: [
      { name: "Alta", start: "2027-01-03", end: "2027-01-05", price: 150 },
    ],
    weeklyDiscount: 10,
  };
  expect(quote(rental, "2027-01-02", "2027-01-06").total).toBe(500);
  expect(quote(rental, "2027-01-01", "2027-01-08")).toEqual({
    nights: 7,
    subtotal: 800,
    discount: 80,
    total: 720,
  });
});
it("rejects overlapping seasons and unknown fields", () => {
  const seasons = [
    { name: "Uno", start: "2027-01-01", end: "2027-02-01", price: 1 },
    { name: "Dos", start: "2027-01-31", end: "2027-03-01", price: 1 },
  ];
  expect(listing.safeParse(home({ seasons })).success).toBe(false);
  expect(listing.safeParse(home({ ownerId: "x" })).success).toBe(false);
  expect(listing.safeParse(home()).data?.location).toEqual({
    lat: 9.73,
    lng: -82.85,
  });
});
it("lets only the owner manage a rental and hides drafts", async () => {
  const id = await publish(host);
  const path = "/host/properties/" + id;
  await api.get(root + path).expect(401);
  await call(guest, "get", path).expect(404);
  await call(guest, "put", path).send(home()).expect(404);
  await call(guest, "get", path + "/stays").expect(404);
  await call(guest, "post", path + "/blocks")
    .send({ start: day(1), end: day(2) })
    .expect(404);
  await call(guest, "post", path + "/photos")
    .set("Content-Type", "image/png")
    .send(Buffer.from("x"))
    .expect(404);
  const shown = await api.get(root + "/properties/" + id).expect(200);
  expect(shown.body).not.toHaveProperty("ownerId");
  await call(host, "put", path)
    .send(home({ published: false }))
    .expect(204);
  await api.get(root + "/properties/" + id).expect(404);
  const dates = { start: day(1), end: day(2) };
  await api.get(root + "/properties/" + id + "/reviews").expect(404);
  for (const route of ["calendar", "availability"])
    await api
      .get(root + "/properties/" + id + "/" + route)
      .query(dates)
      .expect(404);
  await call(guest, "post", "/reservations")
    .send({ propertyId: id, guests: 1, ...dates })
    .expect(404);
  expect((await call(host, "get", path)).body.published).toBe(false);
});
it("names a repeated rental clearly", async () => {
  const name = "Casa Repetida";
  await publish(host, { name });
  const again = await call(host, "post", "/host/properties").send(
    home({ name }),
  );
  expect([again.status, again.body.error]).toEqual([409, "NAME_TAKEN"]);
});
it("stores clean photos, serves them and rejects other files", async () => {
  const id = await publish(host);
  const path = "/host/properties/" + id + "/photos";
  const image = await sharp({
    create: { width: 2000, height: 1000, channels: 3, background: "red" },
  })
    .withExif({ IFD0: { Copyright: "private" } })
    .jpeg()
    .toBuffer();
  expect((await sharp(image).metadata()).exif).toBeDefined();
  const upload = (body: Buffer) =>
    call(host, "post", path).set("Content-Type", "image/jpeg").send(body);
  const photo = (await upload(image).expect(201)).body._id;
  const served = await api.get(root + "/photos/" + photo).expect(200);
  expect(served.headers["content-type"]).toBe("image/jpeg");
  const meta = await sharp(served.body).metadata();
  expect([meta.width, meta.exif]).toEqual([1600, undefined]);
  await upload(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>")).expect(
    400,
  );
  await upload(Buffer.from("not an image")).expect(400);
  expect((await api.get(root + "/properties/" + id)).body.photos).toEqual([
    photo,
  ]);
  // Parallel uploads cannot exceed the limit or leave loose files.
  const more = await Promise.all(
    Array.from({ length: 9 }, () => upload(image)),
  );
  expect(more.filter((r) => r.status === 201)).toHaveLength(7);
  expect(await Photo.countDocuments({ propertyId: id })).toBe(8);
  await call(guest, "delete", path + "/" + photo).expect(404);
  await call(host, "delete", path + "/" + photo).expect(204);
  await api.get(root + "/photos/" + photo).expect(404);
}, 20000);
it("shares nights between blocks and bookings, and filters by dates", async () => {
  const id = await publish(host, { district: "Bloqueos", price: 80 });
  const blocks = "/host/properties/" + id + "/blocks";
  const found = async (start: number, end: number) =>
    (
      await api
        .get(root + "/properties")
        .query({ district: "Bloqueos", start: day(start), end: day(end) })
        .expect(200)
    ).body.total;
  const reserve = (who: typeof host, start: number, end: number) =>
    call(who, "post", "/reservations").send({
      propertyId: id,
      start: day(start),
      end: day(end),
      guests: 1,
    });
  const block = await call(host, "post", blocks)
    .send({ start: day(5), end: day(45) })
    .expect(201);
  await reserve(guest, 6, 8).expect(409);
  expect(await found(6, 8)).toBe(0);
  expect(await found(3, 5)).toBe(1);
  expect((await call(host, "get", "/reservations")).body).toEqual([]);
  await call(guest, "delete", "/host/blocks/" + block.body._id).expect(404);
  await call(
    host,
    "post",
    "/reservations/" + block.body._id + "/confirm",
  ).expect(409);
  await call(host, "delete", "/host/blocks/" + block.body._id).expect(204);
  expect((await reserve(host, 6, 8).expect(403)).body.error).toBe("OWN_HOME");
  const stay = (await reserve(guest, 6, 8).expect(201)).body;
  expect(stay.total).toBe(160);
  await call(host, "post", blocks)
    .send({ start: day(7), end: day(9) })
    .expect(409);
  const rows = (await call(host, "get", "/host/properties/" + id + "/stays"))
    .body;
  expect(rows).toMatchObject([{ guest: "guest", status: "pending" }]);
  expect(JSON.stringify(rows)).not.toContain("@");
  await api
    .get(root + "/properties")
    .query({ start: day(1) })
    .expect(400);
  outbox.length = 0;
  await call(guest, "post", "/reservations/" + stay._id + "/confirm").expect(
    200,
  );
  await vi.waitFor(() => expect(outbox).toHaveLength(2));
  expect(outbox.map((m) => m.to).sort()).toEqual([
    "guest@example.com",
    "host@example.com",
  ]);
  await call(guest, "post", "/reservations/" + stay._id + "/cancel").expect(
    200,
  );
  await vi.waitFor(() => expect(outbox).toHaveLength(4));
});
it("reminds a guest once, the day before arrival", async () => {
  const propertyId = await publish(host);
  const stay = (start: number, status: string) =>
    Stay.create({
      userId: guest.id,
      propertyId,
      name: "Casa",
      start: day(start),
      end: day(start + 1),
      status: status as "confirmed",
    });
  await Promise.all([
    stay(1, "confirmed"),
    stay(2, "confirmed"),
    stay(1, "cancelled"),
  ]);
  outbox.length = 0;
  await Promise.all([remind(), remind()]);
  await remind();
  expect(outbox).toHaveLength(1);
  expect(outbox[0].text).toContain("15:00");
});
it("resets a password with a link that works once", async () => {
  outbox.length = 0;
  const forgot = (email: string) =>
    api
      .post(root + "/auth/forgot")
      .send({ email })
      .expect(204);
  await forgot("nobody@example.com");
  await forgot("guest@example.com");
  await vi.waitFor(() => expect(outbox).toHaveLength(1));
  const token = outbox[0].text.match(/#([a-f0-9]{64})/)![1];
  const password = randomUUID();
  const reset = () => api.post(root + "/auth/reset").send({ token, password });
  await reset().expect(204);
  await call(guest, "get", "/me").expect(401);
  await api
    .post(root + "/auth/login")
    .send({ email: "guest@example.com", password })
    .expect(200);
  expect((await reset().expect(400)).body.error).toBe("RESET_EXPIRED");
}, 15000);
it("keeps the last exchange rate and tolerates a broken source", async () => {
  const source = vi.spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json({
      result: "success",
      time_last_update_unix: 1798243351,
      rates: { CRC: 442.9 },
    }),
  );
  const read = async () => (await api.get(root + "/exchange").expect(200)).body;
  expect(await read()).toEqual({ rate: 442.9, date: "2026-12-26" });
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 7 * 3600000 });
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  source.mockRejectedValue(new Error("offline"));
  expect((await read()).rate).toBe(442.9);
  expect(source).toHaveBeenCalledTimes(2);
  vi.useRealTimers();
  source.mockRestore();
  quiet.mockRestore();
});
it("keeps old homes without the new fields visible", async () => {
  const { insertedId } = await Property.collection.insertOne({
    name: "Antigua",
    price: 50,
    capacity: 2,
    province: "Heredia",
  });
  await api.get(root + "/properties/" + insertedId).expect(200);
});

it("counts monthly nights and arrival revenue only for the owner", async () => {
  const owner = await account("monthly");
  const visitor = await account("visitor");
  const id = await publish(owner);
  const base = {
    propertyId: id,
    name: "Casa",
    userId: guest.id,
    status: "confirmed",
    total: 212,
    insurancePrice: 12,
  };
  await Stay.insertMany([
    { ...base, start: "2032-01-31", end: "2032-02-02" },
    { ...base, start: "2032-02-28", end: "2032-03-01" },
    { ...base, start: "2032-02-12", end: "2032-02-15", status: "blocked" },
    { ...base, start: "2032-02-16", end: "2032-02-17", status: "cancelled" },
    { ...base, start: "2032-02-18", end: "2032-02-19", status: "pending" },
  ]);
  const path = "/host/summary?month=2032-02";
  expect((await call(owner, "get", path).expect(200)).body).toEqual([
    {
      propertyId: id,
      available: 26,
      booked: 3,
      blocked: 3,
      revenue: 200,
      arrivals: 1,
    },
  ]);
  expect(
    (await call(visitor, "get", path).expect(200)).body.some(
      (r: { propertyId: string }) => r.propertyId === id,
    ),
  ).toBe(false);
  await call(owner, "get", "/host/summary?month=2032-13").expect(400);
});

it("filters by all amenities and keeps threads, unread counts and receipts private", async () => {
  const a = await account("writer"),
    b = await account("reader"),
    outsider = await account("stranger");
  const propertyId = await publish(b, { amenities: ["wifi", "pets"] });
  const name = (await Property.findById(propertyId).orFail()).name;
  const search = (features: string) =>
    api.get(root + "/properties").query({ q: name, features });
  expect((await search("pets,wifi").expect(200)).body.total).toBe(1);
  expect((await search("pets,pool").expect(200)).body.total).toBe(0);
  await search("unknown").expect(400);
  const start = "/properties/" + propertyId + "/conversation";
  await call(b, "post", start).expect(403);
  const id = (await call(a, "post", start).expect(200)).body._id;
  expect((await call(a, "post", start)).body._id).toBe(id);
  const route = "/conversations/" + id;
  await call(a, "post", route).send({ body: "  " }).expect(400);
  await call(a, "post", route).send({ body: "¿Aceptan mascotas?" }).expect(201);
  await call(outsider, "get", route).expect(404);
  await call(outsider, "post", route).send({ body: "Hola" }).expect(404);
  expect((await call(b, "get", "/inbox")).body.threads[0].unread).toBe(1);
  const line = (await call(b, "get", route)).body.lines[0];
  expect(line.mine).toBe(false);
  await call(b, "post", route + "/read")
    .send({ last: line._id })
    .expect(204);
  expect((await call(b, "get", "/inbox")).body.threads[0].unread).toBe(0);
  await call(b, "post", route).send({ body: "Sí, con gusto." }).expect(201);
  expect((await call(a, "get", "/inbox")).body.threads[0].unread).toBe(1);
  const stay = (
    await call(a, "post", "/reservations")
      .send({ propertyId, start: day(12), end: day(14), guests: 2 })
      .expect(201)
  ).body._id;
  const path = "/reservations/" + stay;
  await call(a, "get", path + "/receipt").expect(404);
  await call(a, "post", path + "/confirm").expect(200);
  await call(outsider, "get", path + "/receipt").expect(404);
  const result = await call(a, "get", path + "/receipt").expect(200);
  expect(result.body.subarray(0, 5).toString()).toBe("%PDF-");
  expect((await call(a, "get", "/inbox")).body.alerts[0].seen).toBe(false);
  await call(a, "post", "/inbox/read").expect(204);
  expect((await call(a, "get", "/inbox")).body.alerts[0].seen).toBe(true);
  await call(a, "post", path + "/cancel").expect(200);
  await call(a, "get", path + "/receipt").expect(404);
}, 15000);
