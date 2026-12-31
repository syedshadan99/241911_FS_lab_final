# NEREID — API Contract

Keep every starter route and response field. Additions are marked **NEW**. JSON only. Every response carries `X-Request-Id` and `X-Node` (instance id).

## Auth
`POST /login` `{ "name": "pilot|relay|scientist", "password": "8–120 chars" }` → **201** `{ "role", "token" }`. JWT HS256, issuer `nereid`, audience `console`, 45 min, shared secret across replicas. All `/api/*` need `Authorization: Bearer <token>`.

`GET /health` → `{ ok, node }` (503 when PostgreSQL is unreachable). `GET /metrics` → Prometheus text; blocked at NGINX.

## Errors
```json
{ "statusCode": 409, "error": "Conflict", "message": "Version conflict", "requestId": "..." }
```
| Status | When |
|---|---|
| 400 | Bad JSON, unknown field, field not allowed for the action, unknown packet id, bad dive name, bad or future `at` |
| 401 | Missing, invalid or expired token; wrong password |
| 403 | Role not allowed for the action |
| 409 | Stale version, wrong phase, illegal send (not held, already at receiver, not enough energy), command key reused with a different meaning |
| 503 | Database unavailable or lock wait exceeded; safe to retry with the **same key** |

The starter returns 400 for an unavailable packet. Changing it to 409 follows the brief's "conflict with accepted state"; record this as a decision.

## Reads
| Route | Returns |
|---|---|
| `GET /api/mission` (`?dive=` **NEW**) | Manifest + `model` + each window's `p`. With `dive`, that dive's frozen copy |
| `GET /api/dive/:id` (`?at=n`) | Dive view. Unopened dive = opening state, version 0 |
| `GET /api/dive/:id/events` | Journal array, ascending version |
| `GET /api/dive/:id/advice` (`?at=n`) | Advice |
| `GET /api/dive/:id/analysis` (`?at=n&omit=TX`) | Reconstruction |
| `GET /api/dive/:id/export` (`?at=n`) **NEW** | Manifest, model identity, decisions, receipts, holdings, score, acoustic evidence, release id. No tokens or keys beyond command keys |

### Dive view
```json
{ "version": 3, "phase": "Open", "step": 1, "energy": 16, "pending": "",
  "copies": { "Kite": ["TX","LOG"], "Bell": ["B","ICE","TX"], "Moth": ["M","MAP"], "Ice": [] },
  "receipts": [ { "window": "W1", "packet": "TX", "result": "received" } ],
  "window": { "id": "W2", "sender": "Moth", "receiver": "Bell", "cost": 2, "noise": 21, "turbulence": 27, "range": 8 },
  "available": ["M","MAP"],
  "score": { "base": 0, "bonuses": [ { "id": "Trace", "points": 0, "missing": ["TX","B","M"] } ], "total": 0 },
  "science": { "readings": [], "fits": [], "verdict": "Insufficient" } }
```
`phase`: `Ready|Open|InTransit|Review|Published`. `result`: `received|lost|skipped`. `missing` is **NEW**. In `InTransit`, energy is already deducted and `available` is `[]`.

### Advice
```json
{ "choices": [ { "packet": "TX", "expected": 99.18, "success": 0, "failure": 0,
      "probability": 0.97, "cost": 1,
      "followUp": { "received": "…", "lost": "…" } } ],
  "explored": 0, "elapsedMs": 0, "peakMemoryBytes": 0, "model": "…", "version": 0 }
```
(Zeros are placeholders.) Sorted best first by the P3 rule. `packet` may be `WAIT`, whose `success` equals `failure`. `followUp` is `TERMINAL` after the last window. Review/Published: `choices: []`. InTransit: `choices: []` plus `pendingOutcomes: { received, lost }`.

### Analysis
```json
{ "readings": [ { "id": "B", "node": "Bell", "raw": [], "times": [] } ],
  "fits": [ { "x": 900, "y": 600, "delay": 320, "rms": 1.928,
      "records": [ { "id": "B", "peaks": [2,3,5],
          "matches": [ { "target": 0, "observed": 0, "residual": 0 } ] } ] } ],
  "verdict": "Delayed" }
```
`peaks` (1-based indices) is **NEW**. `omit` is a preview and never stored.

## Commands
`POST /api/dive/:id` → **201** dive view.
```json
{ "key": "[A-Za-z0-9_-]{1,80}", "version": 0, "action": "launch|send|resolve|wait|publish",
  "packet": "send only, required", "outcome": "resolve only, required: received|lost" }
```
| Action | Role | From → To |
|---|---|---|
| launch | pilot | Ready → Open |
| send | pilot | Open → InTransit |
| wait | pilot | Open → Open/Review |
| resolve | relay | InTransit → Open/Review |
| publish | scientist | Review → Published |

Processing order:
1. Authenticate, validate the DTO and action-specific fields, check role.
2. Begin transaction; take the per-dive advisory lock, then the dive row lock.
3. Look up `(dive, key)`. Same actor and same fingerprint (version, action, packet, outcome) → return the **stored original response**. Otherwise 409. This comes before the version check, so retries work.
4. Check version, then phase and legality.
5. Save state, journal row and response. Commit.

A rejected command writes nothing and does not consume its key. A repeated receipt with the same key returns the original response; with a new key it gets 409.

### Journal entry
`{ seq, dive, version, actor, key, command, snapshot, at, manifestId, modelId }` — the last two are **NEW**. The stored replay response is not exported.

## Previews **NEW**
`POST /api/dive/:id/preview` (any role, never writes)
```json
{ "at": 4, "probabilities": { "W5": 0 }, "removeWindows": ["W6"], "bonuses": { "Trace": 50 }, "forecast": "selected|constant" }
```
All fields optional. Only future windows may be changed; `q` in [0,1]; unknown ids → 400. Returns `{ sourceVersion, baseline: Advice, preview: Advice, policyComparison: { optimal, greedy }, traceProbability: { baseline, preview } }`. `bonuses` is for analysis only; the official scoring never changes.
