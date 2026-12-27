import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { config } from "./config";
export const headers: RequestHandler[] = [
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'none'"],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        frameSrc: ["https://www.openstreetmap.org"],
        imgSrc: ["'self'", "data:"],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'"],
        scriptSrcAttr: ["'none'"],
        // React Native Web writes its styles in the page.
        styleSrc: ["'self'", "'unsafe-inline'"],
        // Local demos use plain HTTP.
        ...(config.NODE_ENV === "production"
          ? { upgradeInsecureRequests: [] }
          : {}),
      },
    },
    hsts: { maxAge: 31536000, includeSubDomains: true },
    referrerPolicy: { policy: "no-referrer" },
    frameguard: { action: "deny" },
  }),
  (_, res, next) => {
    res.setHeader(
      "Permissions-Policy",
      "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
    );
    next();
  },
];
// Answers can hold personal data. Public photos set their own policy.
export const noStore: RequestHandler = (_, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
};
const perMinute = (limit: number, reads: boolean) =>
  rateLimit({
    windowMs: 60000,
    limit,
    message: { error: "RATE_LIMIT" },
    skip: (req) => !reads && ["GET", "HEAD", "OPTIONS"].includes(req.method),
  });
// Sign-in, passwords, holds and uploads have stricter limits of their own.
export const traffic = [perMinute(600, true), perMinute(120, false)];

export const origins = [
  ...new Set([
    new URL(config.PUBLIC_URL).origin,
    ...config.WEB_ORIGINS.split(",")
      .map((o) => o.trim())
      .filter(Boolean),
    ...(config.NODE_ENV === "production"
      ? []
      : ["http://127.0.0.1:" + config.PORT, "http://localhost:" + config.PORT]),
  ]),
];
export const checkOrigin: RequestHandler = (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.get("origin");
  // Native clients use explicit bearer tokens and have no browser Origin.
  if (
    (origin !== undefined && !origins.includes(origin)) ||
    (!origin && req.get("sec-fetch-site") === "cross-site")
  ) {
    res.status(403).json({ error: "ORIGIN" });
    return;
  }
  next();
};
export const perAccount = (limit: number) =>
  rateLimit({
    windowMs: 60000,
    limit,
    keyGenerator: (_, res) => res.locals.uid,
    message: { error: "RATE_LIMIT" },
  });
