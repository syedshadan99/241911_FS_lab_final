# PostgreSQL recovery exercise

After `npm ci` and `npm run build`, run `node scripts/database-check.cjs` from the repository root with Docker running. The script starts two disposable `postgres:17-alpine` containers with random names and passwords on temporary loopback ports. It ignores deployed database and cache settings. The run overwrites [the measurement record](evidence/database.json) and stops its containers. It retains neither a dump nor an authentication token.

## What changed during upgrade

For an application installation, set the database URL and run `npm run migrate` once before opening traffic. The first TypeORM migration installs the starter tables if absent. The second adds frozen mission inputs, opening state, version and generation, journal identities, original responses, constraints and immutability triggers. PostgreSQL applies both migrations in one transaction.

The exercise began with the starter SQL and a Janus launch stored at v1. Migration retained the state and decision, reconstructed the response and allowed an identical retry. Running migration again applied zero changes. The original v1 dive subsequently accepted the remaining 19 Drift commands.

Legacy rows contain no archived model or manifest. Back up the database first and select the matching scenario, catalogue and model before migrating. Rebuilt legacy responses reflect the selected inputs and corrected code. The v1 exercise provides no evidence that older records with incorrect energy accounting would reproduce. Preserve their original snapshots, check each through replay and investigate any first divergence before promoting an upgrade.

## Transaction and locks

Every command first takes a transaction-scoped advisory lock on the hash of the dive name, covering even an absent row. It then locks an existing dive row for update. One transaction checks command identity, writes state, appends the decision and stores the successful response. The unique dive/key and dive/version indexes enforce independent invariants. Release occurs at commit or rollback. Unrelated dives can proceed independently. A hash collision could add contention between different names while their rows and decisions remain separate.

In the recorded run, backend 63 held the advisory lock for an unopened dive. Backend 60 was observed waiting on that lock through `pg_locks` and `pg_blocking_pids`. An unrelated launch reached v1 within 57.1 ms from the start of contention. The blocked transaction timed out at 2,006.9 ms with SQLSTATE `55P03` and zero journal rows. After release two new launch keys raced from v0. One committed and the other conflicted. Both before and after restore PostgreSQL rejected journal update, deletion, truncation and alteration of the frozen manifest. These triggers guard ordinary writes. An administrator able to disable triggers must remain trusted.

## History lookup

The exercise copied the complete 20-command publication to 2,000 synthetic dives after taking the backup. A total of 40,022 decisions were present when `ANALYZE` refreshed statistics. The evidence includes the parameterized query and PostgreSQL's full `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` plan.

At `sample-1000` v7, the planner correctly estimated one row. An index scan on `decision_dive_version_key` used both columns, with three shared buffer hits and zero shared reads. Execution took 0.048 ms in that warm run. This excludes HTTP and connection overhead. A B-tree ordered by dive then version supports both exact snapshots and ordered per-dive ranges. Every append must also enforce uniqueness and maintain the B-tree, spending extra storage, write-ahead log traffic and sometimes a page split.

## Recovering the flight recorder

The script runs `pg_dump -Fc` in the first instance and streams the archive into `pg_restore --exit-on-error` in a fresh instance. It checks distinct PostgreSQL system identifiers, reconnects TypeORM and compares the entire publication and journal. The standalone replay command runs against separate original and restored exports. Both reproduce v20 with 107 points, no remaining energy and Delayed. A second, unfinished dive resumed from v1 and accepted a wait at v2.

Replay through v2 alone reproduces TX in transit, 16 energy, empty Ice and no receipts. The pilot must wait for the relay. The window at the pending step and the immediately preceding pilot send identify the packet and contact for the receipt. Repeating the original relay command after restoration returned the original v3 response despite the dive having reached v20.

Opening holdings, frozen catalogue, model, forecasts and ordered validated inputs with actors suffice to recompute operational state under the same rules. A working restore also preserves command keys, original responses, timestamps, request IDs, release information, schema and current state for exact retries, audit and resumption. Derived scores, acoustic fits, advice and cache entries can be regenerated.
