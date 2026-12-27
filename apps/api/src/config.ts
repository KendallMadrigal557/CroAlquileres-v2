import "dotenv/config";
import { readFileSync } from "node:fs";
import { z } from "zod";
const local = /^mongodb:\/\/(localhost|127\.0\.0\.1|\[::1\])[:/]/;
export const settings = z
  .object({
    PORT: z.coerce.number().int().positive().default(4100),
    HOST: z.string().default("127.0.0.1"),
    MONGO_URL: z.string().default("mongodb://127.0.0.1:27031/cro_v2"),
    MONGO_PASSWORD_FILE: z.string().optional(),
    DEMO_PASSWORD_FILE: z.string().optional(),
    WEB_ORIGINS: z
      .string()
      .default("http://localhost:8082,http://127.0.0.1:8082"),
    // Demo behavior must be requested explicitly.
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("production"),
    // Address of the web app, used in email links.
    PUBLIC_URL: z.url().default("http://127.0.0.1:4100"),
    SMTP_URL: z.string().optional(),
    MAIL_FROM: z.string().default("CroAlquileres <no-reply@localhost>"),
    // Leave it empty to hide prices in colones.
    EXCHANGE_URL: z.string().default("https://open.er-api.com/v6/latest/USD"),
    // Number of trusted reverse proxies in front of the API.
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  })
  .superRefine((env, ctx) => {
    for (const o of env.WEB_ORIGINS.split(",")
      .map((x) => x.trim())
      .filter(Boolean)) {
      try {
        const u = new URL(o);
        if (!["https:", "http:"].includes(u.protocol) || o !== u.origin)
          throw Error();
      } catch {
        ctx.addIssue({
          code: "custom",
          path: ["WEB_ORIGINS"],
          message: "Expected an explicit web origin",
        });
      }
    }
    if (env.NODE_ENV !== "production") return;
    if (
      [...new URLSearchParams(env.MONGO_URL.split("?")[1] ?? "").keys()].some(
        (k) => /^(tls|ssl)/i.test(k),
      )
    )
      ctx.addIssue({
        code: "custom",
        path: ["MONGO_URL"],
        message: "TLS is managed by the server",
      });
    // Messages name the setting only, never its value.
    if (
      !local.test(env.MONGO_URL) &&
      !/^mongodb(?:\+srv)?:\/\/[^:/@]+:[^/@]+@/.test(env.MONGO_URL) &&
      !env.MONGO_PASSWORD_FILE
    )
      ctx.addIssue({
        code: "custom",
        path: ["MONGO_URL"],
        message: "A remote database needs a user and password in production",
      });
    if (env.SMTP_URL && !env.PUBLIC_URL.startsWith("https://"))
      ctx.addIssue({
        code: "custom",
        path: ["PUBLIC_URL"],
        message: "Password reset links need an https address in production",
      });
  });
const parsed = settings.safeParse(process.env);
if (!parsed.success)
  throw Error(
    "Invalid server configuration: " +
      parsed.error.issues.map((x) => x.path[0]).join(","),
  );
export const config = parsed.data;
export const localDemo =
  config.NODE_ENV === "development" &&
  ((["127.0.0.1", "localhost", "::1"].includes(config.HOST) &&
    /^mongodb:\/\/(127\.0\.0\.1|localhost):27031\/cro_v2$/.test(
      config.MONGO_URL,
    )) ||
    (config.MONGO_URL === "mongodb://mongo:27017/cro_v2" &&
      config.DEMO_PASSWORD_FILE === "/run/secrets/demo_password"));
export function databaseOptions() {
  const transport =
    config.NODE_ENV === "production"
      ? {
          tls: true,
          tlsAllowInvalidCertificates: false,
          tlsAllowInvalidHostnames: false,
        }
      : {};
  if (config.MONGO_PASSWORD_FILE) {
    const password = readFileSync(config.MONGO_PASSWORD_FILE, "utf8").trim();
    if (!password) throw Error("Missing database password");
    return {
      ...transport,
      user: "cro_api",
      pass: password,
      authSource: "cro_v2",
      authMechanism: "SCRAM-SHA-256" as const,
    };
  }
  if (!/^mongodb(?:\+srv)?:\/\/[^:/@]+:[^/@]+@/.test(config.MONGO_URL))
    throw Error("Database authentication required");
  return transport;
}
