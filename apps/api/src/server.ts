import { setInterval } from "node:timers";
import mongoose from "mongoose";
import { app } from "./app";
import { config, localDemo } from "./config";
import { connect, rejectDemoAccounts } from "./db";
import { failure, info } from "./log";
import { expire } from "./calendar";
import { remind } from "./mail";
import { shutdown } from "./shutdown";
try {
  if (
    config.NODE_ENV === "test" ||
    (config.NODE_ENV === "development" && !localDemo)
  )
    throw Error("Unsupported server mode");
  if (
    config.NODE_ENV === "production" &&
    (!config.PUBLIC_URL.startsWith("https://") ||
      config.WEB_ORIGINS.split(",").some(
        (x) => !x.trim().startsWith("https://"),
      ))
  )
    throw Error("HTTPS required");
  await connect();
  if (!localDemo) await rejectDemoAccounts();
} catch {
  await mongoose.disconnect().catch(() => {});
  console.error(
    "Startup refused. Check the server mode, public origins, database credentials and roles.",
  );
  process.exit(1);
}
const expiration = setInterval(() => {
  expire().catch((err) => failure("expiration_failed", err));
  remind().catch((err) => failure("reminder_failed", err));
}, 60000);
const server = app.listen(config.PORT, config.HOST, (err) => {
  if (err) {
    failure("listen_failed", err, { port: config.PORT });
    process.exit(1);
  }
  info("started", { port: config.PORT, mode: config.NODE_ENV });
});
let stopping = false;
for (const signal of ["SIGTERM", "SIGINT"] as const)
  process.on(signal, async () => {
    if (stopping) return;
    stopping = true;
    info("stopping", { signal });
    clearInterval(expiration);
    try {
      await shutdown(server, () => mongoose.disconnect());
      process.exit(0);
    } catch (err) {
      failure("shutdown_failed", err);
      process.exit(1);
    }
  });
