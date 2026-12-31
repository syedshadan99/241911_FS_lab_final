# NEREID HTTP contract

Use JSON. Every API response carries X-Request-Id, X-Release and X-Node. Supply Authorization with Bearer followed by the JWT for /api routes. The Postman environment takes base (no trailing slash), PILOT_PASSWORD, RELAY_PASSWORD and SCIENTIST_PASSWORD. Run the entire collection against Janus. Each run chooses a new dive. Leave passwords out of exported environments.

## Routes

| Method and path | Result |
|---|---|
| POST /login | Send name (pilot, relay, scientist) and password (at least eight characters, up to 72 UTF-8 bytes). Returns 201 with role and token. HS256, 45 minutes, issuer nereid, audience console |
| GET /health | ok, node, release. Database unavailable yields 503 |
| GET /metrics | Prometheus exposition, internal network only in Compose |
| GET /api/mission | Validated manifest with model, manifestId and windows[].p. Add ?dive=name for that frozen campaign |
| GET /api/dive/:id | State plus window, available, score, absent, science, manifestId, modelId |
| GET /api/dive/:id/events | Decisions in version order, without private replay responses |
| GET /api/dive/:id/advice | Exact policy from the specified information set |
| GET /api/dive/:id/analysis | Acoustic result. Optional omit names one packet to exclude without saving |
| GET /api/dive/:id/export | dive, release, manifest, opening, events and state, ready for scripts/replay.cjs |
| POST /api/dive/:id/preview | Read-only scenario comparison, 201 |
| POST /api/dive/:id | Commit a command and return its original resulting view, 201 |

The dive id is 1–40 lowercase ASCII letters, digits or hyphens. All dive GETs accept ?at=n for an unsigned decimal version, including zero. Omission requests latest. An unopened name reads Ready v0. History and export stop at the selected version. Only an accepted launch creates the row.

## Commands

```json
{"action":"send","packet":"TX","version":1,"key":"unique-key-for-this-send"}
```

Every command needs an integer version ≥ 0 and a key of 1–80 ASCII letters, digits, hyphens or underscores. Only the following extra fields are permitted and required.

| Action | Actor | Phase | Extra | Result |
|---|---|---|---|---|
| launch | pilot | Ready | none | Open |
| send | pilot | Open | packet | InTransit, energy spent |
| wait | pilot | Open | none | Next window or Review |
| resolve | relay | InTransit | outcome received or lost | Next window or Review |
| publish | scientist | Review | none | Published |

For a retry send the identical command with the same actor, dive and key. It returns the first result even after later decisions. Fetch latest separately. Each accepted event has seq, dive, version, actor, key, command, snapshot, at, requestId, release, manifestId and modelId. A receipt uses the pending packet in the immediately preceding send. The corresponding snapshot.receipts entry records window, packet and result (received, lost or skipped).

## Read shapes

- State contains version, phase, step, energy, pending (empty when clear), copies by node and receipts. The score has base, bonuses (id, points, missing) and total. absent entries identify missing recordings, their holders, reachable and minimumEnergy assuming successful future links. An outstanding send has already paid.
- Advice contains choices ranked best first, optimal, greedy, traceProbability, explored, elapsedMs, peakMemoryBytes (process high-water RSS), model and version. A choice gives packet, cost, probability, expected, success, failure and followUp.received and followUp.lost. WAIT has probability 1 with the same continuation twice. TERMINAL marks the horizon. During transit only pendingOutcomes gives the two follow-ups. Review and Published have no choices.
- Analysis has readings (id, node, raw and times in ms), verdict, missing, fits, bounds, closestRejected and proposal. Each fit has x, y in metres, delay and rms in ms and records with id, 1-based peaks, and matches (target, observed, residual in ms). Predictions in proposal are separate from observations.

## Preview

```json
{"at":4,"probabilities":{"W5":0},"removeWindows":["W6"],"bonuses":{"Trace":50},"forecast":"selected"}
```

All fields are optional. Only uncommitted windows are editable. A removed contact cannot also have a probability. Forecast is selected or constant. Each probability is in [0,1]. Bonuses are nonnegative. Returns sourceVersion, window, baseline, preview, policyComparison (optimal, greedy), traceProbability (baseline, preview) and delta in expected points. No key is consumed.

## Errors

```json
{"statusCode":409,"error":"Conflict","message":"Version conflict","requestId":"uuid"}
```

400 means malformed data, unknown packet or invalid version query. 401 requires login. 403 means wrong role. 409 means stale command, key conflict, wrong phase or illegal transfer given the holdings or budget. 503 indicates an unavailable or busy authoritative store. Retry uncertain writes with the same key. Redis outages fall back to the database.
