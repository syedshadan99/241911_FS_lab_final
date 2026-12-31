import React from "react";
import { Link } from "react-router-dom";
import { useDive } from "./session";
import { Score } from "./Network";
export default function Journal() {
  const { events, s, id, m } = useDive();
  return (
    <div className="desk">
      <section className="panel">
        <div className="rowline">
          <h2>Black box</h2>
          <span className="muted">{events.length} decisions</span>
        </div>
        <p>
          Open a version to see only the evidence available at that decision.
        </p>
        <div className="journal">
          <Link to={"/dive/" + id + "/journal?v=0"}>v0 · Opening state</Link>
          {events.map((e) => {
            const { action, packet, outcome } = e.command;
            const last = e.snapshot.receipts.at(-1);
            const step =
                e.snapshot.step - Number(["resolve", "wait"].includes(action)),
              w = m.windows[step];
            return (
              <article key={e.version}>
                <div className="rowline">
                  <Link to={"/dive/" + id + "/journal?v=" + e.version}>
                    v{e.version} · {action} {packet || ""}{" "}
                    {outcome ? last.packet + " " + outcome : ""}
                  </Link>
                  <span className="muted">
                    {e.actor} · {e.snapshot.energy} energy
                  </span>
                </div>
                <details>
                  <summary>
                    {w
                      ? w.id + " · " + w.sender + " → " + w.receiver
                      : e.snapshot.phase}{" "}
                    · {new Date(e.at).toLocaleTimeString()}
                  </summary>
                  <p>Ice · {e.snapshot.copies.Ice.join(", ") || "Empty"}</p>
                  {action === "resolve" && (
                    <Link to={"/dive/" + id + "/journal?v=" + (e.version - 1)}>
                      View pending send
                    </Link>
                  )}
                  <p>
                    Key · {e.key}
                    <br />
                    Request · {e.requestId}
                    <br />
                    Release · {e.release}
                    <br />
                    {e.at}
                  </p>
                </details>
                {action === "send" && (
                  <Link
                    className="muted"
                    to={"/dive/" + id + "/network?v=" + (e.version - 1)}
                  >
                    Review advice before send ↗
                  </Link>
                )}
              </article>
            );
          })}
        </div>
      </section>
      <aside className="stack">
        <section className="panel">
          <span className="eyebrow">Evidence at v{s.version}</span>
          <h2>{s.science.verdict}</h2>
          <p>
            {s.pending
              ? "Awaiting " + s.pending + " receipt. Pilot commands locked."
              : s.phase}
          </p>
          <Link to={"/dive/" + id + "/signal?v=" + s.version}>
            Inspect signals ↗
          </Link>
          {Object.entries(s.copies).map(([n, list]) => (
            <p key={n}>
              <b>{n}</b> · {list.join(", ") || "Empty"}
            </p>
          ))}
        </section>
        <Score />
      </aside>
    </div>
  );
}
