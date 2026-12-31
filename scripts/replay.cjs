const { opening, view, decide } = require("../dist/dive");
const { mission } = require("../dist/ocean");
const { isDeepStrictEqual: equal } = require("node:util");
function replay(input, at) {
  const legacy = Array.isArray(input);
  const events = legacy ? input : input.events,
    m = legacy ? mission : input.manifest;
  const end = at ?? events.length;
  if (!Number.isSafeInteger(end) || end < 0 || end > events.length)
    throw Error("Unknown decision");
  let state = opening(m);
  if (!legacy && !equal(state, input.opening))
    throw Error("Divergence at v0: opening");
  const keys = new Set();
  for (let i = 0; i < end; i++) {
    const e = events[i];
    try {
      if (e.version !== i + 1 || keys.has(e.key) || e.command.key !== e.key)
        throw Error("Invalid sequence or identity");
      keys.add(e.key);
      if (
        !legacy &&
        (e.dive !== input.dive ||
          e.manifestId !== m.manifestId ||
          e.modelId !== m.model.version)
      )
        throw Error("Different mission or model");
      state = decide(state, e.command, e.actor, m);
      if (!equal(e.snapshot, state)) throw Error("Journal snapshot");
    } catch (error) {
      throw Error("Divergence at v" + (i + 1) + ": " + error.message);
    }
  }
  const result = JSON.parse(JSON.stringify(view(state, m)));
  if (!legacy && end === events.length && !equal(result, input.state))
    throw Error("Divergence at v" + end + ": final view");
  return result;
}
module.exports = { replay };
if (require.main === module) {
  const data = JSON.parse(
    require("node:fs")
      .readFileSync(process.argv[2], "utf8")
      .replace(/^\uFEFF/, ""),
  );
  const state = replay(
    data,
    process.argv[3] === undefined ? undefined : Number(process.argv[3]),
  );
  console.log(JSON.stringify(state, null, 2));
}
