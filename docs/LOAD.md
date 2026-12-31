# Replica loss exercise

Use an isolated Compose project with both replicas healthy. The interrupted exercise stops its `west` service and starts it again in a `finally` block. Run the two commands from the same project directory with the same external configuration. In PowerShell set `$env:BASE_URL="http://127.0.0.1:8080"` first. In Bash use `export BASE_URL=http://127.0.0.1:8080`.

```sh
node --env-file=.env scripts/load.cjs healthy
node --env-file=.env scripts/outage.cjs
```

If the process is forcibly terminated, run `docker compose start west` and check that west serves `/health` through the load balancer again. Prometheus defaults to `http://127.0.0.1:9090`. Override `PROMETHEUS_URL` if the isolated project uses another local port.

## Measurement

The client creates 120 fresh dives and launches each before measurement. It warms 100 live reads, then starts 20 independent clients with 50 sequential operations each. Every client owns six dives. Seed 7741 determines the per-client order and read targets. The fresh prefix prevents collisions across runs. Each client performs six WAIT decisions at version 1, one deliberately stale WAIT at version 0 and 43 live reads. A conforming run produces 120 accepted decisions, 20 expected conflicts and 860 successful reads. Each run adds 240 journal rows including setup. The size in bytes refers to the downloaded journal JSON for those dives, excluding HTTP headers. Hardware details describe the load generator host. For Docker, record any separate CPU and memory limits.

The outage begins after warmup. While west is stopped, the entire measured sequence runs through the same address. The client leaves west down for at least 23 seconds, records the Prometheus alert named `NereidRedundancyLost`, starts west and waits up to 60 seconds for a successful response bearing its node ID. It also checks alert clearance. Observed loss spans the stop acknowledgement to the first healthy west probe and includes probe scheduling. The incident timestamps bound the transition. Both runs exclude provisioning, warmup, service control, alert checks and reconciliation from throughput.

Timing begins before fetch and ends after reading the entire response body. The timeout is five seconds. For each successful request class, p50 and p95 use sorted rank ceil(fraction × count), counting from one. The healthy target is live-read p95 below 500 ms and fewer than 1% unexpected failures among all 1,000 operations. Timeouts and HTTP statuses are counted separately. Expected conflicts do not count as failures. An HTTP 200 carrying an outdated acknowledged version counts as a failure. An unknown node means no replica header arrived.

## Check the evidence

Outputs go to `docs/evidence/load-healthy.json` and `docs/evidence/load-interrupted.json`. Each rerun overwrites its own report. Compare the summary, by-node counts, and individual samples, ordered by client and index when comparing the two schedules. Match a decision's `requestId` to the structured logs and its journal entry by dive and command key. The journal section records sequence, release, model and manifest IDs. A request without a response header cannot be assigned to a replica solely from client evidence.

The client checks the journal for each distinct decision. Acknowledged writes must have a matching request ID. If an acknowledgement was lost, the client records whether the decision was already present, retries the original body with the same key and checks the journal again. `committedBeforeRetry` counts decisions observed on first inspection. `reconciled` counts exact two-event histories with the expected version-2 pilot WAIT, including recovered decisions. Inspect every `ok: false` entry before drawing conclusions. A missing read has no side effect to reconcile. The stale command must add no row. Verify availability separately using the final west probe and absence of the redundancy alert.
