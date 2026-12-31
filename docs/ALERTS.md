# Monitoring and recovery

Compose provisions Grafana at http://127.0.0.1:3100/d/nereid and Prometheus at http://127.0.0.1:9090/alerts. Sign in to Grafana as admin with the local Grafana password. The `ocean` data source reads the `nereid` job. Scrapes and alert evaluations run every three seconds. Prometheus displays alert states locally. External paging is outside this lab.

## NereidRedundancyLost

Fewer than two reachable targets for ten seconds triggers a critical alert. The first failed scrape starts the timer. Three-second evaluations mean the first firing evaluation can occur twelve seconds later. Check the target errors, the API scrape health panel and `docker compose ps`. An unreachable metrics endpoint may also indicate a network or scrape failure. Check HTTP health separately before replacing an API process.

For a controlled drill **only on the isolated lab stack**, start with both targets up. Run `docker compose stop west`. Keep east running and send requests through the edge. After about 20 seconds capture `http://127.0.0.1:9090/api/v1/alerts`, target states and timestamps. Recover with `docker compose start west`. If the container was replaced and its address changed, use `docker compose exec -T edge nginx -s reload` after west is healthy. Confirm that both targets are up for consecutive evaluations, the alert clears, and repeated reads through the edge show both X-Node values for the same published version and score.

## NereidSlowResponses

The estimated 95th percentile across both APIs must exceed 500 ms over a rolling two-minute histogram for 30 seconds to fire. Compare per-replica latency and traffic, HTTP 5xx fraction, memory and cache paths. Inspect database waits and the slow request's replica logs. Stop nonessential load first. Restore lost capacity, cache connectivity or database availability according to the observed failure. Retry uncertain commands with the same key and payload. Confirm recovery with sustained traffic, two minutes of p95 at or below 500 ms and a cleared alert.

The histogram includes all HTTP endpoints. The exam's live-read target instead uses complete client durations at nearest rank. A quiet graph alone cannot establish recovery. The cache fraction counts hits over hits, misses and offline reads. No traffic can produce an empty panel. Accepted decisions exclude idempotent retries. A very short run can finish between scrapes, so use the journal for exact counts.

## Correlating an incident

Record UTC start and end times, release, dive and version. In the browser network inspector copy only X-Request-Id and X-Node. Find that identifier in `docker compose logs --since 10m east west`. For a committed decision, match requestId and key in the authenticated events view. Check the resulting version, actor, action and snapshot. A retry can have a new HTTP identifier, so follow its stable key back to the original entry. For a failed request with no journal entry, query the latest version and reconcile by key before assuming the send failed. Aggregated graphs cannot identify an individual write or a request rejected at the proxy. Consult edge logs and client timings for those cases.

## Checks

Prometheus 3.5 promtool parsed the mounted configuration, both rules and all eight dashboard expressions. Synthetic series tested redundancy pending, firing and clearing, and the transition to firing at sustained 975 ms p95. Those simulations are separate from the running-stack drill. To repeat syntax checks on an active stack run `docker compose exec -T prometheus promtool check config /etc/prometheus/prometheus.yml`.
