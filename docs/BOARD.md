# Mission board

Local branch mission/release from tag baseline. Owner 241911 with Codex assistance. See AI_USAGE.md and the release record for evidence. Local review is separate from external approval.

| Story | User outcome and acceptance | Depends on | Implementation / reviewer | State |
|---|---|---|---|---|
| N1 | Pilot can trust energy after a loss and both rehearsals score correctly | Baseline | Lead / local tests | Verified 8b13039 |
| N2 | Pilot sees optimal replies matching the independent tree and held-out forecasts | N1 | Planning and forecast agents / lead | Verified 8b13039 |
| N3 | Scientist can distinguish the single Janus fit from both Mirror fits | N1 | Acoustics agent / lead | Verified 8b13039 |
| N4 | Operators can retry across two servers without changing history twice | N1–3 | Lead / integration tests | Verified locally |
| N5 | All roles can operate in separate browsers, revisit a decision and recover an interrupted send | N4 | Lead and acoustics agent / browser checks | Verified locally |
| N6 | Examiner sees real failure and recovery measurements | N4 | Lead and operations contributors / evidence review | Drill pending |
| N7 | Reviewer can reproduce release and restore a published dive | N5–6 | Lead / independent approval needed | Pending |

Done requires working implementation, documented contract, repeatable passing checks, reviewed diff, identified revision, deployed health and an authenticated workflow on that revision. Remote promotion additionally requires a reviewed pull request, green required checks and environment approval. Unavailable external review remains open.
