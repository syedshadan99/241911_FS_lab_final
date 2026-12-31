import { createClient } from "redis";
import { Counter } from "prom-client";
import type { view } from "../dive";
const hits = new Counter({
  name: "nereid_cache_reads_total",
  help: "Versioned read paths",
  labelNames: ["result"],
});
const cache = process.env.REDIS_URL
  ? createClient({
      url: process.env.REDIS_URL,
      disableOfflineQueue: true,
      socket: { connectTimeout: 1000 },
    })
  : null;
export function connectCache() {
  cache?.on("error", () =>
    console.warn(JSON.stringify({ event: "cache_offline" })),
  );
  void cache?.connect().catch(() => console.warn("Cache unavailable"));
}
type View = ReturnType<typeof view>;
export async function readThrough(key: string, load: () => Promise<View>) {
  if (cache?.isReady) {
    try {
      const raw = await cache.withCommandOptions({ timeout: 250 }).get(key);
      if (raw) {
        const result = JSON.parse(raw);
        hits.inc({ result: "hit" });
        return result as View;
      }
    } catch {
      /* The database is authoritative. */
    }
  }
  hits.inc({ result: cache?.isReady ? "miss" : "offline" });
  const data = await load();
  if (cache?.isReady)
    await cache
      .withCommandOptions({ timeout: 250 })
      .set(key, JSON.stringify(data), { EX: 60 })
      .catch(() => null);
  return data;
}
