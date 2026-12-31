# Incident & Load Report — Replica Loss Exercise (`O4`, `O5`)

## Environment & Workload
- **Endpoint:** `http://127.0.0.1:8180` (NGINX edge → `east`/`west` on `nereid:local`, release `de9f21e`, PostgreSQL `17-alpine`, Redis `7-alpine`).
- **Host hardware:** Intel(R) Core(TM) i7-10700 CPU @ 2.90GHz, 16 logical CPUs, 8,320,364,544 bytes RAM, `win32`, Node `v26.3.0`. Docker VM (`docker info`): Linux, 16 CPUs, 3,969,544,192 bytes RAM.
- **Workload:** `scripts/load.cjs` (`seed: 7741`, 20 concurrent clients × 50 ops = 1,000 ops after 100 warm reads): 860 live reads, 120 pilot `wait` decisions across independent dives, 20 deliberate stale-version `409` conflicts. Each run adds 240 journal rows (launch + wait on 120 dives), totaling `130,440` journal JSON bytes.
- **Raw evidence:** [load-healthy.json](evidence/load-healthy.json), [load-interrupted.json](evidence/load-interrupted.json), [alert-fired.json](evidence/alert-fired.json).

## Healthy vs Interrupted Comparison

| Metric | Healthy (`load-mybfwf09`) | West Down (`load-mybfwl63`) |
|---|---:|---:|
| Elapsed (ms) | 1,513.73 | 2,619.56 |
| Throughput (ops/s) | 660.62 | 381.74 |
| By replica | `west: 500`, `east: 500` | `east: 1000` |
| Status mix | `200: 860`, `201: 120`, `409: 20` | `200: 860`, `201: 120`, `409: 20` |
| Read p50 / p95 (ms, rank `ceil(0.95·n)`) | 24.34 / **56.92** | 26.98 / **51.48** |
| Decision p50 / p95 (ms) | 42.05 / 80.03 | 50.01 / 71.91 |
| Deliberate 409 conflicts | 20 | 20 |
| Timeouts / Unexpected failures | 0 / 0 | 0 / 0 |
| Target (read p95 < 500 ms, unexpected < 1%) | **PASS** | **PASS** |
| Reconciled / Committed before retry | 120 / 120 | 120 / 120 |

*(Read p95 was slightly lower during the interrupted run despite lower throughput, likely reflecting reduced lock/scheduling contention from single-replica routing and short 1.5–2.6s sample duration.)*

## Live Alert & Incident Timeline (`NereidRedundancyLost`)
1. **Symptom & trigger:** `docker compose stop -t 3 west` requested at `2026-12-31T10:47:32.588Z`; stopped at `2026-12-31T10:47:36.401Z`.
2. **Prometheus detection:** `NereidRedundancyLost` (`severity: critical`, rule `(sum(up{job="nereid"}) or vector(0)) < 2` for `10s`) became active at `2026-12-31T10:47:37.410898498Z` and was observed **`firing`** with `value: 1` at `2026-12-31T10:47:59.439Z` (`Reachable targets 1`).
3. **Impact:** Throughput fell 42% (660.6 → 381.7 ops/s) while `east` handled all 1,000 requests. Zero timeouts, zero unexpected HTTP errors, zero lost writes.
4. **Corrective action:** `docker compose start west` requested at `2026-12-31T10:47:59.439Z`.
5. **Recovery verification:** First healthy `west` probe returned at `2026-12-31T10:48:06.709Z` (`requestId: 9fa35e0c-6959-405d-b467-581e4bbee3e7`). Total observed redundancy loss: **`30,308 ms`**. Alert cleared at `2026-12-31T10:48:10.737Z` (`alerts: []`).

## Correlation & Reconciliation Example
- **Client sample (interrupted):** `dive: load-mybfwl63-18-3`, `key: wait-18-3`, `node: east`, `status: 201`, `version: 2`, `requestId: 74812d4d-4609-4dbf-97ef-cc2ac05cae18`, `49.99 ms` at `2026-12-31T10:47:37.418Z`.
- **Journal entry (interrupted):** `dive: load-mybfwl63-0-1`, `key: wait-0-1`, `seq: 542`, `requestId: 4e87f2e6-2cea-4403-a409-945bfd538b64`, `release: de9f21e`, `manifestId: f424859b…`, `modelId: logit-260244f05e99`, `rows: 2`, `beforeRetry: "committed"`, `ok: true`.
- **Journal reconciliation:** All 120 accepted decisions in each run matched their expected 2-event histories (`launch` v1 + `wait` v2). No retries were needed.

## Repeatable Recovery Check & Limits
- Re-run: `node --env-file=.env scripts/load.cjs healthy` and `node --env-file=.env scripts/outage.cjs` (with `BASE_URL=http://127.0.0.1:8180`, `PROMETHEUS_URL=http://127.0.0.1:9090`).
- **Limits:** Both replicas and PostgreSQL ran on one host laptop inside a 4 GB Docker VM. This drill tests single-replica process loss, not PostgreSQL failover or host-level power loss. `NereidSlowResponses` was not triggered live (synthetic promtool check only; see [ALERTS.md](ALERTS.md)).
