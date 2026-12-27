const target = db.getSiblingDB("cro_v2");
target.createRole({
  role: "cro_runtime",
  privileges: [
    {
      resource: { db: "cro_v2", collection: "" },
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
target.createUser({
  user: "cro_api",
  pwd: require("fs").readFileSync("/run/secrets/api_password", "utf8").trim(),
  mechanisms: ["SCRAM-SHA-256"],
  roles: [{ role: "cro_runtime", db: "cro_v2" }],
});
