// Two disposable PostgreSQL servers. Ignore any deployed connection settings.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { randomUUID, randomBytes } = require("node:crypto");
const fs = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { setTimeout: sleep } = require("node:timers/promises");
const { Client } = require("pg");
const containers = [];
const report = {};
const image = "postgres:17-alpine";
const dive = "upgrade-janus";
const cmd = (version, action = "launch", fields = {}) => ({
  key: "cmd-" + version,
  version,
  action,
  ...fields,
});
const node = (...args) =>
  execFileSync(process.execPath, args, { encoding: "utf8" }).trim();
const docker = (args, options = {}) =>
  execFileSync("docker", args, {
    timeout: 90000,
    maxBuffer: 32 * 1024 * 1024,
    ...options,
  });

async function start() {
  const name = "nereid-test-" + randomUUID();
  const password = randomBytes(24).toString("hex");
  docker(
    [
      "run",
      "-d",
      "--rm",
      "--name",
      name,
      "-e",
      "POSTGRES_PASSWORD",
      "-p",
      "127.0.0.1::5432",
      image,
    ],
    { env: { ...process.env, POSTGRES_PASSWORD: password } },
  );
  containers.push(name);
  let address;
  for (let attempt = 0; attempt < 10 && !address; attempt++) {
    await sleep(250);
    address = docker(["port", name, "5432/tcp"]).toString().trim();
  }
  assert.match(address, /^127\.0\.0\.1:\d+$/);
  const url = "postgresql://postgres:" + password + "@" + address + "/postgres";
  for (let attempt = 0; attempt < 80; attempt++) {
    const client = new Client({
      connectionString: url,
      connectionTimeoutMillis: 1000,
    });
    try {
      await client.connect();
      const { rows } = await client.query(
        "SELECT system_identifier, version() AS server FROM pg_control_system()",
      );
      return { url, name, ...rows[0] };
    } catch {
      await sleep(300);
    } finally {
      await client.end();
    }
  }
  throw Error("Isolated database did not become ready");
}

async function upgrade(db, ledger, opening) {
  await db.query(fs.readFileSync("ops/schema.sql", "utf8"));
  const before = { ...opening(), phase: "Open", version: 1 };
  await db.query("INSERT INTO dive(id,state) VALUES ($1,$2)", [dive, before]);
  await db.query(
    `INSERT INTO decision(dive,version,actor,key,command,snapshot,"at")
    VALUES ($1,1,'pilot',$2,$3,$4,$5)`,
    [dive, cmd(0).key, cmd(0), before, new Date().toISOString()],
  );
  const first = node("dist/persistence/migrate.js");
  const second = node("dist/persistence/migrate.js");
  const migrations = (
    await db.query("SELECT name FROM migrations ORDER BY id")
  ).map((r) => r.name);
  assert.equal(migrations.length, 2);
  const context = await ledger.context(dive);
  assert.deepEqual(context.state, before);
  assert.deepEqual(context.opening, opening());
  const [row] = await ledger.events(dive);
  assert.equal(row.manifestId, context.manifest.manifestId);
  assert.equal(row.modelId, context.manifest.model.version);
  assert.deepEqual(row.snapshot, before);
  const result = await ledger.apply(dive, cmd(0), "pilot", randomUUID());
  assert.equal(result.replayed, true);
  assert.deepEqual(result.response, await ledger.read(dive));
  report.upgrade = {
    first,
    second,
    migrations,
    legacyStatePreserved: true,
    legacyResponseReplayed: true,
    modelId: row.modelId,
    manifestId: row.manifestId,
  };
}

async function demonstrateLock(ledger) {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query("BEGIN");
    const {
      rows: [{ holder }],
    } = await client.query(
      "SELECT pg_backend_pid() AS holder, pg_advisory_xact_lock(hashtext($1))",
      ["blocked"],
    );
    const start = performance.now();
    const waiting = ledger.apply("blocked", cmd(0), "pilot", randomUUID()).then(
      () => ({ code: "unexpected success" }),
      (e) => ({ code: e.code, elapsedMs: performance.now() - start }),
    );
    let waiter;
    for (let tries = 0; tries < 50 && !waiter; tries++) {
      const { rows } = await client.query(
        "SELECT pid FROM pg_locks WHERE pg_backend_pid()=ANY(pg_blocking_pids(pid)) AND locktype='advisory' AND NOT granted",
      );
      waiter = rows[0]?.pid;
      if (!waiter) await sleep(20);
    }
    assert.ok(waiter && holder !== waiter);
    const other = await ledger.apply(
      "unrelated",
      cmd(0),
      "pilot",
      randomUUID(),
    );
    const unrelatedMs = performance.now() - start;
    assert.equal(other.response.version, 1);
    const timeout = await waiting;
    assert.equal(timeout.code, "55P03");
    assert.ok(unrelatedMs < timeout.elapsedMs && timeout.elapsedMs < 5000);
    assert.equal((await ledger.events("blocked")).length, 0);
    report.lock = {
      holder,
      waiter,
      unrelatedMs,
      unrelatedVersion: other.response.version,
      timeout,
      blockedJournalRows: 0,
    };
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
  const race = await Promise.allSettled(
    ["first", "second"].map((key) =>
      ledger.apply("blocked", { ...cmd(0), key }, "pilot", randomUUID()),
    ),
  );
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    race.find((r) => r.status === "rejected").reason.getStatus(),
    409,
  );
  report.lock.afterRelease = {
    commits: (await ledger.events("blocked")).length,
    conflicts: 1,
  };
  assert.equal(report.lock.afterRelease.commits, 1);
}

async function checkProtection(db) {
  const statements = {
    update: "UPDATE decision SET actor='relay' WHERE dive=$1",
    delete: "DELETE FROM decision WHERE dive=$1",
    truncate: "TRUNCATE decision",
    frozen: "UPDATE dive SET manifest='{}' WHERE id=$1",
  };
  const rejected = [];
  for (const [name, sql] of Object.entries(statements)) {
    await assert.rejects(db.query(sql, name === "truncate" ? [] : [dive]), {
      code: "P0001",
      message: "Frozen mission evidence is immutable",
    });
    rejected.push(name);
  }
  return rejected;
}

async function measureHistory(db) {
  return db.transaction(async (tx) => {
    const count = 2000;
    await tx.query(
      `INSERT INTO dive(id,state,manifest,opening,version,generation)
      SELECT 'sample-'||n,state,manifest,opening,version,gen_random_uuid()
      FROM dive CROSS JOIN generate_series(1,$1::int) n WHERE id=$2`,
      [count, dive],
    );
    await tx.query(
      `INSERT INTO decision(dive,version,actor,key,command,snapshot,"at","manifestId","modelId","requestId",release,response)
      SELECT 'sample-'||n,version,actor,key,command,snapshot,"at","manifestId","modelId",gen_random_uuid(),release,response
      FROM decision CROSS JOIN generate_series(1,$1::int) n WHERE dive=$2`,
      [count, dive],
    );
    await tx.query("ANALYZE decision");
    const sql = `SELECT seq,dive,version,actor,key,command,snapshot,"at","manifestId","modelId","requestId",release
      FROM decision WHERE dive=$1 AND version=$2`;
    const params = ["sample-1000", 7];
    const [row] = await tx.query(sql, params);
    assert.equal(JSON.parse(row.snapshot).version, 7);
    const [plan] = await tx.query(
      "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) " + sql,
      params,
    );
    const analysis = plan["QUERY PLAN"][0];
    assert.equal(analysis.Plan["Actual Rows"], 1);
    assert.match(JSON.stringify(analysis), /decision_dive_version_key/);
    const [{ rows }] = await tx.query(
      "SELECT count(*)::int AS rows FROM decision",
    );
    assert.ok(rows >= 40000);
    return { syntheticDives: count, rows, sql, params, analysis };
  });
}

async function publication(ledger) {
  const { manifest, opening } = await ledger.context(dive);
  const state = await ledger.read(dive);
  const events = await ledger.events(dive);
  assert.equal(events.length, 20);
  assert.equal(state.score.total, 107);
  assert.equal(state.phase, "Published");
  assert.equal(state.science.verdict, "Delayed");
  return {
    dive,
    release: events.at(-1).release,
    manifest,
    opening,
    events,
    state,
  };
}

function replay(data, ...args) {
  const file = join(tmpdir(), "nereid-" + randomUUID() + ".json");
  fs.writeFileSync(file, JSON.stringify(data), { flag: "wx", mode: 0o600 });
  try {
    return JSON.parse(node("scripts/replay.cjs", file, ...args));
  } finally {
    fs.unlinkSync(file);
  }
}

async function run() {
  delete process.env.REDIS_URL;
  delete process.env.SCENARIO;
  const source = await start();
  process.env.DATABASE_URL = source.url;
  require("reflect-metadata");
  const { db } = require("../dist/persistence/database");
  const { Ledger } = require("../dist/store");
  const { opening } = require("../dist/dive");
  const ledger = new Ledger();
  await db.initialize();
  try {
    report.server = source.server;
    await upgrade(db, ledger, opening);
    await demonstrateLock(ledger);
    const drift = require("../data/drift.json");
    for (let i = 1; i < drift.length; i++) {
      const { action, ...fields } = drift[i];
      const role =
        action === "resolve"
          ? "relay"
          : action === "publish"
            ? "scientist"
            : "pilot";
      await ledger.apply(dive, cmd(i, action, fields), role, randomUUID());
    }
    report.protectedBefore = await checkProtection(db);
    const original = await publication(ledger);
    const verified = replay(original);
    assert.deepEqual(verified, original.state);
    const dump = docker([
      "exec",
      source.name,
      "pg_dump",
      "-U",
      "postgres",
      "-Fc",
      "postgres",
    ]);
    report.lookup = await measureHistory(db);
    await db.destroy();
    const target = await start();
    assert.notEqual(source.system_identifier, target.system_identifier);
    docker(
      [
        "exec",
        "-i",
        target.name,
        "pg_restore",
        "-U",
        "postgres",
        "--exit-on-error",
        "-d",
        "postgres",
      ],
      { input: dump },
    );
    db.setOptions({ url: target.url });
    await db.initialize();
    const [{ system_identifier }] = await db.query(
      "SELECT system_identifier FROM pg_control_system()",
    );
    assert.equal(system_identifier, target.system_identifier);
    report.protectedAfter = await checkProtection(db);
    const restored = await publication(ledger);
    assert.deepEqual(restored, original);
    const repeated = replay(restored);
    assert.deepEqual(repeated, verified);
    const inTransit = replay(restored, "2");
    assert.deepEqual(inTransit, await ledger.read(dive, 2));
    assert.equal(inTransit.pending, "TX");
    assert.equal(inTransit.energy, 16);
    assert.deepEqual(inTransit.receipts, []);
    const retry = await ledger.apply(
      dive,
      cmd(2, "resolve", { outcome: "received" }),
      "relay",
      randomUUID(),
    );
    assert.equal(retry.replayed, true);
    assert.equal(retry.response.version, 3);
    assert.deepEqual(retry.response, await ledger.read(dive, 3));
    const resumed = await ledger.apply(
      "unrelated",
      cmd(1, "wait"),
      "pilot",
      randomUUID(),
    );
    assert.equal(resumed.response.version, 2);
    report.restore = {
      source: source.system_identifier,
      target: target.system_identifier,
      dumpBytes: dump.length,
      dive,
      events: restored.events.length,
      phase: restored.state.phase,
      score: restored.state.score.total,
      verdict: restored.state.science.verdict,
      identicalExport: true,
      retryVersion: retry.response.version,
      resumedOtherDive: resumed.response.version,
      replay: {
        identical: true,
        version: repeated.version,
        energy: repeated.energy,
        holdings: repeated.copies,
        inTransit: {
          version: inTransit.version,
          phase: inTransit.phase,
          energy: inTransit.energy,
          pending: inTransit.pending,
          receipts: inTransit.receipts,
          surface: inTransit.copies.Ice,
        },
      },
    };
    fs.mkdirSync("docs/evidence", { recursive: true });
    fs.writeFileSync(
      "docs/evidence/database.json",
      JSON.stringify(report, null, 2) + "\n",
    );
    console.log(JSON.stringify(report, null, 2));
  } finally {
    if (db.isInitialized) await db.destroy();
  }
}

run().finally(() => {
  for (const name of containers) {
    try {
      docker(["stop", "-t", "5", name]);
    } catch {
      console.warn("Check disposable container", name);
      process.exitCode = 1;
    }
  }
});
