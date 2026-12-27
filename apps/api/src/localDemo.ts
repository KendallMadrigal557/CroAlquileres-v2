import { readFileSync } from "node:fs";
import { config, localDemo } from "./config";
export function demoPassword() {
  if (!localDemo || !config.DEMO_PASSWORD_FILE)
    throw Error("Local demo configuration required");
  const value = readFileSync(config.DEMO_PASSWORD_FILE, "utf8").trim();
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(value))
    throw Error("Invalid local demo password file");
  return value;
}
