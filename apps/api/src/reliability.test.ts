import type { AddressInfo } from "node:net";
import { expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import { app } from "./app";
import { Insurance } from "./db";
import { shutdown } from "./shutdown";
it("logs server errors with an id and without their message", async () => {
  const output = vi.spyOn(console, "error").mockImplementation(() => {});
  const find = vi.spyOn(Insurance, "find").mockImplementation(() => {
    throw new Error("private ana@example.com");
  });
  const res = await request(app).get("/api/v1/insurance?q=private").expect(500);
  const line = output.mock.calls[0][0] as string;
  output.mockRestore();
  find.mockRestore();
  expect(res.body).toEqual({
    error: "SERVER",
    requestId: res.headers["x-request-id"],
  });
  expect(JSON.parse(line)).toMatchObject({
    level: "error",
    requestId: res.body.requestId,
    path: "/api/v1/insurance",
    name: "Error",
  });
  expect(line).not.toContain("private");
});
async function slowServer(ms: number) {
  const slow = express();
  let arrived = () => {};
  const started = new Promise<void>((done) => (arrived = done));
  slow.get("/", (_, res) => {
    arrived();
    setTimeout(() => res.send("done"), ms);
  });
  const server = slow.listen(0, "127.0.0.1");
  await new Promise((done) => server.once("listening", done));
  const url = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  return { server, url, started };
}
it("finishes active requests before releasing resources", async () => {
  const { server, url, started } = await slowServer(200);
  const order: string[] = [];
  const active = fetch(url)
    .then((r) => r.text())
    .then((text) => order.push(text));
  await started;
  await shutdown(server, async () => order.push("released"));
  await active;
  expect(order).toEqual(["done", "released"]);
  await expect(fetch(url)).rejects.toThrow();
});
it("does not wait forever for a stuck request", async () => {
  const { server, url, started } = await slowServer(3000);
  const active = fetch(url).catch(() => "cut");
  await started;
  const release = vi.fn(async () => {});
  await shutdown(server, release, 100);
  expect(release).toHaveBeenCalledOnce();
  expect(await active).toBe("cut");
});
