const { execFileSync } = require("node:child_process");
const { setTimeout: pause } = require("node:timers/promises");
process.env.BASE_URL ||= "http://127.0.0.1:8080";
const { run } = require("./load.cjs");

const iso = () => new Date().toISOString();
const base = process.env.BASE_URL;
const prometheus = process.env.PROMETHEUS_URL || "http://127.0.0.1:9090";

async function alertState() {
  try {
    const response = await fetch(prometheus + "/api/v1/alerts", {
      signal: AbortSignal.timeout(3000),
    });
    const { data } = await response.json();
    const matching = data.alerts.filter(
      (a) => a.labels.alertname === "NereidRedundancyLost",
    );
    return { checked: iso(), alerts: matching };
  } catch (error) {
    return { checked: iso(), error: error.name, alerts: [] };
  }
}

async function waitForWest() {
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(base + "/health", {
        signal: AbortSignal.timeout(2000),
      });
      const node = r.headers.get("x-node");
      if (r.ok && node === "west" && (await r.json()).ok)
        return { at: iso(), node, requestId: r.headers.get("x-request-id") };
      await r.body?.cancel();
    } catch {
      // The load balancer can temporarily exclude a restarting process.
    }
    await pause(300);
  }
  throw Error("West did not serve a healthy response within 60 seconds");
}

async function exercise(measure, { incident, warm }) {
  for (const node of ["east", "west"])
    if (!warm.some((row) => row.node === node))
      throw Error(
        "Warmup did not reach " + node + ". Check BASE_URL and replica IDs.",
      );
  try {
    incident.stopRequested = iso();
    execFileSync("docker", ["compose", "stop", "-t", "3", "west"], {
      stdio: "inherit",
    });
    incident.stopped = iso();
    const stopped = performance.now();
    await measure();
    await pause(Math.max(0, 23000 - (performance.now() - stopped)));
    incident.during = await alertState();
    if (!incident.during.alerts.some((a) => a.state === "firing")) {
      console.error("No firing redundancy alert observed. Check Prometheus.");
      process.exitCode = 1;
    }
  } finally {
    incident.startRequested = iso();
    execFileSync("docker", ["compose", "start", "west"], { stdio: "inherit" });
    incident.recovered = await waitForWest();
    incident.observedLossMs =
      Date.parse(incident.recovered.at) - Date.parse(incident.stopped);
    for (let i = 0; i < 6; i++) {
      await pause(2000);
      incident.after = await alertState();
      if (!incident.after.error && !incident.after.alerts.length) break;
    }
    if (incident.after.error || incident.after.alerts.length) {
      console.error("Prometheus recovery could not be confirmed.");
      process.exitCode = 1;
    }
    console.log(incident);
  }
}

if (require.main === module) run("interrupted", exercise);
