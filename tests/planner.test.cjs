const { test } = require("node:test");
const assert = require("node:assert/strict");
const { plan } = require("../dist/domain/planner");
const { freeze } = require("../dist/ocean");
const { opening } = require("../dist/dive");
const { verifyTree, generate } = require("../scripts/oracle.cjs");

const mirror = freeze(require("../data/mirror.json"));
const start = opening(mirror);
const direct = {
  ...mirror,
  windows: [{ ...mirror.windows[0], receiver: "Ice", p: 1 }],
};

test("the complete five-window Mirror policy matches independent enumeration", () => {
  const input = structuredClone(start);
  assert.ok(verifyTree(mirror) > 50);
  const a = plan(input, mirror);
  assert.deepEqual(input, start);
  assert.equal(a.choices[0].packet, "TX");
  assert.ok(a.explored > 1 && a.elapsedMs >= 0 && a.peakMemoryBytes > 0);
});

test("generated small trees agree on each branch and policy", () => {
  for (const m of generate()) assert.ok(verifyTree(m) >= m.windows.length + 1);
});

test("same score can hide different future relay choices", () => {
  const m = { ...direct, windows: [{ ...direct.windows[0], sender: "Bell" }] };
  const state = structuredClone(start);
  state.copies.Bell = [];
  assert.equal(plan(state, m).choices[0].packet, "WAIT");
  state.copies.Bell.push("TX");
  assert.equal(plan(state, m).choices[0].packet, "TX");
});

test("outcomes share the send cost even if delivery fails", () => {
  const m = { ...direct, windows: [direct.windows[0], direct.windows[0]] };
  const tx = plan({ ...start, energy: 1 }, m).choices.find(
    (c) => c.packet === "TX",
  );
  assert.equal(tx.failure, 0);
  assert.equal(tx.success, 10);
  assert.equal(tx.followUp.lost, "WAIT");
});

test("WAIT wins within one millionth even if the send adds a little value", () => {
  const choose = (p) =>
    plan(start, { ...direct, windows: [{ ...direct.windows[0], p }] })
      .choices[0].packet;
  assert.equal(choose(0.00000009), "WAIT");
  // TX earns 1.1e-6, LOG 0.77e-6 and WAIT 0. Only the sends tie at the maximum.
  assert.equal(choose(0.00000011), "LOG");
  assert.equal(choose(0.0000004), "TX");
});

test("tied sends prefer ASCII packet order, regardless of catalogue order", () => {
  const m = {
    ...direct,
    packets: direct.packets.map((p) => ({ ...p, value: 5 })),
  };
  assert.equal(plan(start, m).choices[0].packet, "LOG");
});

test("insufficient energy leaves one free action and a terminal continuation", () => {
  const { choices } = plan({ ...start, energy: 0 }, direct);
  assert.equal(choices.length, 1);
  assert.equal(choices[0].packet, "WAIT");
  assert.equal(choices[0].cost, 0);
  assert.equal(choices[0].followUp.received, "TERMINAL");
});

test("pending receipt is conditioned on the accepted send, never charged twice", () => {
  const a = plan(
    { ...start, energy: 0, phase: "InTransit", pending: "TX" },
    direct,
  );
  assert.deepEqual(a.choices, []);
  assert.equal(a.optimal, 10);
  assert.equal(a.pendingOutcomes.received, "TERMINAL");
});

test("Trace completion probability follows the chosen branches", () => {
  const m = { ...direct, windows: [{ ...direct.windows[0], p: 0.25 }] };
  const s = structuredClone(start);
  s.copies.Ice = ["M", "B"];
  const a = plan(s, m);
  assert.equal(a.traceProbability, 0.25);
  assert.equal(a.optimal, 0.25 * 72 + 0.75 * 24);
  assert.equal(a.choices[0].success, 72);
});

test("no action remains at review or publication", () => {
  for (const phase of ["Review", "Published"]) {
    const s = {
      ...start,
      step: 1,
      phase,
      copies: { ...start.copies, Ice: ["B"] },
    };
    const a = plan(s, direct);
    assert.deepEqual(a.choices, []);
    assert.equal(a.optimal, 12);
    assert.equal(a.greedy, 12);
  }
});
