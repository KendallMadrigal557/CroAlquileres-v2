import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import { config } from "./config";
type Fields = Record<string, unknown>;
const write = (level: string, event: string, fields: Fields) =>
  JSON.stringify({ time: new Date().toISOString(), level, event, ...fields });
export const info = (event: string, fields: Fields = {}) => {
  if (config.NODE_ENV !== "test") console.log(write("info", event, fields));
};
// Error messages can carry user data, so only the type, code and call sites are kept.
export const failure = (event: string, err: unknown, fields: Fields = {}) => {
  const e = err instanceof Error ? err : undefined;
  console.error(
    write("error", event, {
      ...fields,
      name: e?.name ?? typeof err,
      code: (e as { code?: unknown } | undefined)?.code,
      at: e?.stack
        ?.split("\n")
        .filter((line) => /^\s+at /.test(line))
        .slice(0, 8)
        .map((line) => line.trim()),
    }),
  );
};
// Query strings, bodies and addresses are left out on purpose.
export const requests: RequestHandler = (req, res, next) => {
  const requestId = randomUUID();
  const start = performance.now();
  const { method } = req;
  const path = req.originalUrl.split("?")[0];
  res.locals.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);
  res.on("close", () =>
    info("request", {
      requestId,
      method,
      path,
      status: res.statusCode,
      completed: res.writableFinished,
      ms: Math.round(performance.now() - start),
    }),
  );
  next();
};
