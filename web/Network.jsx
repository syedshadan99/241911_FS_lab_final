import React from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Send,
  Pause,
  Radio,
  ArrowUpRight,
  Ship,
  SatelliteDish,
  Zap,
} from "lucide-react";
import { actions, pct, useDive } from "./session";
import Advice from "./Advice";
function RelayMap() {
  const { m, s } = useDive(),
    w = s.window;
  const ids = Object.keys(m.nodes);
  const axis = (i) => ids.map((n) => m.nodes[n][i]);
  const scale = (id, i) => {
    const low = Math.min(...axis(i)),
      high = Math.max(...axis(i));
    return high === low ? 0.5 : (m.nodes[id][i] - low) / (high - low);
  };
  const coords = Object.fromEntries(
    ids.map((id) => [id, [19 + 62 * scale(id, 0), 77 - 54 * scale(id, 1)]]),
  );
  const pairs = ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b]));
  const remaining = m.windows.slice(s.step);
  return (
    <section className="panel mapcard">
      <div className="maphead rowline">
        <h2>Relay network</h2>
        <span className="muted">
          <i className="dot" /> {w ? "Active link" : "Contacts closed"}
        </span>
      </div>
      <div
        className="ocean"
        role="img"
        aria-label={
          w
            ? w.sender + " to " + w.receiver + ", see packet locations below"
            : "Contacts closed"
        }
      >
        <svg
          className="contours"
          viewBox="0 0 700 310"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {Array.from({ length: 24 }, (_, i) => (
            <g
              key={i}
              fill="none"
              stroke="#8fcbc1"
              strokeWidth={i % 4 ? 0.8 : 1.4}
              opacity=".46"
            >
              <path
                d="M-90 240Q10 230 64 142T177 34T284 -70"
                transform={"translate(" + -i * 6 + " " + -i * 8 + ")"}
              />
              <path
                d="M190 380 Q318 262 424 290 T601 166 T790 81"
                transform={"translate(" + i * 11 + " " + i * 5 + ")"}
              />
            </g>
          ))}
        </svg>
        <svg className="links" width="100%" height="100%" aria-hidden="true">
          <defs>
            <marker
              id="head"
              viewBox="0 0 10 10"
              refX="5"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto"
            >
              <path d="M0 0L10 5L0 10L2 5Z" fill="#c64c27" />
            </marker>
          </defs>
          {[
            ...pairs.filter(([a, b]) =>
              remaining.some(
                (t) => [a, b].includes(t.sender) && [a, b].includes(t.receiver),
              ),
            ),
            ...(w ? [[w.sender, w.receiver]] : []),
          ].map(([a, b], i, all) => {
            const active = w && i === all.length - 1;
            const [x, y] = coords[a],
              [u, v] = coords[b];
            return (
              <g key={i}>
                {[0, 1].map((half) => (
                  <line
                    key={half}
                    x1={(half ? (x + u) / 2 : x) + "%"}
                    y1={(half ? (y + v) / 2 : y) + "%"}
                    x2={(half ? u : (x + u) / 2) + "%"}
                    y2={(half ? v : (y + v) / 2) + "%"}
                    stroke={active ? "#c64c27" : "#71a99e"}
                    strokeWidth={active ? 3 : 1.6}
                    strokeDasharray={active ? undefined : "5 5"}
                    markerEnd={!half && active ? "url(#head)" : undefined}
                  />
                ))}
              </g>
            );
          })}
        </svg>
        {ids.map((n) => {
          const [x, y] = coords[n],
            Icon = n === "Ice" ? SatelliteDish : Ship;
          return (
            <div
              key={n}
              className={
                "node " +
                (w?.sender === n
                  ? "sender"
                  : w?.receiver === n
                    ? "receiver"
                    : "")
              }
              style={{ left: x + "%", top: y + "%" }}
            >
              <div>
                <Icon size={18} />
                {n}
              </div>
              <span>{s.copies[n].join(" · ") || "Empty"}</span>
            </div>
          );
        })}
        <div className="maplabel">
          {w ? w.id + " / " + w.sender + " → " + w.receiver : "Final holdings"}
        </div>
      </div>
      <details className="locations">
        <summary>Packet locations · text view</summary>
        <p>
          {w
            ? w.id + " from " + w.sender + " to " + w.receiver
            : "No open contact"}
        </p>
        {ids.map((n) => (
          <div key={n}>
            <b>{n}</b> · {s.copies[n].join(", ") || "Empty"}
          </div>
        ))}
      </details>
    </section>
  );
}
function Commands() {
  const { s, m, busy, pending, v, send, role, id, error } = useDive(),
    w = s.window,
    dispatch = useDispatch();
  const draft = useSelector((state) => state.draft);
  const blocked = busy || !!pending || !!error;
  const waiting = s.phase === "InTransit";
  const pilot = role === "pilot";
  return (
    <section className="panel commands">
      <div className="rowline">
        <span className="eyebrow">
          {w ? "Contact " + w.id : "Mission statement"}
        </span>
        <span className="state">{waiting ? "Pending receipt" : s.phase}</span>
      </div>
      <h2>
        {w ? (
          <>
            {w.sender} <ArrowRight size={24} />
            {w.receiver}
          </>
        ) : (
          s.science.verdict
        )}
      </h2>
      {w && (
        <div className="rowline linkstats">
          <span>
            <Zap size={16} />
            {w.cost} energy
          </span>
          <span>
            <Radio size={16} />
            {pct(w.p)} forecast
          </span>
        </div>
      )}
      {waiting && (
        <p>
          <strong>{s.pending}</strong> in transit. Energy spent. Waiting for the
          relay operator.
        </p>
      )}
      {v !== null ? (
        <p>Commands are disabled in history.</p>
      ) : s.phase === "Ready" ? (
        pilot ? (
          <>
            <p>
              Launch to open the first of {m.windows.length} contacts. Only one
              packet can travel per contact.
            </p>
            <button
              className="primary wide"
              disabled={blocked}
              onClick={() => send({ action: "launch" })}
            >
              Launch dive <ArrowRight size={18} />
            </button>
          </>
        ) : (
          <p>Waiting for the pilot to launch.</p>
        )
      ) : s.phase === "Open" ? (
        pilot ? (
          <>
            <div className="rowline">
              <strong>Packet draft</strong>
              <span className="muted">{s.available.length} available</span>
            </div>
            <div className="buttons choices">
              {s.available.map((p) => (
                <button
                  aria-pressed={draft === p}
                  key={p}
                  onClick={() => dispatch(actions.draft(p))}
                >
                  {p}{" "}
                  <small>{m.packets.find((x) => x.id === p).value} pts</small>
                </button>
              ))}
            </div>
            {!s.available.length && (
              <p>No affordable new packet. Wait to advance.</p>
            )}
            <div className="buttons">
              <button
                className="primary"
                disabled={!draft || blocked}
                onClick={() => send({ action: "send", packet: draft })}
              >
                <Send size={16} />
                Send {draft || "packet"}
              </button>
              <button
                disabled={blocked}
                onClick={() => send({ action: "wait" })}
              >
                <Pause size={16} />
                Wait
              </button>
            </div>
          </>
        ) : (
          <p>Waiting for the pilot to send or wait.</p>
        )
      ) : waiting ? (
        role === "relay" ? (
          <div className="buttons">
            <button
              className="primary"
              disabled={blocked}
              onClick={() => send({ action: "resolve", outcome: "received" })}
            >
              <Check size={16} />
              Report received
            </button>
            <button
              disabled={blocked}
              onClick={() => send({ action: "resolve", outcome: "lost" })}
            >
              Report lost
            </button>
          </div>
        ) : null
      ) : s.phase === "Review" && role === "scientist" ? (
        <button
          className="primary wide"
          disabled={blocked}
          onClick={() => send({ action: "publish" })}
        >
          Publish finding
        </button>
      ) : (
        <p>
          {s.phase === "Review"
            ? "Waiting for the scientist to publish."
            : "Published record · read only"}
        </p>
      )}
      {!w && (
        <Link
          className="go"
          to={"/dive/" + id + "/signal" + (v === null ? "" : "?v=" + v)}
        >
          Inspect evidence <ArrowUpRight size={16} />
        </Link>
      )}
      {w && (
        <div className="readings">
          <span>
            Noise <b>{w.noise}</b>
          </span>
          <span>
            Turbulence <b>{w.turbulence}</b>
          </span>
          <span>
            Range <b>{w.range * 100} m</b>
          </span>
        </div>
      )}
    </section>
  );
}
export function Score() {
  const { s, m } = useDive();
  return (
    <section className="panel recovery">
      <div className="rowline">
        <h2>Surface score</h2>
        <strong>{s.score.total} pts</strong>
      </div>
      <p className="muted">
        At Ice · {s.copies.Ice.join(", ") || "No packets yet"}
      </p>
      <div className="rowline">
        <strong>Base value</strong>
        <b>{s.score.base}</b>
      </div>
      {s.score.bonuses.map((b, i) => (
        <div key={b.id} className="bonus rowline">
          <div>
            <strong>{b.id}</strong>
            <small>
              {b.missing.length
                ? "Missing " + b.missing.join(", ")
                : "Complete"}
            </small>
          </div>
          <span>
            +{b.points} / {m.sets[i].bonus}
          </span>
        </div>
      ))}
      <details>
        <summary>Packet catalogue</summary>
        {m.packets.map((p) => (
          <div className="rowline" key={p.id}>
            <span>
              {p.id} · {p.source}
            </span>
            <span>{p.value} pts</span>
          </div>
        ))}
      </details>
    </section>
  );
}
function Timeline() {
  const { s, m } = useDive();
  return (
    <section className="panel">
      <div className="rowline">
        <h2>Contact windows</h2>
        <span className="muted">{m.windows.length - s.step} remaining</span>
      </div>
      <div tabIndex="0" className="scroll">
        <table className="windows">
          <thead>
            <tr>
              {[
                "ID",
                "Direction",
                "Cost",
                "Noise",
                "Turb.",
                "Range",
                "Forecast",
                "Packet / outcome",
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {m.windows.map((w, i) => (
              <tr key={w.id} className={s.step === i ? "now" : ""}>
                <td>{w.id}</td>
                <td>
                  {w.sender} → {w.receiver}
                </td>
                <td>{w.cost}</td>
                <td>{w.noise}</td>
                <td>{w.turbulence}</td>
                <td>{w.range * 100} m</td>
                <td>{pct(w.p)}</td>
                <td>
                  {s.receipts[i]
                    ? s.receipts[i].packet + " " + s.receipts[i].result
                    : s.step === i
                      ? s.pending
                        ? s.pending + " pending"
                        : s.phase === "Ready"
                          ? "First"
                          : "Open"
                      : "Upcoming"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small className="muted">
        Link forecast · {m.model.version} · Noise and turbulence on a 0–100
        scale
      </small>
    </section>
  );
}
export default function NetworkPage() {
  return (
    <div className="stack">
      <div className="desk">
        <RelayMap />
        <Commands />
        <Advice />
        <Score />
      </div>
      <Timeline />
    </div>
  );
}
