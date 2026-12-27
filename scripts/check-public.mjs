import { readdirSync, readFileSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const root = fileURLToPath(new URL("../", import.meta.url));
const mobile = join(root, "apps/mobile");
function validate(env) {
  for (const [key, value] of Object.entries(env)) {
    if (!/^(EXPO_PUBLIC_|NEXT_PUBLIC_|VITE_)/i.test(key)) continue;
    if (!["EXPO_PUBLIC_API_URL", "EXPO_PUBLIC_WEB_URL"].includes(key))
      throw Error("Unexpected public variable");
    if (!value) continue;
    let url;
    try {
      url = new URL(value);
    } catch {
      throw Error("Invalid public URL");
    }
    if (
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !["http:", "https:"].includes(url.protocol) ||
      !["/", "/api/v1", "/api/v1/"].includes(url.pathname)
    )
      throw Error("Unsafe public URL");
  }
}
validate(process.env);
for (const dir of [root, mobile])
  for (const file of readdirSync(dir))
    if (/^\.env($|\.)/.test(file))
      validate(parseEnv(readFileSync(join(dir, file), "utf8")));
if (process.argv[2]) {
  const dist = join(root, process.argv[2]);
  const secrets = [
    "secure/api",
    "secure/demo",
    "secure/manager",
    "secure/compass",
    "docker/root",
    "docker/api",
    "docker/demo",
  ]
    .map((name) => join(root, ".local", name + ".txt"))
    .filter((f) => existsSync(f))
    .map((f) => readFileSync(f, "utf8").trim())
    .filter(Boolean);
  let count = 0;
  for (const file of readdirSync(dist, { recursive: true })) {
    if (!/\.(js|hbc|html|json|map)$/.test(file)) continue;
    const data = readFileSync(join(dist, file));
    if (
      secrets.some((value) => data.includes(value)) ||
      /mongodb(?:\+srv)?:\/\/|@demo\.test|EXPO_PUBLIC_DEMO/i.test(
        data.toString("latin1"),
      )
    )
      throw Error("Sensitive value in client build");
    count++;
  }
  if (!count) throw Error("Empty client build");
  console.log("Client files checked:", count);
}
