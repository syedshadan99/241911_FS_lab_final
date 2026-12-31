// Read-only analysis of the supplied campaigns. No connection to the operational store.
const { plan } = require("../dist/domain/planner");
const { opening, decide } = require("../dist/dive");
const { freeze } = require("../dist/ocean");
const janus = freeze(require("../data/mission.json"));
const mirror = freeze(require("../data/mirror.json"));

function replay(m, log) {
  let s = opening(m);
  const states = [];
  for (const c of log) {
    if (s.phase === "Open") states.push(s);
    const actor =
      c.action === "resolve"
        ? "relay"
        : c.action === "publish"
          ? "scientist"
          : "pilot";
    s = decide(
      s,
      { ...c, version: s.version, key: "comparison-" + s.version },
      actor,
      m,
    );
  }
  return states;
}
function compare(m, states, modified) {
  // Evaluate the two policies at identical information sets, regardless of the
  // rehearsal operator's actual action. Never score a choice using future receipts.
  return states.map((s) => {
    const a = plan(s, m),
      b = plan(s, modified);
    return {
      window: m.windows[s.step].id,
      version: s.version,
      before: a.choices[0].packet,
      after: b.choices[0].packet,
      original: a.optimal,
      revised: b.optimal,
      change: b.optimal - a.optimal,
      traceBefore: a.traceProbability,
      traceAfter: b.traceProbability,
    };
  });
}
function changeLink(id, p) {
  return {
    ...janus,
    windows: janus.windows
      .filter((w) => w.id !== id || p !== null)
      .map((w) => (w.id === id ? { ...w, p } : w)),
  };
}
function summary(m) {
  const a = plan(opening(m), m);
  return { ...a, advantage: a.optimal - a.greedy };
}
const drift = replay(janus, require("../data/drift.json"));
const passage = replay(mirror, require("../data/passage.json"));
const constant = {
  ...janus,
  windows: janus.windows.map((w) => ({ ...w, p: janus.model.constant })),
};
const noBonus = {
  ...janus,
  sets: janus.sets.map((set) =>
    set.id === "Trace" ? { ...set, bonus: 0 } : set,
  ),
};
const stress = structuredClone(require("../data/mission.json"));
stress.energy = 24;
stress.windows.push(
  { ...stress.windows[5], id: "W11" },
  { ...stress.windows[9], id: "W12" },
);
const affected = (id, p) =>
  compare(
    janus,
    drift.slice(
      0,
      janus.windows.findIndex((w) => w.id === id),
    ),
    changeLink(id, p),
  );
const decisions = (s, m) => plan(s, m).choices;
console.log(
  JSON.stringify(
    {
      model: janus.model.version,
      constant: janus.model.constant,
      janus: summary(janus),
      mirror: summary(mirror),
      twelve: summary(freeze(stress)),
      constantAtLaunch: summary(constant),
      constantVsSelected: compare(janus, drift, constant),
      singleContact: affected("W4", 0.9),
      outage: affected("W8", 0),
      perfect: affected("W4", 1),
      removed: affected("W8", null),
      relayWithoutW8: decisions(drift[1], changeLink("W8", null)),
      traceBonus: compare(janus, drift, noBonus),
      drift: drift.map((s) => decisions(s, janus)),
      passage: passage.map((s) => decisions(s, mirror)),
    },
    null,
    2,
  ),
);
