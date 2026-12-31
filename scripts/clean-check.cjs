// Run against a separate, built checkout. Only temporary copies of data are modified.
const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { once } = require("node:events");
const { setTimeout: sleep } = require("node:timers/promises");
const assert = require("node:assert/strict");
const work = fs.mkdtempSync(path.join(os.tmpdir(), "nereid-clean-check-"));
const root = path.resolve(process.argv[2] || ".");
const revision = execFileSync("git", ["rev-parse", "HEAD"], {
  cwd: root,
  encoding: "utf8",
}).trim();
const evidence = { revision, results: [] };
fs.cpSync(path.join(root, "data"), path.join(work, "data"), {
  recursive: true,
});
process.env.BASE_URL = "http://127.0.0.1:3297";
const { field, request, login } = require(
  path.join(root, "scripts/rehearsal.cjs"),
);
async function run(scenario, id, total, expected) {
  const server = spawn(process.execPath, [path.join(root, "dist/main.js")], {
    cwd: work,
    env: {
      ...process.env,
      DATABASE_URL: "",
      REDIS_URL: "",
      DB_FILE: "lab.sqlite",
      PORT: "3297",
      RELEASE_ID: revision,
      SCENARIO: scenario,
    },
    stdio: ["ignore", "ignore", "inherit"],
  });
  const finished = once(server, "exit");
  try {
    let ready = false;
    for (let i = 0; i < 80; i++) {
      await sleep(250);
      if (server.exitCode !== null) break;
      try {
        const r = await fetch(process.env.BASE_URL + "/health");
        if ((await r.json()).release === revision) {
          ready = true;
          break;
        }
      } catch {}
    }
    assert.ok(ready);
    await field(
      require(
        path.join(
          root,
          "data",
          scenario === "mirror" ? "passage.json" : "drift.json",
        ),
      ),
      id,
    );
    const token = await login("scientist");
    const record = await request("api/dive/" + id + "/export", token);
    const previous = await request("api/dive/unchanged", token);
    assert.equal(previous.score.total, 107);
    assert.equal(record.state.score.total, total);
    assert.equal(record.state.science.verdict, expected);
    const file = path.join(work, id + ".json");
    fs.writeFileSync(file, JSON.stringify(record));
    const replay = JSON.parse(
      execFileSync(
        process.execPath,
        [path.join(root, "scripts/replay.cjs"), file],
        { cwd: work, encoding: "utf8" },
      ),
    );
    assert.deepEqual(replay, record.state);
    evidence.results.push({
      id,
      release: record.release,
      manifestId: record.manifest.manifestId,
      originalScore: previous.score.total,
      phase: record.state.phase,
      version: record.state.version,
      total,
      expected,
      replay: true,
    });
  } finally {
    server.kill();
    await finished;
  }
}
async function main() {
  await run("mission", "unchanged", 107, "Delayed");
  const manifest = path.join(work, "data/mission.json");
  const changed = JSON.parse(fs.readFileSync(manifest));
  changed.sets.find((s) => s.id === "Trace").bonus += 10;
  fs.writeFileSync(manifest, JSON.stringify(changed));
  await run("mission", "bonus-plus-ten", 117, "Delayed");
  await run("mirror", "passage", 72, "Ambiguous");
  fs.mkdirSync("docs/evidence", { recursive: true });
  fs.writeFileSync(
    "docs/evidence/clean.json",
    JSON.stringify(evidence, null, 2) + "\n",
  );
}
main().finally(() => fs.rmSync(work, { recursive: true, force: true }));
