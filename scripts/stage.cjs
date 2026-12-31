// Disposable local staging only. Both inputs must already be available by digest.
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const [prior, candidate] = process.argv.slice(2);
for (const image of [prior, candidate])
  assert.match(image, /@sha256:[0-9a-f]{64}$/);
assert.notEqual(prior, candidate);
const project = "stage-" + Date.now();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), project));
const secrets = path.join(dir, ".env");
execFileSync(process.execPath, [path.resolve("scripts/setup.cjs")], {
  cwd: dir,
});
process.loadEnvFile(secrets);
process.env.BASE_URL = "http://127.0.0.1:8280";
const { login, field, request } = require("./rehearsal.cjs");
const evidence = { project, prior, candidate, steps: [] };
const record = (action, result) => {
  const entry = { at: new Date().toISOString(), action, result };
  evidence.steps.push(entry);
  console.log(entry);
};
function compose(image, ...args) {
  execFileSync(
    "docker",
    ["compose", "-p", project, "--env-file", secrets, ...args],
    {
      env: {
        ...process.env,
        IMAGE: image,
        EDGE_PORT: "8280",
        GRAFANA_PORT: "3280",
        PROMETHEUS_PORT: "9280",
      },
      stdio: ["ignore", "ignore", "inherit"],
    },
  );
}
async function deploy(image) {
  const expected = execFileSync(
    "docker",
    [
      "image",
      "inspect",
      "--format",
      '{{index .Config.Labels "org.opencontainers.image.revision"}}',
      image,
    ],
    { encoding: "utf8" },
  ).trim();
  compose(
    image,
    "up",
    "--no-build",
    "-d",
    "--wait",
    "--wait-timeout",
    "120",
    "edge",
  );
  compose(image, "exec", "-T", "edge", "nginx", "-s", "reload");
  const replicas = new Set();
  for (let i = 0; i < 20 && replicas.size < 2; i++) {
    await new Promise((resolve) => setTimeout(resolve, 450));
    const health = await fetch(process.env.BASE_URL + "/health", {
      signal: AbortSignal.timeout(5000),
    });
    if (!health.ok) continue;
    const info = await health.json();
    assert.equal(info.release, expected);
    assert.equal(info.node, health.headers.get("x-node"));
    replicas.add(info.node);
  }
  assert.deepEqual([...replicas].sort(), ["east", "west"]);
  record("Health verified", {
    image,
    release: expected,
    replicas: [...replicas],
  });
  return expected;
}
async function check(id) {
  const data = await request(
    "api/dive/" + id + "/export",
    await login("scientist"),
  );
  assert.equal(data.state.phase, "Published");
  assert.equal(data.state.score.total, 107);
  return {
    id,
    release: data.release,
    version: data.state.version,
    score: data.state.score.total,
    verdict: data.state.science.verdict,
    journal: createHash("sha256")
      .update(JSON.stringify(data.events))
      .digest("hex"),
  };
}
async function run() {
  await deploy(prior);
  const dive = "prior-drift";
  await field(require("../data/drift.json"), dive);
  const previous = await check(dive);
  record("Previous publication", previous);
  const revision = await deploy(candidate);
  assert.deepEqual(await check(dive), previous);
  // Deliberately fail the release identity check. Any actual deployment failure is fatal.
  const wrong = "rejected-" + revision;
  assert.throws(() => assert.equal(revision, wrong), assert.AssertionError);
  record("Staging rejection injected", { expected: wrong, actual: revision });
  await deploy(prior);
  const restored = await check(dive);
  assert.deepEqual(restored, previous);
  record("Rollback and previous journal verified", restored);
  await deploy(candidate);
  assert.deepEqual(await check(dive), previous);
  await field(require("../data/drift.json"), "candidate-drift");
  const result = await check("candidate-drift");
  assert.equal(result.release, revision);
  record("Candidate verified after clean retry", result);
  evidence.passed = true;
}
run().finally(() => {
  fs.mkdirSync("docs/evidence", { recursive: true });
  fs.writeFileSync(
    "docs/evidence/staging.json",
    JSON.stringify(evidence, null, 2) + "\n",
  );
  compose(candidate, "down", "--volumes", "--timeout", "5");
  fs.unlinkSync(secrets);
  fs.rmdirSync(dir);
});
