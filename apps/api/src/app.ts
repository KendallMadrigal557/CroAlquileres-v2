import { fileURLToPath } from "node:url";
import express, { type ErrorRequestHandler } from "express";
import cors from "cors";
import swagger from "swagger-ui-express";
import { ZodError } from "zod";
import mongoose from "mongoose";
import { api, Problem } from "./http";
import { config } from "./config";
import "./modules/accounts";
import "./modules/catalog";
import "./modules/bookings";
import "./modules/host";
import "./modules/exchange";
import "./modules/inbox";
import "./modules/receipt";
import { spec } from "./spec";
import { failure, requests } from "./log";
import { headers, noStore, traffic, origins, checkOrigin } from "./security";
export const app = express();
app.set("env", config.NODE_ENV);
app.set("trust proxy", config.TRUST_PROXY || false);
app.use("/api/v1", requests);
app.use(
  ...headers,
  cors({
    origin: origins,
    credentials: true,
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Cro-Web",
      "X-Cro-Session",
    ],
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"],
  }),
);
app.use("/api/v1", noStore, ...traffic, checkOrigin);
app.use(express.json({ limit: "16kb", inflate: false }));
app.get("/health", (_, res) => {
  const ok = mongoose.connection.readyState === 1;
  res.status(ok ? 200 : 503).json({ ok });
});
// The map of the API is only published outside production.
if (config.NODE_ENV !== "production") {
  app.get("/openapi.json", (_, res) => {
    res.json(spec);
  });
  app.use("/docs", swagger.serve, swagger.setup(spec));
}
app.use("/api/v1", api);
const web = fileURLToPath(new URL("../../mobile/dist/", import.meta.url));
app.use(express.static(web));
// Every address of the web app loads the same page, which then reads the path.
app.get(
  /^\/(alojamiento|favoritos|viajes|cuenta|ayuda|mensajes|notificaciones|configuracion|anfitrion|restablecer)(\/|$)/,
  (_, res) => res.sendFile("index.html", { root: web }),
);
app.use((_, res) => {
  res.status(404).json({ error: "NOT_FOUND" });
});
const errors: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err instanceof Problem) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err instanceof ZodError || err?.type === "entity.parse.failed") {
    res.status(400).json({ error: "INVALID" });
    return;
  }
  if (err?.code === 11000) {
    res.status(409).json({
      error: /\/(reservations|blocks)$/.test(req.path)
        ? "BOOKED"
        : req.path.includes("/host/")
          ? "NAME_TAKEN"
          : "DUPLICATE",
    });
    return;
  }
  if (err?.status === 413) {
    res.status(413).json({ error: "TOO_LARGE" });
    return;
  }
  // Malformed addresses and unsupported encodings are the client's mistake.
  if (err?.status >= 400 && err.status < 500) {
    res.status(err.status).json({ error: "INVALID" });
    return;
  }
  const { requestId } = res.locals;
  failure("request_failed", err, {
    requestId,
    method: req.method,
    path: req.path,
  });
  res.status(500).json({ error: "SERVER", requestId });
};
app.use(errors);
