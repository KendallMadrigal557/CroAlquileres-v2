import { afterAll, beforeAll, expect, it, vi } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { createServer, type AddressInfo } from "node:net";
import { listing, registration, review } from "@cro/shared";
import { app } from "./app";
import { settings } from "./config";
import { connect, Property, rejectDemoAccounts, Stay, User } from "./db";
import { api as router, issue } from "./http";
import { mailer } from "./mail";
const testDB = "cro_test_" + randomUUID().replaceAll("-", "");
const root = "/api/v1";
const api = request(app);
async function account(name: string) {
  const user = await User.create({
    name,
    email: name + "@example.com",
    hash: "x",
  });
  return {
    id: user.id as string,
    bearer: "Bearer " + (await issue(user.id)).token,
  };
}
beforeAll(() => connect("mongodb://127.0.0.1:27029/" + testDB), 20000);
afterAll(async () => {
  if (mongoose.connection.name === testDB)
    await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
it("requires a session on every route that is not public", async () => {
  const open = [
    "get /properties",
    "get /properties/:id",
    "get /properties/:id/availability",
    "get /properties/:id/calendar",
    "get /properties/:id/reviews",
    "get /locations",
    "get /insurance",
    "get /exchange",
    "get /photos/:id",
    "post /auth/register",
    "post /auth/login",
    "post /auth/forgot",
    "post /auth/reset",
  ];
  const routes = router.stack.flatMap(({ route }) =>
    route ? route.stack.map((layer) => layer.method + " " + route.path) : [],
  );
  const closed = [...new Set(routes)].filter((r) => !open.includes(r));
  expect(closed.length).toBeGreaterThan(15);
  for (const entry of closed) {
    const [method, path] = entry.split(" ");
    const url = root + path.replace(/:\w+/g, "a".repeat(24));
    const res = await api[method as "get"](url);
    expect([entry, res.status]).toEqual([entry, 401]);
  }
});
it("ignores or rejects roles, prices, owners and states sent by a client", async () => {
  const { id, bearer } = await account("mallory");
  const victim = await account("victim");
  await api
    .patch(root + "/me")
    .set("Authorization", bearer)
    .send({ name: "Mallory", role: "admin", email: "x@x.co", hash: "y" })
    .expect(204);
  const user = await User.findById(id).lean();
  expect(user).toMatchObject({ email: "mallory@example.com", hash: "x" });
  expect(user).not.toHaveProperty("role");
  const home = await Property.create({ name: "Casa", capacity: 2, price: 50 });
  const body = {
    propertyId: home.id,
    start: "2099-01-01",
    end: "2099-01-02",
    guests: 1,
  };
  for (const extra of [
    { total: 1 },
    { status: "confirmed" },
    { userId: victim.id },
  ])
    await api
      .post(root + "/reservations")
      .set("Authorization", bearer)
      .send({ ...body, ...extra })
      .expect(400);
  expect(await Stay.countDocuments()).toBe(0);
});
it("keeps links and hidden characters out of text sent to other people", () => {
  const name = (name: string) =>
    registration.shape.name.safeParse(name).success;
  for (const good of ["Ana María", "José O’Neill", "Ma. Fernanda", "Ñu-Ñez"])
    expect([good, name(good)]).toEqual([good, true]);
  for (const bad of [
    "Entrá a evil.com",
    "http://evil",
    "Ana\nPagá aquí",
    "Ana\u202eabc",
    "<b>Ana</b>",
  ])
    expect([bad, name(bad)]).toEqual([bad, false]);
  const title = (v: string) => listing.shape.name.safeParse(v).success;
  expect(title("Casa #2, Km 2.5")).toBe(true);
  for (const bad of [
    "Gratis en www.evil.co",
    "Pagá en banco24.com",
    "Pagá en pago-1.co/x",
    "Pagá en evil。com",
    "Escribí a yo@b1.co",
    "Pagá en 10.0.0.1/x",
    "Casa Brisa\u200b!",
  ])
    expect([bad, title(bad)]).toEqual([bad, false]);
  const comment = (v: string) => review.shape.comment.safeParse(v).success;
  expect(comment("Muy bien.\nVolveré.")).toBe(true);
  expect(comment("Bien\u0000")).toBe(false);
});
it("never sends production mail without encryption", async () => {
  let received = "";
  const server = createServer((socket) => {
    let body = false;
    socket.on("error", () => {});
    socket.write("220 test\r\n");
    socket.on("data", (chunk) => {
      const text = chunk.toString();
      received += text;
      if (body && !text.includes("\r\n.\r\n")) return;
      const start = !body && /^DATA/i.test(text);
      body = start;
      socket.write(start ? "354 go\r\n" : "250 ok\r\n");
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const url = "smtp://127.0.0.1:" + (server.address() as AddressInfo).port;
  const mail = { to: "ana@example.com", subject: "x", text: "secret-link" };
  await expect(mailer(url, true).sendMail(mail)).rejects.toThrow();
  expect(received).not.toContain("secret-link");
  // Local mail catchers have no certificate.
  await mailer(url, false).sendMail(mail);
  expect(received).toContain("secret-link");
  server.close();
}, 20000);
it("sends strict headers and keeps answers out of caches", async () => {
  const res = await api
    .get(root + "/properties")
    .set("Origin", "https://evil.example");
  expect(res.headers).toMatchObject({
    "x-frame-options": "DENY",
    "x-content-type-options": "nosniff",
    "cache-control": "no-store",
    "permissions-policy": expect.stringContaining("camera=()"),
    "strict-transport-security": expect.stringContaining("max-age=31536000"),
  });
  const csp = res.headers["content-security-policy"];
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toMatch(/script-src 'self';/);
  expect(res.headers).not.toHaveProperty("access-control-allow-origin");
  expect(res.headers).not.toHaveProperty("x-powered-by");
});
it("answers malformed requests with a plain client error", async () => {
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  const address = await api.get(root + "/photos/%E0%A4%A");
  const charset = await api
    .post(root + "/auth/login")
    .set("Content-Type", "application/json; charset=foo")
    .send("{}");
  expect([address.status, address.body]).toEqual([400, { error: "INVALID" }]);
  expect([charset.status, charset.body]).toEqual([415, { error: "INVALID" }]);
  expect(quiet).not.toHaveBeenCalled();
  quiet.mockRestore();
});
it("refuses unsafe production settings", () => {
  const issues = (env: object) =>
    settings
      .safeParse({ NODE_ENV: "production", ...env })
      .error?.issues.map((i) => i.path[0]);
  expect(issues({})).toBeUndefined();
  expect(
    issues({ MONGO_URL: "mongodb+srv://u:p@db.example/cro?tls=false" }),
  ).toEqual(["MONGO_URL"]);
  expect(issues({ MONGO_URL: "mongodb://db.example:27017/cro" })).toEqual([
    "MONGO_URL",
  ]);
  expect(
    issues({ MONGO_URL: "mongodb+srv://u:p@db.example/cro" }),
  ).toBeUndefined();
  expect(issues({ SMTP_URL: "smtps://u:p@mail.example" })).toEqual([
    "PUBLIC_URL",
  ]);
  expect(
    settings.safeParse({
      NODE_ENV: "development",
      MONGO_URL: "mongodb://mongo:27017/cro_v2",
    }).success,
  ).toBe(true);
});
it("isolates web sessions, rejects foreign origins and revokes on logout", async () => {
  const body = {
    email: "webcheck@example.com",
    name: "Cliente Web",
    password: randomUUID() + "Aa1!",
  };
  const origin = "http://127.0.0.1:4100";
  await api
    .post(root + "/auth/register")
    .send({ ...body, email: "new@demo.test" })
    .expect(400);
  const result = await api
    .post(root + "/auth/register")
    .set("Origin", origin)
    .set("X-Cro-Web", "1")
    .send(body)
    .expect(201);
  expect(result.body.token).toBeUndefined();
  const selector = result.body.selector;
  expect(selector).toMatch(/^[a-f0-9]{24}$/);
  const header = String(result.headers["set-cookie"]?.[0]);
  expect(header).toContain("HttpOnly");
  expect(header).toContain("SameSite=Strict");
  const cookie = header.split(";")[0];
  const pair = { "X-Cro-Session": selector, Cookie: cookie };
  await api
    .get(root + "/me")
    .set("Cookie", cookie)
    .expect(401);
  await api
    .get(root + "/me")
    .set("X-Cro-Session", selector)
    .expect(401);
  await api
    .delete(root + "/auth/session")
    .set(pair)
    .set("Origin", "https://foreign.example")
    .expect(403);
  await api
    .get(root + "/me")
    .set(pair)
    .expect(200);
  await api
    .delete(root + "/auth/session")
    .set(pair)
    .set("Origin", origin)
    .expect(204);
  await api
    .get(root + "/me")
    .set(pair)
    .expect(401);
});
it("hides the API map and refuses demo accounts in production", async () => {
  await rejectDemoAccounts();
  await User.create({ name: "Ana", email: "ana@demo.test", hash: "x" });
  await expect(rejectDemoAccounts()).rejects.toThrow("demo accounts");
  vi.resetModules();
  vi.stubEnv("NODE_ENV", "production");
  // Models are already registered in this process.
  vi.doMock("./db", () => ({}));
  const { app: live } = await import("./app");
  await request(live).get("/openapi.json").expect(404);
  await request(live).get("/docs/").expect(404);
  vi.unstubAllEnvs();
  vi.doUnmock("./db");
});
it("slows down a client that keeps sending changes", async () => {
  const results = [];
  for (let i = 0; i < 125; i++)
    results.push((await api.delete(root + "/auth/session")).status);
  expect(results[0]).toBe(401);
  expect(results.at(-1)).toBe(429);
  await api.get(root + "/locations").expect(200);
});
