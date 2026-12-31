import { BadRequestException } from "@nestjs/common";
import { plan } from "../domain/planner";
import type { State, Mission } from "../domain/types";
import type { Preview } from "./dto";
export function comparePlans(state: State, m: Mission, input: Preview) {
  const draft = structuredClone(m);
  const start = state.step + Number(state.phase === "InTransit");
  const future = draft.windows.slice(start);
  const remove = new Set(input.removeWindows);
  for (const id of remove)
    if (!future.some((w) => w.id === id))
      throw new BadRequestException("Can only remove a future window");
  draft.windows = draft.windows.filter((w) => !remove.has(w.id));
  if (input.forecast === "constant") {
    draft.model.version = "constant-" + m.model.version;
    for (const w of future) w.p = m.model.constant;
  }
  for (const [id, p] of Object.entries(input.probabilities ?? {})) {
    const w = future.find((w) => w.id === id);
    if (!w || remove.has(id) || !Number.isFinite(p) || p < 0 || p > 1)
      throw new BadRequestException(
        "Expected a remaining contact and probability from 0 to 1",
      );
    w.p = p;
  }
  for (const [id, bonus] of Object.entries(input.bonuses ?? {})) {
    const s = draft.sets.find((s) => s.id === id);
    if (!s || !Number.isFinite(bonus) || bonus < 0)
      throw new BadRequestException("Invalid collection bonus");
    s.bonus = bonus;
  }
  const baseline = plan(state, m),
    preview = plan(state, draft);
  return {
    sourceVersion: state.version,
    baseline,
    preview,
    policyComparison: { optimal: preview.optimal, greedy: preview.greedy },
    traceProbability: {
      baseline: baseline.traceProbability,
      preview: preview.traceProbability,
    },
    delta: preview.optimal - baseline.optimal,
    window: draft.windows[state.step]?.id ?? null,
  };
}
