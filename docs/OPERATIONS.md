# NEREID Operations & Architecture Guide

Quick-start, clean-launch, troubleshooting, and UI state ownership guide. Detailed runbooks: [DATABASE.md](DATABASE.md), [RESILIENCE.md](RESILIENCE.md), [ALERTS.md](ALERTS.md), [LOAD.md](LOAD.md), [DELIVERY.md](DELIVERY.md).

## 1. Clean Launch — Local Profile (SQL.js)
Requires Node.js 22.12+ (or 24+; verified here on Node `v26.3.0`). On Windows PowerShell where `npm.ps1` is blocked by execution policy, use `npm.cmd`.

```powershell
# Janus Trench (default)
npm.cmd ci
npm.cmd run build
npm.cmd test
npm.cmd start
```
Open `http://127.0.0.1:3000/` in three separate browser sessions (one role per session, same lowercase dive name):
- `pilot` / `pilot-local`
- `relay` / `relay-local`
- `scientist` / `scientist-local`

```powershell
# Mirror Basin (separate DB file)
$env:SCENARIO = "mirror"
$env:DB_FILE = "mirror.sqlite"
npm.cmd start
```

If port `3000` returns `EADDRINUSE`, stop the previous `node dist/main.js` process or set `$env:PORT="3001"`.

## 2. Clean Launch — Network Profile (Docker Compose)
Requires Docker Compose v2. Never commit `.env`.

```powershell
node scripts/setup.cjs                      # creates untracked .env once
$rev = (git rev-parse --short HEAD).Trim()
docker build --build-arg "RELEASE_ID=$rev" -t nereid:local .
docker compose up --no-build -d --wait
docker compose ps
```
Note: `.env` sets `EDGE_PORT` (default `8080`; `8180` in the current lab `.env`).
- App (NGINX → `east`/`west`): `http://127.0.0.1:<EDGE_PORT>/` (`/metrics` blocked with `404`)
- Prometheus: `http://127.0.0.1:9090/` (targets `east:3000`, `west:3000`)
- Grafana: `http://127.0.0.1:3100/` (`admin` + `GRAFANA_PASSWORD`, dashboard `Nereid | Network`)
- PostgreSQL 17 & Redis 7: internal Compose network only (no host ports).

Run clients against the Compose stack:
```powershell
$env:BASE_URL = "http://127.0.0.1:8180"
$env:PROMETHEUS_URL = "http://127.0.0.1:9090"
node --env-file=.env --test tests/integration/*.test.cjs
node --env-file=.env scripts/rehearsal.cjs
node --env-file=.env scripts/field.cjs data/drift.json my-dive
node scripts/replay.cjs exports/my-dive.json
node --env-file=.env scripts/load.cjs healthy
node --env-file=.env scripts/outage.cjs
```

Stop without deleting PostgreSQL data: `docker compose down`.

## 3. UI State Division of Responsibilities (`U1`)
All frontend code uses React 19 functional components, `HashRouter` (`/dive/:id/{network,signal,journal}?v=`), Bootstrap 5, and responsive CSS (`web/`):

| Mechanism | Location | Responsibility |
|---|---|---|
| React Context (`Dive`) | `web/session.jsx` | Shares the active dive's live/historical snapshot, manifest, events, `busy` flag, error/status banner, `pending` retryable command, `send()`, and `refresh()` across `Network`, `Advice`, `Signal`, and `Journal` without prop drilling. |
| Redux Toolkit (`store`) | `web/session.jsx` | Holds **ephemeral client UI selection state** (`draft` packet chosen for sending, `selected` advice branch to inspect). Cleared/reset explicitly and never stores authoritative server state or JWTs. |
| Custom Hook (`useStation`) | `web/session.jsx` | Coordinates server communication lifecycle: polling live state (`5s` interval when viewing live), refetching when returning from `?v=` history, generating/persisting stable command keys in `localStorage` for same-key retries across reloads, handling disconnects, and surfacing `Accepted` / `Disconnected` / error banners. |
| Controlled Forms | `web/Login.jsx`, `web/Advice.jsx`, `web/Signal.jsx` | Keeps role login, dive name input, scenario preview inputs (`probabilities`, `removeWindows`, `bonuses`), and evidence `omit` selector explicitly synchronized with React state. |

*JWT trade-off:* Bearer tokens live in `sessionStorage` per browser tab (required by the operating agreement's JWT Bearer contract); each tab can hold a separate role session, with standard XSS protection reliance (no `dangerouslySetInnerHTML`, strict Content/CSP awareness in production).

## 4. Verification & Recovery Commands
- `npm.cmd run check` — Prettier formatting + `tsc --noEmit`
- `npm.cmd test` — 49 unit/domain/persistence tests
- `npm.cmd run oracle` — independent brute-force tree verification (`seed: 241911`, tol `1e-9`)
- `npm.cmd run evaluate` — held-out forecast Brier & calibration report
- `npm.cmd run e2e` — 3 Playwright journeys (multi-role Drift, keyboard/tree/preview/history, lost-send same-key retry)
- `node scripts/database-check.cjs` — disposable PG 17 upgrade, advisory lock wait, 40k-row `EXPLAIN ANALYZE`, triggers, `pg_dump`/`pg_restore`
- `node --env-file=.env scripts/resilience.cjs` — Redis-down & DB-down failure drill
- `node scripts/clean-check.cjs` — clean-room checkout verification
