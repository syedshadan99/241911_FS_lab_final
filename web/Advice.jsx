import React, { useEffect, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Link } from "react-router-dom";
import { Split, ArrowRight, GitBranch, SlidersHorizontal } from "lucide-react";
import { actions, api, pct, useDive } from "./session";
const points = (x) => x.toFixed(2);
function Sandbox() {
  const { m, s, path } = useDive();
  const [mode, choose] = useState("probability"),
    [contact, set] = useState(""),
    [amount, update] = useState("0");
  const [data, show] = useState(null),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const windows = m.windows.slice(s.step + Number(s.phase === "InTransit"));
  const target = contact || windows[0]?.id;
  const bonus = mode === "bonus",
    adjust = mode === "probability";
  async function preview(e) {
    e.preventDefault();
    const change = bonus
      ? { bonuses: { Trace: Number(amount) } }
      : adjust
        ? { probabilities: { [target]: Number(amount) } }
        : mode === "remove"
          ? { removeWindows: [target] }
          : { forecast: "constant" };
    wait(true);
    fail("");
    try {
      show(await api(path + "/preview", { at: s.version, ...change }));
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  if (!windows.length) return null;
  return (
    <details className="sandbox no-print">
      <summary>
        <SlidersHorizontal size={16} /> Compare a scenario
      </summary>
      <form
        onSubmit={preview}
        onChange={() => {
          show(null);
          fail("");
        }}
      >
        <fieldset disabled={busy} className="buttons">
          <label>
            Change
            <select
              value={mode}
              onChange={(e) => {
                choose(e.target.value);
                update("0");
              }}
            >
              <option value="probability">Link probability</option>
              <option value="remove">Remove contact</option>
              <option value="constant">Constant model</option>
              {m.sets.some((x) => x.id === "Trace") && (
                <option value="bonus">Trace bonus</option>
              )}
            </select>
          </label>
          {(adjust || mode === "remove") && (
            <label>
              Contact
              <select value={target} onChange={(e) => set(e.target.value)}>
                {windows.map((w) => (
                  <option key={w.id}>{w.id}</option>
                ))}
              </select>
            </label>
          )}
          {(bonus || adjust) && (
            <label>
              {bonus ? "Points" : "Chance (0–1)"}
              <input
                type="number"
                required
                min="0"
                max={bonus ? undefined : 1}
                step="any"
                value={amount}
                onChange={(e) => update(e.target.value)}
              />
            </label>
          )}
          <button className="primary">Preview</button>
        </fieldset>
      </form>
      {error && <p role="alert">{error}</p>}
      {data && (
        <div className="result">
          <strong>Preview only · v{data.sourceVersion}</strong>
          {[data.baseline, data.preview].map((a, i) => (
            <p key={i}>
              {i ? "Preview" : "Recorded"} ·{" "}
              {(i ? data.window : s.window?.id) || "End"} ·{" "}
              {a.choices[0]?.packet ||
                (a.pendingOutcomes ? "Pending" : "Terminal")}{" "}
              · {points(a.optimal)} pts · Trace {pct(a.traceProbability)}
            </p>
          ))}
          <b>
            Expected change {data.delta >= 0 ? "+" : ""}
            {points(data.delta)} pts
          </b>
        </div>
      )}
    </details>
  );
}
function Tree({ choice }) {
  const skip = choice.packet === "WAIT";
  return (
    <div className="tree">
      <strong>
        <GitBranch size={17} />
        {choice.packet}
      </strong>
      <div>
        {(skip ? ["received"] : ["received", "lost"]).map((branch) => (
          <div className="branch" key={branch}>
            <span>
              {skip ? "Continue" : branch === "received" ? "Received" : "Lost"}
            </span>
            <b>
              {points(branch === "received" ? choice.success : choice.failure)}{" "}
              pts
            </b>
            <ArrowRight size={14} />
            {choice.followUp[branch]}
          </div>
        ))}
      </div>
    </div>
  );
}
export default function Advice() {
  const { id, s, m, path } = useDive();
  const [a, show] = useState(null),
    [error, fail] = useState("");
  const selected = useSelector((x) => x.selected),
    dispatch = useDispatch();
  useEffect(() => {
    let active = true;
    api(path + "/advice?at=" + s.version)
      .then((data) => {
        if (active) show(data);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [path, s.version]);
  const best = a?.choices[0],
    branch = a?.choices.find((c) => c.packet === selected) || best;
  return (
    <section className="panel advice">
      <div className="rowline">
        <h2>Routing advice</h2>
        <Link to={"/dive/" + id + "/network?v=" + s.version}>
          Source v{s.version} ↗
        </Link>
      </div>
      {!a ? (
        <p>{error || "Computing policy…"}</p>
      ) : (
        <>
          {best ? (
            <>
              <div className="recommend">
                <Split size={19} />
                <strong>
                  {best.packet === "WAIT" ? "Wait" : "Send " + best.packet}
                </strong>{" "}
                · {points(best.expected)} expected points
              </div>
              <div tabIndex="0" className="scroll">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Inspect",
                        "Chance",
                        "Cost",
                        "Expected",
                        "Received → next",
                        "Lost → next",
                      ].map((t) => (
                        <th key={t}>{t}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {a.choices.map((c) => (
                      <tr key={c.packet}>
                        <td>
                          <button
                            aria-label={"Inspect " + c.packet}
                            aria-pressed={branch === c}
                            onClick={() => dispatch(actions.branch(c.packet))}
                          >
                            {c.packet}
                          </button>
                        </td>
                        <td>
                          {c.packet === "WAIT" ? "Certain" : pct(c.probability)}
                        </td>
                        <td>{c.cost}</td>
                        <td>{points(c.expected)}</td>
                        <td>
                          {points(c.success)} → {c.followUp.received}
                        </td>
                        <td>
                          {c.packet === "WAIT"
                            ? "—"
                            : points(c.failure) + " → " + c.followUp.lost}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Tree choice={branch} />
            </>
          ) : a.pendingOutcomes ? (
            <p>
              Await receipt. If received → {a.pendingOutcomes.received}. If lost
              → {a.pendingOutcomes.lost}.
            </p>
          ) : (
            <p>Terminal · {s.score.total} points recovered.</p>
          )}
          {s.window && (
            <>
              <p>
                Optimal {points(a.optimal)} · Greedy {points(a.greedy)} · Trace
                chance {pct(a.traceProbability)}
              </p>
              <Sandbox />
            </>
          )}
          <small className="muted">
            {m.model.version} · {a.explored.toLocaleString()} states ·{" "}
            {a.elapsedMs.toFixed(1)} ms ·{" "}
            {(a.peakMemoryBytes / 1048576).toFixed(1)} MiB peak RSS
          </small>
        </>
      )}
    </section>
  );
}
