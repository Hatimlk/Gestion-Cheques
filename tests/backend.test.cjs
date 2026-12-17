const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { randomUUID } = require("node:crypto");
const { PGlite } = require("@electric-sql/pglite");
const express = require("../server/node_modules/express");
const jwt = require("../server/node_modules/jsonwebtoken");
const pool = require("../server/db");
test("API d’impression sur PostgreSQL isolé", async (suite) => {
  const db = new PGlite();
  await db.exec(fs.readFileSync("server/schema.sql", "utf8"));
  const migrate = fs.readFileSync("server/migrations/printing.sql", "utf8");
  await db.exec(migrate);
  await db.exec(migrate);
  await db.exec(
    "INSERT INTO users(name,email,password_hash,role) VALUES ('Test','a','x','Administrateur'),('Lecteur','b','x','Utilisateur');INSERT INTO bank_accounts(id,bank_name,rib) VALUES ('a','Attijariwafa Bank','test');INSERT INTO partners(name,type) VALUES ('HATIM','Client')",
  );
  // One embedded connection. Serialize transactions like a pool with max=1.
  pool.query = db.query.bind(db);
  let tail = Promise.resolve();
  pool.connect = async () => {
    let release;
    const prev = tail;
    tail = new Promise((r) => (release = r));
    await prev;
    return { query: pool.query, release };
  };
  process.env.JWT_SECRET = randomUUID();
  const app = express();
  app.use(
    express.json(),
    require("../server/middleware/auth"),
    require("../server/routes/print"),
  );
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  suite.after(async () => {
    server.close();
    await db.close();
  });
  async function send(path, body, user = 1, expected = 200) {
    const res = await fetch(
      "http://127.0.0.1:" + server.address().port + "/" + path,
      {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: user
            ? "Bearer " +
              jwt.sign(
                { id: user, role: "Administrateur" },
                process.env.JWT_SECRET,
              )
            : "",
        },
        body: body ? JSON.stringify(body) : undefined,
      },
    );
    const data = await res.text();
    assert.equal(res.status, expected, path + " " + data);
    return data ? JSON.parse(data) : null;
  }
  const job = {
    source: "new",
    sourceId: null,
    id: randomUUID(),
    bank: "awb",
    kind: "EFFET",
    template: "awb-EFFET",
    profile: "Standard A4 – Paysage",
    profileId: "standard",
    profileVersion: 0,
    version: 0,
    account: "a",
    number: "TEST-1",
    payee: "HATIM",
    partnerId: "1",
    date: "2026-04-13",
    dueDate: "2026-12-19",
    amount: "875910.50",
    facture: "F",
    cause: "VENTE",
  };
  const post = (j, code = 200) => send("jobs", j, 1, code);
  const act = (j, a, user = 1, code = 200) =>
    send("jobs/" + j.id + "/" + a, {}, user, code);
  const counts = async () =>
    (
      await db.query(
        "SELECT (SELECT count(*)::int FROM checks) c,(SELECT count(*)::int FROM instances) i",
      )
    ).rows[0];
  await suite.test("JWT, rôle réel et validation", async () => {
    await send("history", null, 0, 401);
    await send("history", null, 2, 403);
    await send("profiles", {}, 2, 403);
    await send("authorize", job, 2);
    await send("authorize", { ...job, account: "bad" }, 2, 409);
    await post({ ...job, account: "" }, 400);
    await post({ ...job, partnerId: "99" }, 409);
    await post({ ...job, account: "bad" }, 409);
  });
  await suite.test("versions immuables et conflit", async () => {
    const { standard, base } = await import("../src/lib/printing/defaults.ts");
    for (const [key, v] of [
      ["profiles", standard],
      ["templates", base("awb", "EFFET")],
    ]) {
      const a = await send(key, v);
      assert.equal(a.version, 1);
      await send(key, v, 1, 409);
      const b = await send(key, { ...a, name: "Version B" });
      const history = await send(key + "/" + v.id + "/versions");
      assert.equal(history.length, 2);
      const restored = await send(key, { ...history[1], version: b.version });
      assert.equal(restored.name, v.name);
      if (key === "profiles") job.profileVersion = restored.version;
      else job.version = restored.version;
    }
  });
  await suite.test("test et annulation sans écriture métier", async () => {
    const sample = { ...job, id: randomUUID(), source: "test" };
    await post(sample);
    await act(sample, "confirm", 1, 409);
    const cancelled = { ...job, id: randomUUID() };
    await post(cancelled);
    await act(cancelled, "retry");
    await act(cancelled, "cancel");
    await act(cancelled, "confirm", 1, 409);
    assert.deepEqual(await counts(), { c: 0, i: 0 });
  });
  await suite.test(
    "rollback puis double confirmation et reprise après réponse perdue",
    async () => {
      await post({ ...job, profileVersion: 0 }, 409);
      await post(job);
      await post(job, 409);
      await act(job, "confirm", 2, 409);
      await db.exec(
        "ALTER TABLE instances ADD CONSTRAINT refuse_test CHECK (amount<1)",
      );
      await act(job, "confirm", 1, 500);
      assert.deepEqual(await counts(), { c: 0, i: 0 });
      await db.exec("ALTER TABLE instances DROP CONSTRAINT refuse_test");
      await Promise.all([act(job, "confirm"), act(job, "confirm")]);
      await act(job, "confirm");
      await post({ ...job, id: randomUUID() }, 409);
      assert.deepEqual(await counts(), { c: 1, i: 1 });
    },
  );
  await suite.test("réimpressions et historique", async () => {
    for (const [source, table] of [
      ["check", "checks"],
      ["instance", "instances"],
    ]) {
      const sourceId = String(
        (await db.query("SELECT id FROM " + table)).rows[0].id,
      );
      const copy = { ...job, id: randomUUID(), source, sourceId };
      await post(copy);
      await act(copy, "confirm");
    }
    assert.deepEqual(await counts(), { c: 1, i: 1 });
    assert.equal((await send("history?status=CONFIRMED")).length, 3);
  });
});
