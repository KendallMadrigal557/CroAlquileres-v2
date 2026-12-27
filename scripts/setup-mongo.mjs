import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import mongoose from "mongoose";
const { MongoClient } = mongoose.mongo;
const base = "mongodb://127.0.0.1:27031/";
const folder = ".local/secure/";
const db = "cro_v2";
const secret = (file) => {
  const path = folder + file + ".txt";
  if (!existsSync(path))
    writeFileSync(path, randomBytes(32).toString("base64url"), {
      flag: "wx",
      mode: 0o600,
    });
  return readFileSync(path, "utf8").trim();
};
const client = async (name, username, password) =>
  MongoClient.connect(base + name, {
    serverSelectionTimeoutMS: 4000,
    ...(username
      ? {
          auth: { username, password },
          authSource: name,
          authMechanism: "SCRAM-SHA-256",
        }
      : {}),
  });
const mechanisms = ["SCRAM-SHA-256"];
const owner = "cro_manager";
const manager = secret("manager");
let init, admin;
try {
  init = await client("admin");
  try {
    await init
      .db()
      .command({
        createUser: owner,
        pwd: manager,
        mechanisms,
        roles: [{ role: "userAdminAnyDatabase", db: "admin" }],
      });
  } catch (e) {
    if (![13, 51003].includes(e.code)) throw e;
  }
  admin = await client("admin", owner, manager);
  const target = admin.db(db);
  const role = "cro_runtime";
  if (!(await target.command({ rolesInfo: role })).roles.length)
    await target.command({
      createRole: role,
      privileges: [
        {
          resource: { db, collection: "" },
          actions: [
            "find",
            "insert",
            "update",
            "remove",
            "createCollection",
            "createIndex",
            "listCollections",
            "listIndexes",
          ],
        },
      ],
      roles: [],
    });
  for (const [user, file, access] of [
    ["cro_api", "api", role],
    ["cro_compass", "compass", "read"],
  ]) {
    const password = secret(file);
    if (!(await target.command({ usersInfo: user })).users.length)
      await target.command({
        createUser: user,
        pwd: password,
        mechanisms,
        roles: [{ role: access, db }],
      });
    const test = await client(db, user, password);
    try {
      const status = await test.db().command({ connectionStatus: 1 });
      if (
        !status.authInfo.authenticatedUserRoles.some(
          (x) => x.db === db && x.role === access,
        )
      )
        throw Error("Unexpected role");
      console.log(user, access, db);
    } finally {
      await test.close();
    }
  }
  secret("demo");
} catch (error) {
  console.error("MongoDB setup failed", error.codeName ?? error.name);
  process.exitCode = 1;
} finally {
  await init?.close();
  await admin?.close();
}
