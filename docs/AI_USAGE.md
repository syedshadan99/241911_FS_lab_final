# AI Assistance Log (`E2`)

Exam policy permits AI tools provided significant assistance, claims considered, independent verification, and final decisions are recorded. No passwords, private keys, or `.env` values were shared with AI tools.

| Date / Stage | Tool | Claim or Output Considered | How It Was Checked | Decision |
|---|---|---|---|---|
| Commits `8b13039`–`fbb96d6` | OpenAI Codex | Implemented domain fixes (charge-on-send, strict DTOs, frozen manifests/models, full-precision acoustics, DP planner, logistic training transform `range/25`, migrations, Redis versioned cache, React consoles, Compose/CI scripts, tests & docs). | Verified locally and in Docker via `npm.cmd run build`, `npm.cmd run check`, `npm.cmd test` (49/49), `npm.cmd run oracle`, `npm.cmd run evaluate`, `tests/integration/api.test.cjs` (8/8 against live PG/Redis Compose), Janus/Mirror rehearsals + `scripts/replay.cjs`, and committed evidence JSONs. | Retained; **student must personally review and own all code/decisions before viva.** |
| Verification & fixes `e50e0ca` | Antigravity | Investigated `EADDRINUSE` on port `3000` (existing PID `6736` from 3:16 PM), noticed `east`/`west` containers ran older image `8b13039-dev`, spotted undisposed `route.fetch()` response and unguarded context closing in `tests/e2e/mission.spec.cjs`. | Confirmed port owner via `Get-NetTCPConnection`, verified `/health` returned `8b13039-dev` before rebuild and alternating `east`/`west` `de9f21e` after rebuild, formatted with Prettier, ran `npm.cmd ci`, `npm.cmd run check`, `npm.cmd run e2e` (3/3 clean exit in 18.9s), and `8/8` Compose integration tests. | Rebuilt `nereid:local` at `de9f21e` and committed E2E cleanup fix `e50e0ca`. Note: original single Playwright hang did not reproduce, so root cause was not overclaimed. |
| Audit & evidence completion (`df8ac1c`+) | Antigravity | Audited repo against PDF + `doc/REQUIREMENTS.md` (`docs/AUDIT.md`); executed `scripts/load.cjs healthy` and `scripts/outage.cjs` against live Compose (`8180`); drafted `INCIDENT.md`, `DECISIONS.md`, `WORK_RECORD.md`, `SELF_REVIEW.md`, `OPERATIONS.md`, `REPORT.md`. | Backed every numeric claim by actual tool outputs and saved JSON (`load-healthy.json`, `load-interrupted.json`, `alert-fired.json`). Marked external/human gaps (GitHub PR/CI, GHCR staging, usability observation, viva) honestly as List B. | Accepted verified artifacts; human sign-off required below. |

## Student Sign-Off (complete before submission)
- [ ] I reviewed the code paths I will defend in the viva (UI click → API → transaction/journal → replay, and planner/acoustics calculations).
- [ ] I confirmed no secrets, tokens, or other students' work were pasted into AI tools.
- [ ] Name / Roll No: `241911` — Date: `________________`
