import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));
vi.mock("expo-secure-store", () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => {},
  deleteItemAsync: async () => {},
}));
let server: Server;
let client: typeof import("./client");
beforeAll(async () => {
  server = createServer((req, res) => {
    res.statusCode = 401;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({ error: req.url === "/auth/login" ? "LOGIN" : "AUTH" }),
    );
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  process.env.EXPO_PUBLIC_API_URL =
    "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  client = await import("./client");
});
afterAll(() => void server.close());
it("reports an expired session once, even with parallel requests", async () => {
  const expired = vi.fn();
  client.onExpired(expired);
  await client.write("old");
  await Promise.allSettled([client.send("/me"), client.send("/reservations")]);
  expect(expired).toHaveBeenCalledTimes(1);
});
it("ignores wrong passwords, signing out and replaced sessions", async () => {
  const expired = vi.fn();
  client.onExpired(expired);
  await client.write("old");
  await expect(client.send("/auth/login", "POST")).rejects.toThrow();
  await expect(client.send("/auth/session", "DELETE")).rejects.toThrow();
  const late = client.send("/me");
  await client.write("new");
  await expect(late).rejects.toThrow();
  expect(expired).not.toHaveBeenCalled();
});
