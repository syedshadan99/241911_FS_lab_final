// Reference tree: deliberately no planner, scoring, or transition imports.
const assert = require("node:assert/strict");
const seed = 241911;

function generate() {
  let state = seed;
  const draw = (bound) => {
    state = (state * 48271) % 2147483647;
    return state % bound;
  };
  return Array.from({ length: 12 }, (_, i) => {
    const m = structuredClone(require("../data/mirror.json"));
    m.model = { version: "oracle-" + i };
    m.energy = draw(11);
    for (const packet of m.packets) packet.value = draw(15);
    for (const set of m.sets) set.bonus = draw(32);
    m.windows = m.windows.slice(0, 4 + draw(2)).map((w) => {
      const sender = ["Kite", "Bell", "Moth"][draw(3)];
      const others = Object.keys(m.nodes).filter((id) => id !== sender);
      return {
        ...w,
        sender,
        receiver: draw(2) ? "Ice" : others[draw(others.length)],
        cost: 1 + draw(3),
        p: draw(11) / 10,
      };
    });
    return m;
  });
}

function enumerate(m, visit) {
  const copies = Object.fromEntries(
    Object.keys(m.nodes).map((node) => [node, []]),
  );
  for (const p of m.packets) copies[p.source].push(p.id);
  const price = (id) => m.packets.find((p) => p.id === id).value;
  function walk(s) {
    const w = m.windows[s.step];
    if (!w) {
      const surface = new Set(s.copies.Ice);
      const complete = (set) => set.requires.every((id) => surface.has(id));
      let total = 0;
      for (const id of surface) total += price(id);
      for (const set of m.sets) if (complete(set)) total += set.bonus;
      const result = {
        action: "TERMINAL",
        optimal: total,
        greedy: total,
        trace: Number(
          m.sets.some((set) => set.id === "Trace" && complete(set)),
        ),
      };
      visit(s, [], result);
      return result;
    }
    const options = [];
    const next = { ...s, step: s.step + 1 };
    const wait = walk(next);
    options.push({ packet: "WAIT", cost: 0, yes: wait, no: wait, ...wait });
    for (const packet of s.copies[w.sender]) {
      if (s.energy < w.cost || s.copies[w.receiver].includes(packet)) continue;
      const loss = { ...next, energy: s.energy - w.cost };
      const success = structuredClone(loss);
      success.copies[w.receiver].push(packet);
      const yes = walk(success),
        no = walk(loss);
      const mean = (key) => no[key] + w.p * (yes[key] - no[key]);
      options.push({
        packet,
        cost: w.cost,
        yes,
        no,
        optimal: mean("optimal"),
        greedy: mean("greedy"),
        trace: mean("trace"),
      });
    }
    const max = Math.max(...options.map((c) => c.optimal));
    const ascii = (a, b) =>
      a.packet < b.packet ? -1 : a.packet > b.packet ? 1 : 0;
    const best = options
      .filter((c) => max - c.optimal <= 1e-6)
      .sort((a, b) => a.cost - b.cost || ascii(a, b))[0];
    const greedy =
      options
        .slice(1)
        .sort((a, b) => price(b.packet) - price(a.packet) || ascii(a, b))[0] ||
      options[0];
    const result = {
      action: best.packet,
      optimal: best.optimal,
      greedy: greedy.greedy,
      trace: best.trace,
    };
    visit(s, options, result);
    return result;
  }
  return walk({ copies, energy: m.energy, step: 0 });
}

function verifyTree(m) {
  if (m.windows.length > 5) throw Error("Oracle limit is five contacts");
  const { plan } = require("../dist/domain/planner");
  const near = (a, b) =>
    assert.ok(Math.abs(a - b) <= 1e-9, a + " differs from " + b);
  let checked = 0;
  enumerate(m, (s, options, expected) => {
    const actual = plan(s, m);
    assert.equal(actual.choices[0]?.packet ?? "TERMINAL", expected.action);
    assert.equal(actual.choices.length, options.length);
    near(actual.optimal, expected.optimal);
    near(actual.greedy, expected.greedy);
    near(actual.traceProbability, expected.trace);
    assert.ok(actual.optimal + 1e-6 * m.windows.length >= actual.greedy);
    for (const option of options) {
      const c = actual.choices.find((c) => c.packet === option.packet);
      assert.equal(c.cost, option.cost);
      near(c.expected, option.optimal);
      near(c.success, option.yes.optimal);
      near(c.failure, option.no.optimal);
      assert.equal(c.followUp.received, option.yes.action);
      assert.equal(c.followUp.lost, option.no.action);
    }
    checked++;
  });
  return checked;
}
module.exports = { verifyTree, generate, enumerate };
if (require.main === module) {
  const { freeze } = require("../dist/ocean");
  const mirror = freeze(require("../data/mirror.json"));
  console.log({
    seed,
    mirrorNodes: verifyTree(mirror),
    syntheticNodes: generate().map(verifyTree),
    tolerance: 1e-9,
  });
}
