import React, { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router-dom";
import { api, useDive } from "./session";
import "./signal.css";

const fixed = (n) => n.toFixed(3);
const ids = ["TX", "B", "M"];
const statements = {
  Insufficient: "All three recordings must reach Ice to test a shared path.",
  Unresolved: "No listed path and delay satisfy all six measurements.",
  Reflection: "Only zero-delay paths satisfy all six measurements.",
  Delayed: "Every surviving path requires a positive delay.",
  Ambiguous: "Both immediate and delayed returns fit the measurements.",
};

function PulseTrains({ readings, fit, print }) {
  const { m } = useDive();
  const [local, setLocal] = useState(false);
  const raw = local && !print;
  const field = raw ? "raw" : "times";
  const values = readings.flatMap((r) => r[field]);
  if (!values.length)
    return (
      <section className="panel sig-pulses">
        <h3>Pulse trains</h3>
        <p className="muted">
          No acoustic recordings at Ice. Deliver TX, B or M to compare local and
          corrected times.
        </p>
      </section>
    );
  const lo = Math.floor(Math.min(...values) / 100) * 100;
  const span = Math.max(100, Math.ceil((Math.max(...values) - lo) / 100) * 100);
  return (
    <section className="panel sig-pulses">
      <div className="rowline">
        <h3>Pulse trains</h3>
        <div
          className="sig-switch no-print"
          role="group"
          aria-label="Time axis"
        >
          <button aria-pressed={!raw} onClick={() => setLocal(false)}>
            Corrected
          </button>
          <button aria-pressed={raw} onClick={() => setLocal(true)}>
            Local clocks
          </button>
        </div>
      </div>
      <p className="muted">
        {raw
          ? "Local timestamps are on different clocks."
          : "Mission time after anchor correction."}{" "}
        All times in ms.
      </p>
      <div className="scroll" tabIndex={0} aria-label="Pulse chart">
        <svg
          viewBox="0 0 600 238"
          role="img"
          aria-label="Recordings aligned to a common millisecond scale"
        >
          {Array.from({ length: 6 }, (_, i) => (
            <g key={i} transform={`translate(${84 + i * 97},0)`}>
              <path d="M0 8V204" stroke="#c7dad3" strokeDasharray="3 5" />
              <text y="225" textAnchor="middle">
                {lo + (span * i) / 5}
              </text>
            </g>
          ))}
          {ids.map((id, i) => {
            const recording = readings.find((r) => r.id === id);
            const peaks = fit?.records.find((r) => r.id === id)?.peaks;
            return (
              <g key={id} transform={`translate(0,${52 + i * 68})`}>
                <text x="10" y="4" fontWeight="700">
                  {recording?.node || id}
                </text>
                <path d="M72 0H582" stroke="#9ebdb2" />
                {!recording && (
                  <text x="94" y="-10">
                    No recording
                  </text>
                )}
                {recording?.[field].map((t, j) => {
                  const selected = id === "TX" || peaks?.includes(j + 1);
                  const x = 84 + (485 * (t - lo)) / span;
                  return (
                    <g key={j} transform={`translate(${x},0)`}>
                      <title>{`${id} #${j + 1} · ${fixed(t)} ms`}</title>
                      <path
                        d={
                          selected ? "M-6 0L-2 -28L2 9L6 0" : "M-4 0L0 -14L4 0"
                        }
                        fill="none"
                        stroke={selected ? "#096e64" : "#909f98"}
                        strokeWidth="2.5"
                      />
                      {selected && <circle cy="-28" r="3.5" fill="#cc562e" />}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
      {fit && (
        <p className="muted">
          Tall pulses mark TX and the peaks used by the selected fit.
        </p>
      )}
      {readings.map((r) => (
        <details key={r.id} open={print || undefined}>
          <summary>
            {r.node} · {r.id} · {r.raw.length} timestamps
          </summary>
          <p className="muted">
            Local anchors {m.clocks[r.node].join(" and ")} ms correspond to
            mission times 0 and 20,000 ms.
          </p>
          <table>
            <thead>
              <tr>
                <th>Peak</th>
                <th>Local ms</th>
                <th>Corrected ms</th>
              </tr>
            </thead>
            <tbody>
              {r.raw.map((v, i) => (
                <tr key={i}>
                  <td>#{i + 1}</td>
                  <td>{v}</td>
                  <td>{fixed(r.times[i])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ))}
    </section>
  );
}

function PathGrid({ m, fit, readings }) {
  const coords = [...m.grid, ...Object.values(m.nodes).flat()];
  const lo = Math.min(...coords);
  const scale = 244 / (Math.max(...coords) - lo || 1);
  const x = (v) => 58 + (v - lo) * scale,
    y = (v) => 270 - (v - lo) * scale;
  const ticks = [...new Set(coords)].sort((a, b) => a - b);
  return (
    <svg
      viewBox="0 0 356 310"
      role="img"
      aria-label={`Path through (${fit.x}, ${fit.y}) metres to both receivers`}
    >
      {ticks.map((t) => (
        <g key={t}>
          <path
            d={`M${x(t)} 26V270M58 ${y(t)}H302`}
            stroke="#cfdfda"
            fill="none"
          />
          <text textAnchor="middle" x={x(t)} y="294">
            {t}
          </text>
          <text textAnchor="end" x="43" y={y(t) + 4}>
            {t}
          </text>
        </g>
      ))}
      {readings.map((r) => {
        const [a, b] = m.nodes[r.node];
        return (
          <g key={r.id}>
            <line
              x1={x(a)}
              y1={y(b)}
              x2={x(fit.x)}
              y2={y(fit.y)}
              stroke="#096e64"
              strokeWidth="2.5"
              strokeDasharray={r.id === "TX" ? "" : "6 4"}
            />
            <circle cx={x(a)} cy={y(b)} r="5" fill="#096e64" />
            <text x={x(a) + 9} y={y(b) - 8} fontWeight="700">
              {r.node}
            </text>
          </g>
        );
      })}
      <circle
        cx={x(fit.x)}
        cy={y(fit.y)}
        r="8"
        stroke="#fff"
        strokeWidth="3"
        fill="#cc562e"
      />
    </svg>
  );
}

function EvidenceTrail({ events, id, readings }) {
  const links = events.filter(
    (e) =>
      e.command.action === "resolve" &&
      readings.some((r) => r.id === e.snapshot.receipts.at(-1).packet),
  );
  if (!links.length) return null;
  const link = (v) => `/dive/${id}/journal?v=${v}`;
  return (
    <section className="panel">
      <h3>Recording trail</h3>
      <p className="muted">
        Follow each transmission back to its signed-in operator and receipt.
      </p>
      {links.map((e) => {
        const receipt = e.snapshot.receipts.at(-1);
        return (
          <div key={e.version} className="sig-event">
            <strong>
              {receipt.window} · {receipt.packet}
            </strong>
            <Link to={link(e.version - 1)}>Pilot send v{e.version - 1}</Link>
            <Link to={link(e.version)}>
              Relay {receipt.result} v{e.version}
            </Link>
          </div>
        );
      })}
    </section>
  );
}

function Residuals({ fit, number }) {
  return (
    <section className="panel">
      <h3>
        Fit {number} · ({fit.x}, {fit.y}) m · {fit.delay} ms
      </h3>
      <p>
        Root mean square error {fixed(fit.rms)} ms. Residual = observation −
        prediction.
      </p>
      <div className="scroll" tabIndex={0} aria-label="Peak assignments">
        <table>
          <thead>
            <tr>
              <th>TX pulse</th>
              <th>Packet / peak</th>
              <th>Predicted ms</th>
              <th>Observed ms</th>
              <th>Residual ms</th>
            </tr>
          </thead>
          <tbody>
            {fit.records.flatMap((r) =>
              r.matches.map((v, i) => (
                <tr key={r.id + i}>
                  <td>#{i + 1}</td>
                  <td>
                    <b>
                      {r.id} #{r.peaks[i]}
                    </b>
                  </td>
                  <td>{fixed(v.target)}</td>
                  <td>{fixed(v.observed)}</td>
                  <td>
                    {v.residual > 0 ? "+" : ""}
                    {fixed(v.residual)}
                  </td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Interpretation({ analysis: a }) {
  const { closestRejected: c, proposal: p } = a;
  const tx = a.readings.find((r) => r.id === "TX"),
    bell = a.readings.find((r) => r.id === "B");
  const peak = a.fits[0]?.records.find((r) => r.id === "B")?.peaks[0];
  return (
    <section className="panel">
      <h3>What the evidence supports</h3>
      {peak && (
        <p>
          In fit 1, Kite’s first local timestamp of {tx.raw[0]} ms becomes{" "}
          {fixed(tx.times[0])} ms. Bell peak #{peak} shifts from{" "}
          {bell.raw[peak - 1]} to {fixed(bell.times[peak - 1])} ms. On the same
          clock the peak follows the emission by{" "}
          {fixed(bell.times[peak - 1] - tx.times[0])} ms.
        </p>
      )}
      <p>
        A positive delay cannot establish intelligence. A shared instrument
        latency could mimic a pause. Measure a known direct pulse with an
        independently timed receiver to test for that offset.
      </p>
      {c && (
        <p>
          <strong>Closest rejected path.</strong> At ({c.x}, {c.y}) m with{" "}
          {c.delay} ms delay, even the smallest possible worst error exceeds
          tolerance. Packet {c.exclusion.id} peak #{c.exclusion.peak} misses by{" "}
          {fixed(c.exclusion.residual)} ms.
        </p>
      )}
      {p && (
        <div className="sig-note">
          <b>
            Prediction only · extra receiver at ({p.x}, {p.y}) m
          </b>
          {p.arrivals.map((row, i) => (
            <div key={i}>
              Fit {i + 1} · {row.map(fixed).join(" / ")} ms
            </div>
          ))}
          <p>
            The first two paths predict arrivals {fixed(p.separation)} ms apart.
            Check access, clock calibration and disturbance of the return path
            before placing a sensor here.
          </p>
        </div>
      )}
    </section>
  );
}

function Report({ a, print, preview }) {
  const { s, m, id, events } = useDive();
  const [index, select] = useState(0);
  const fit = a.fits[index];
  return (
    <>
      <section className="panel sig-verdict" aria-live="polite">
        <div>
          <span className="eyebrow">
            {preview
              ? "Preview"
              : s.phase === "Published"
                ? "Published statement"
                : "Current evidence"}{" "}
            · v{s.version}
          </span>
          <h3>{a.verdict}</h3>
          <p>{statements[a.verdict]}</p>
        </div>
        <div className="sig-count">
          <b>{a.readings.length} / 3</b> recordings · <b>{a.fits.length}</b>{" "}
          {a.fits.length === 1 ? "fit" : "fits"}
        </div>
      </section>
      <div className="sig-grid">
        <PulseTrains readings={a.readings} fit={fit} print={print} />
        <section className="panel">
          {fit ? (
            <>
              <h3>Return paths</h3>
              <p className="muted">
                Kite to the point, then to Bell and Moth. Both axes in metres.
              </p>
              <PathGrid m={m} fit={fit} readings={a.readings} />
              <div
                className="sig-options"
                role="group"
                aria-label="Select surviving fit"
              >
                {a.fits.map((f, i) => (
                  <button
                    key={i}
                    onClick={() => select(i)}
                    aria-pressed={index === i}
                  >
                    Fit {i + 1} · ({f.x}, {f.y}) m · {f.delay} ms · RMS{" "}
                    {fixed(f.rms)} ms
                  </button>
                ))}
              </div>
              <p className="muted">
                Grid bounds in m · x {a.bounds.x.join("–")} · y{" "}
                {a.bounds.y.join("–")}. Off-grid positions remain untested.
              </p>
            </>
          ) : (
            <>
              <h3>Recording status</h3>
              {a.readings.map((r) => (
                <p key={r.id}>
                  <b>{r.id}</b> · Delivered from {r.node}
                </p>
              ))}
              {s.absent.map((r) => (
                <p key={r.id}>
                  <b>{r.id} missing</b> · Held at{" "}
                  {r.holders.join(", ") || "no known node"}.{" "}
                  {r.reachable
                    ? `Delivery remains possible at a minimum remaining cost of ${r.minimumEnergy} if receipts succeed.`
                    : "No affordable path to Ice remains."}
                </p>
              ))}
              {preview && (
                <p>
                  <b>{preview}</b> excluded from this preview.
                </p>
              )}
            </>
          )}
          <p className="muted">
            Speed {m.speed} m/s · tolerance ±{m.tolerance} ms per peak
          </p>
        </section>
      </div>
      {a.fits.map(
        (f, i) =>
          (print || i === index) && (
            <Residuals key={i} fit={f} number={i + 1} />
          ),
      )}
      {fit && <Interpretation analysis={a} />}
      <EvidenceTrail id={id} events={events} readings={a.readings} />
    </>
  );
}

function Room() {
  const { s, path } = useDive();
  const [omit, setOmit] = useState("");
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [print, setPrint] = useState(false);
  useEffect(() => {
    const before = () => flushSync(() => setPrint(true)),
      after = () => setPrint(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
  useEffect(() => {
    if (!omit) return;
    let active = true;
    api(
      path + "/analysis?at=" + s.version + "&omit=" + encodeURIComponent(omit),
    )
      .then((data) => {
        if (active) setPreview(data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [omit, path, s.version]);
  const draft = print ? "" : omit;
  const analysis = draft ? preview : s.science;
  return (
    <div className="stack sig-room">
      <div className="rowline">
        <h2>Signal room</h2>
        <label className="no-print">
          Evidence{" "}
          <select
            aria-label="Evidence"
            value={omit}
            onChange={(e) => {
              setOmit(e.target.value);
              setPreview(null);
              setError("");
            }}
          >
            <option value="">All delivered recordings</option>
            {s.science.readings.map((r) => (
              <option key={r.id} value={r.id}>
                Omit {r.id}
              </option>
            ))}
          </select>
        </label>
      </div>
      {draft && (
        <div className="sig-note" role="status">
          Preview only · {draft} omitted. Recorded verdict at v{s.version}{" "}
          remains {s.science.verdict}. Printing uses the recorded evidence.
        </div>
      )}
      {analysis ? (
        <Report key={draft} a={analysis} preview={draft} print={print} />
      ) : error ? (
        <p role="alert">{error}</p>
      ) : (
        <p role="status">Recomputing preview…</p>
      )}
    </div>
  );
}

export default function Signal() {
  const { id, s } = useDive();
  return <Room key={id + ":" + s.version} />;
}
