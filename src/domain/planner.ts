import type { Mission, Position } from "./types";

type Outcome = {
  action: string;
  optimal: number;
  greedy: number;
  traceProbability: number;
};
type Branch = Outcome & {
  cost: number;
  probability: number;
  yes: Outcome;
  no: Outcome;
};
type Start = Position & { phase?: string; pending?: string; version?: number };

function combine(
  action: string,
  cost: number,
  q: number,
  yes: Outcome,
  no: Outcome,
): Branch {
  return {
    action,
    cost,
    probability: q,
    yes,
    no,
    optimal: q * yes.optimal + (1 - q) * no.optimal,
    greedy: q * yes.greedy + (1 - q) * no.greedy,
    traceProbability: q * yes.traceProbability + (1 - q) * no.traceProbability,
  };
}

function tie(a: Branch, b: Branch) {
  return (
    a.cost - b.cost || (a.action < b.action ? -1 : a.action > b.action ? 1 : 0)
  );
}

// A pairwise epsilon comparator is not transitive. Anchor each tie to the maximum.
function best(options: Branch[]) {
  let max = -Infinity;
  for (const o of options) max = Math.max(max, o.optimal);
  let choice: Branch | undefined;
  for (const o of options) {
    if (max - o.optimal <= 1e-6 && (!choice || tie(o, choice) < 0)) choice = o;
  }
  return choice!;
}

function explain(branch: Branch) {
  return {
    packet: branch.action,
    cost: branch.cost,
    probability: branch.probability,
    expected: branch.optimal,
    success: branch.yes.optimal,
    failure: branch.no.optimal,
    followUp: { received: branch.yes.action, lost: branch.no.action },
  };
}

export function plan(s: Start, m: Mission) {
  const started = performance.now();
  // Four disjoint six-bit fields fit in the low 24 bits. Energy uses the next five.
  const shifts = new Map(Object.keys(m.nodes).map((node, i) => [node, 6 * i]));
  const packets = m.packets.map((p, i) => ({ ...p, bit: 1 << i }));
  const mask = (ids: string[]) =>
    packets.reduce((n, p) => (ids.includes(p.id) ? n | p.bit : n), 0);
  let initial = 0;
  for (const [node, shift] of shifts) initial |= mask(s.copies[node]) << shift;
  const windows = m.windows.map((w) => ({
    ...w,
    from: shifts.get(w.sender)!,
    to: shifts.get(w.receiver)!,
  }));
  const surface = shifts.get("Ice")!;
  const terminal = Array.from(
    { length: 1 << packets.length },
    (_, held): Outcome => {
      let total = 0;
      for (const p of packets) if (held & p.bit) total += p.value;
      let traceProbability = 0;
      for (const set of m.sets) {
        const required = mask(set.requires);
        if ((held & required) !== required) continue;
        total += set.bonus;
        if (set.id === "Trace") traceProbability = 1;
      }
      return {
        action: "TERMINAL",
        optimal: total,
        greedy: total,
        traceProbability,
      };
    },
  );
  const memo = Array.from(
    { length: windows.length + 1 },
    () => new Map<number, Outcome>(),
  );
  const choices: ReturnType<typeof explain>[] = [];
  let explored = 0;

  function solve(step: number, energy: number, copies: number): Outcome {
    const key = (energy << 24) | copies;
    const cached = memo[step].get(key);
    if (cached) return cached;
    explored++;
    const w = windows[step];
    if (!w) {
      const outcome = terminal[(copies >>> surface) & 63];
      memo[step].set(key, outcome);
      return outcome;
    }
    const wait = solve(step + 1, energy, copies);
    const options = [combine("WAIT", 0, 1, wait, wait)];
    const available = (copies >>> w.from) & ~(copies >>> w.to) & 63;
    let greedy = wait.greedy;
    let highest = -Infinity,
      first = "";
    if (energy >= w.cost && available) {
      const remaining = energy - w.cost;
      const loss = solve(step + 1, remaining, copies);
      for (const p of packets) {
        if (!(available & p.bit)) continue;
        const delivered = solve(step + 1, remaining, copies | (p.bit << w.to));
        const send = combine(p.id, w.cost, w.p, delivered, loss);
        options.push(send);
        if (p.value > highest || (p.value === highest && p.id < first)) {
          highest = p.value;
          first = p.id;
          greedy = send.greedy;
        }
      }
    }
    const { action, optimal, traceProbability } = best(options);
    if (step === s.step) {
      while (options.length) {
        const next = best(options);
        choices.push(explain(next));
        options.splice(options.indexOf(next), 1);
      }
    }
    // Do not retain branch subtrees in the memo.
    const result = { action, optimal, greedy, traceProbability };
    memo[step].set(key, result);
    return result;
  }

  let outcome: Outcome;
  let pendingOutcomes: ReturnType<typeof explain>["followUp"] | undefined;
  if (s.phase === "InTransit" && s.pending) {
    // The send already paid. The relay can report either outcome, never choose an action.
    const w = windows[s.step];
    const delivered = initial | (mask([s.pending]) << w.to);
    const yes = solve(s.step + 1, s.energy, delivered);
    const no = solve(s.step + 1, s.energy, initial);
    outcome = combine(s.pending, 0, w.p, yes, no);
    pendingOutcomes = { received: yes.action, lost: no.action };
    explored++;
  } else {
    outcome = solve(s.step, s.energy, initial);
  }
  return {
    choices,
    ...(pendingOutcomes ? { pendingOutcomes } : {}),
    optimal: outcome.optimal,
    greedy: outcome.greedy,
    traceProbability: outcome.traceProbability,
    explored,
    elapsedMs: performance.now() - started,
    peakMemoryBytes: process.resourceUsage().maxRSS * 1024,
    model: m.model.version,
    version: s.version ?? 0,
  };
}
