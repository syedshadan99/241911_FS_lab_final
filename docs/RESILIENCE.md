# Cache and database failure exercise

Use a dedicated Compose stack with Janus selected. This exercise temporarily stops Redis and then PostgreSQL, one service at a time. Set `BASE_URL` to the local edge address and run `node --env-file=.env scripts/resilience.cjs`. The recorded run used `http://127.0.0.1:8180`. Each service restarts in a finally block. If the script is forcibly terminated, run `docker compose start cache db` and check `docker compose ps`.

The script sums the two API replicas' Prometheus cache counters before and after each read. Run without another workload to isolate each change. A fresh version-1 read should miss, the second should hit, and a version-2 read after the send must miss and show 16 energy. Cache keys combine dive ID, per-dive generation, version and release with a 60-second expiry. PostgreSQL supplies the current version before any lookup, so the next version selects a different key immediately. Old versions expire naturally.

With Redis stopped the relay still commits its receipt, and a live read uses the database. Each such read needs additional SQL and view reconstruction. The single samples in [the evidence](evidence/resilience.json) include local network and scheduling overhead and cannot establish a general latency difference. After restart a version-3 miss followed by a hit verifies that caching resumed.

With PostgreSQL stopped, both health and a previously warm dive should return 503. The first attempt on `resilience-1798711887441` returned 503 for health but 502 for the next read. NGINX was configured to retry HTTP 503 and could exclude both replicas during a shared outage. The API replicas themselves remained running. After recovery the script checks the three original command keys, completes Drift, and compares the full version-20 publication from each replica against the scientist's response. It also checks every key in journal order.

## Recorded result

After removing HTTP 503 from the proxy retry list and reloading NGINX, the complete rerun passed on `resilience-1798712004986` with the development image labelled `8b13039-dev`. The cold read took 32.02 ms on east and the warm read took 12.17 ms on west. The post-send miss showed version 2 and 16 energy. A receipt committed while Redis was offline and a fallback read returned version 3 in 6.30 ms. Once Redis restarted, the next two reads registered a miss and a hit.

With PostgreSQL offline both checks returned 503 in approximately three seconds. After restart the original three decisions were intact. The publication request `e65e087b-5489-42c8-b5b8-01904ded9db4` on west appears in the journal as command `c19`. East and west each returned the identical version-20 statement with 107 points, zero energy and a Delayed finding. All seven running services reported healthy at the end of the check.
