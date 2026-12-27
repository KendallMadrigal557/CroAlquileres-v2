import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
const dir = ".local/docker/";
mkdirSync(dir, { mode: 0o700, recursive: true });
for (const name of ["root", "api", "demo"]) {
  const path = dir + name + ".txt";
  if (!existsSync(path))
    writeFileSync(path, randomBytes(32).toString("base64url"), {
      flag: "wx",
      mode: 0o600,
    });
}
