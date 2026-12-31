import React, {
  useState,
  useEffect,
  useMemo,
  createContext,
  useContext,
} from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Routes, Route, NavLink } from "react-router-dom";
import { Provider, useSelector, useDispatch } from "react-redux";
import { configureStore, createSlice } from "@reduxjs/toolkit";
import "bootstrap/dist/css/bootstrap.min.css";
import "./style.css";
const api = async (path, body) => {
  const r = await fetch("/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + sessionStorage.token,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.message || r.statusText);
  return data;
};
const selection = createSlice({
  name: "selection",
  initialState: [],
  reducers: {
    toggle: (list, { payload: s }) =>
      list.includes(s) ? list.filter((i) => i !== s) : [...list, s],
    set: (_, a) => a.payload,
  },
});
const store = configureStore({ reducer: selection.reducer });
const Dive = createContext(null);
const pct = (n) => (100 * n).toFixed(1) + "%";
function useDive(id) {
  const [dive, set] = useState(null),
    [error, fail] = useState("");
  const refresh = () =>
    api("api/dive/" + id)
      .then((s) => {
        set(s);
        fail("");
      })
      .catch((e) => fail(e.message));
  useEffect(() => {
    set(null);
    refresh();
    const t = setInterval(refresh, 5000);
    return () => clearInterval(t);
  }, [id]);
  return { dive, error, refresh, set };
}
function Login({ enter }) {
  const [name, user] = useState("pilot"),
    [password, pass] = useState(""),
    [error, msg] = useState("");
  async function login(e) {
    e.preventDefault();
    try {
      const info = await api("login", { name, password });
      sessionStorage.token = info.token;
      sessionStorage.role = info.role;
      enter(info.role);
    } catch (x) {
      msg(x.message);
    }
  }
  return (
    <main className="container auth">
      <small>PELAGIC RESEARCH / 03</small>
      <h1>Nereid</h1>
      <p>Bring the last recording home.</p>
      <form onSubmit={login}>
        <label>
          Console
          <select value={name} onChange={(e) => user(e.target.value)}>
            {["pilot", "relay", "scientist"].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Password
          <input
            required
            type="password"
            value={password}
            onChange={(e) => pass(e.target.value)}
          />
        </label>
        <button>Sign in</button>
        <p role="alert">{error}</p>
      </form>
    </main>
  );
}
function Network({ state: s }) {
  const coords = {
    Kite: [70, 168],
    Bell: [270, 100],
    Moth: [465, 185],
    Ice: [270, 31],
  };
  const w = s.window;
  return (
    <svg viewBox="0 0 540 255" role="img" aria-label="Acoustic relay links">
      <path
        fill="#1b4752"
        d="M0 0 H540 V28 L462 24 400 44 290 34 212 46 132 29 55 55 0 38Z"
      />
      <path
        fill="#10354b"
        d="M0 255 V224 L92 211 200 238 365 230 480 219 540 228 V255Z"
      />
      {Object.keys(coords).map((a, i) =>
        Object.keys(coords)
          .slice(i + 1)
          .map((b) => (
            <line
              key={a + b}
              x1={coords[a][0]}
              y1={coords[a][1]}
              x2={coords[b][0]}
              y2={coords[b][1]}
              stroke="#325567"
              strokeDasharray="4 5"
            />
          )),
      )}
      {w && (
        <line
          x1={coords[w.sender][0]}
          y1={coords[w.sender][1]}
          x2={coords[w.receiver][0]}
          y2={coords[w.receiver][1]}
          stroke="#ffc679"
          strokeWidth="4"
        />
      )}
      {Object.entries(coords).map(([id, [x, y]]) => (
        <g key={id} transform={"translate(" + x + " " + y + ")"}>
          <circle
            r="9"
            fill={w?.sender === id ? "#ffc679" : "#72efdd"}
            stroke="#071926"
            strokeWidth="4"
          />
          <text y="-13">{id}</text>
          <text y="23">{s.copies[id].join(" · ") || "—"}</text>
        </g>
      ))}
    </svg>
  );
}
function Flight() {
  const { s, m, run, send, role, path } = useContext(Dive);
  const [advice, show] = useState(null);
  const w = s.window;
  useEffect(() => {
    show(null);
    if (s.phase === "Open") run(async () => show(await api(path + "/advice")));
  }, [s.version]);
  return (
    <div className="row g-4">
      <section className="col-lg-7">
        <small>CONTACT NETWORK / SCHEMATIC</small>
        <h2>{m.name}</h2>
        <Network state={s} />
        <h3>Contact windows</h3>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Link</th>
                <th>Energy</th>
                <th>Chance</th>
                <th>Log</th>
              </tr>
            </thead>
            <tbody>
              {m.windows.map((link, i) => (
                <tr key={link.id} className={i === s.step ? "now" : ""}>
                  <td>{link.id}</td>
                  <td>
                    {link.sender} → {link.receiver}
                  </td>
                  <td>{link.cost}</td>
                  <td>{pct(link.p)}</td>
                  <td>
                    {s.receipts[i]?.packet} {s.receipts[i]?.result}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <aside className="col-lg-5">
        <div className="panel">
          <small>{s.phase.toUpperCase()}</small>
          <h2>{w ? w.sender + " → " + w.receiver : "Contact ended"}</h2>
          {role === "pilot" && s.phase === "Ready" && (
            <button onClick={() => send({ action: "launch" })}>
              Launch dive
            </button>
          )}
          {s.phase === "Open" && role === "pilot" && (
            <div>
              {s.available.map((packet) => (
                <button
                  key={packet}
                  onClick={() => send({ action: "send", packet })}
                >
                  Send {packet}
                </button>
              ))}
              <button onClick={() => send({ action: "wait" })}>Wait</button>
            </div>
          )}
          {s.pending && <p>Awaiting receipt for {s.pending}</p>}
          {role === "relay" &&
            s.pending &&
            ["received", "lost"].map((outcome) => (
              <button
                key={outcome}
                onClick={() => send({ action: "resolve", outcome })}
              >
                Report {outcome}
              </button>
            ))}
          {role === "scientist" && s.phase === "Review" && (
            <button onClick={() => send({ action: "publish" })}>
              Publish finding
            </button>
          )}
          {advice && (
            <>
              <h3>Next decision</h3>
              {advice.choices.map((a) => (
                <details key={a.packet}>
                  <summary>
                    {a.packet} · {a.expected.toFixed(2)} expected points
                  </summary>
                  <p>
                    Received {a.success.toFixed(2)} / Lost{" "}
                    {a.failure.toFixed(2)}
                  </p>
                </details>
              ))}
              <small>{advice.explored} states</small>
            </>
          )}
        </div>
        <h3>Payload manifest</h3>
        {m.packets.map((p) => (
          <p key={p.id}>
            <b>{p.id}</b> / {p.source} · {p.value} pts{" "}
            {s.copies.Ice.includes(p.id) ? "· Delivered" : ""}
          </p>
        ))}
        {m.sets.map((p) => (
          <p key={p.id}>
            {p.id} · {p.requires.join(" + ")} / {p.bonus} pts
          </p>
        ))}
      </aside>
    </div>
  );
}
function Scope({ analysis: a }) {
  const [raw, toggle] = useState(false);
  const spans = useMemo(
    () => a.readings.flatMap((r) => (raw ? r.raw : r.times)),
    [a, raw],
  );
  const lo = Math.min(...spans),
    hi = Math.max(...spans);
  return (
    <div>
      <label>
        <input
          type="checkbox"
          checked={raw}
          onChange={(e) => toggle(e.target.checked)}
        />{" "}
        Local clocks
      </label>
      {a.readings.length === 0 ? (
        <p>No acoustic recordings at Ice.</p>
      ) : (
        <svg
          viewBox="0 0 640 235"
          role="img"
          aria-label="Pulse timings in milliseconds"
        >
          {a.readings.map((r, i) => (
            <g key={r.id} transform={"translate(0 " + (45 + i * 65) + ")"}>
              <text x="36">{r.node}</text>
              <path d="M80 0H612" stroke="#456174" />
              {(raw ? r.raw : r.times).map((t, j) => (
                <g
                  key={j}
                  transform={
                    "translate(" +
                    (90 + (500 * (t - lo)) / (hi - lo || 1)) +
                    " 0)"
                  }
                >
                  <path d="M-4 0L0 -27L4 0" stroke="#6ee5cb" fill="none" />
                  <title>{t} ms</title>
                </g>
              ))}
            </g>
          ))}
          <text x="94" y="220">
            {Math.round(lo)} ms
          </text>
          <text x="580" y="220">
            {Math.round(hi)} ms
          </text>
        </svg>
      )}
      {a.readings.map((r) => (
        <p key={r.id}>
          {r.id} / {(raw ? r.raw : r.times).join(" · ")} ms
        </p>
      ))}
    </div>
  );
}
function Report() {
  const { s, run, path, m } = useContext(Dive);
  const [a, show] = useState(s.science);
  const omit = useSelector((v) => v[0] || ""),
    dispatch = useDispatch();
  useEffect(() => {
    run(async () =>
      show(await api(path + "/analysis?at=" + s.version + "&omit=" + omit)),
    );
  }, [s.version, omit]);
  return (
    <>
      <h2>Signal room</h2>
      <label>
        Evidence{" "}
        <select
          value={omit}
          onChange={(e) => dispatch(selection.actions.set([e.target.value]))}
        >
          <option value="">All delivered recordings</option>
          {s.copies.Ice.map((p) => (
            <option key={p} value={p}>
              Omit {p}
            </option>
          ))}
        </select>
      </label>
      <div className="row g-4">
        <section className="col-lg-7">
          <Scope analysis={a} />
          <h3>Clock anchors</h3>
          {Object.entries(m.clocks).map(([n, p]) => (
            <p key={n}>
              {n} / {p.join(" → ")}
            </p>
          ))}
        </section>
        <section className="col-lg-5">
          <div className="panel">
            <small>
              {omit ? "PREVIEW" : "EVIDENCE"} / {a.fits.length} FITS
            </small>
            <h2>{a.verdict}</h2>
            {a.fits.map((f, i) => (
              <details key={i}>
                <summary>
                  ({f.x}, {f.y}) m · {f.delay} ms · RMS {f.rms.toFixed(2)}
                </summary>
                {f.records.map((r) => (
                  <p key={r.id}>
                    {r.id} residuals /{" "}
                    {r.matches.map((o) => o.residual.toFixed(2)).join(", ")}
                  </p>
                ))}
              </details>
            ))}
          </div>
          <button onClick={() => window.print()}>Print report</button>
        </section>
      </div>
    </>
  );
}
function Replay() {
  const { path, s, run, id } = useContext(Dive);
  const [events, set] = useState([]),
    [past, select] = useState(null);
  useEffect(() => {
    run(async () => set(await api(path + "/events")));
  }, [s.version]);
  const v = past || s;
  return (
    <>
      <h2>Black box · v{v.version}</h2>
      <button onClick={() => select(null)}>Live</button>
      <a
        download={id + ".json"}
        href={
          "data:application/json;charset=utf-8," +
          encodeURIComponent(JSON.stringify(events, null, 2))
        }
      >
        Export journal
      </a>
      <div className="row">
        <div className="col-md-7">
          <Network state={v} />
          <p>
            Energy {v.energy} · score {v.score.total} · {v.science.verdict}
          </p>
          <Scope analysis={v.science} />
        </div>
        <div className="col-md-5">
          {events.map((e) => (
            <div key={e.seq}>
              <button
                onClick={() =>
                  run(async () => select(await api(path + "?at=" + e.version)))
                }
              >
                v{e.version}
              </button>
              {e.actor} / {e.command.action} {e.command.packet}{" "}
              {e.command.outcome}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
function Mission({ role, logout }) {
  const [id, open] = useState(localStorage.dive || "abyss"),
    [m, setMission] = useState(null),
    [msg, note] = useState("");
  const { dive: s, set, error, refresh } = useDive(id);
  const path = "api/dive/" + id;
  const run = async (f) => {
    try {
      note("");
      await f();
    } catch (x) {
      note(x.message);
    }
  };
  useEffect(() => {
    run(async () => setMission(await api("api/mission")));
  }, []);
  const send = (cmd) =>
    run(async () =>
      set(
        await api(path, {
          ...cmd,
          key: crypto.randomUUID(),
          version: s.version,
        }),
      ),
    );
  return (
    <main className="container py-4">
      <header>
        <b>NEREID / {role}</b>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            localStorage.dive = e.target.namefield.value;
            open(localStorage.dive);
            store.dispatch(selection.actions.set([]));
          }}
        >
          <input
            required
            aria-label="Dive name"
            name="namefield"
            defaultValue={id}
            pattern="[a-z0-9\\-]{1,40}"
          />
          <button>Open</button>
        </form>
        <button onClick={logout}>Sign out</button>
      </header>
      <nav>
        <NavLink to="/">Contacts</NavLink>
        <NavLink to="/signal">Signal room</NavLink>
        <NavLink to="/journal">Black box</NavLink>
      </nav>
      {(error || msg) && (
        <p role="alert">
          {error || msg} <button onClick={refresh}>Refresh</button>
        </p>
      )}
      {s && m ? (
        <Dive.Provider value={{ s, m, id, path, run, send, role }}>
          <p>
            {id} / {s.phase} / v{s.version} · {s.energy} energy ·{" "}
            {s.score.total} pts
          </p>
          <Routes key={id}>
            <Route path="/" element={<Flight />} />
            <Route path="/signal" element={<Report />} />
            <Route path="/journal" element={<Replay />} />
          </Routes>
        </Dive.Provider>
      ) : (
        <p>Connecting…</p>
      )}
    </main>
  );
}
function App() {
  const [role, enter] = useState(sessionStorage.role);
  return role ? (
    <Mission
      role={role}
      logout={() => {
        sessionStorage.clear();
        store.dispatch(selection.actions.set([]));
        enter("");
      }}
    />
  ) : (
    <Login enter={enter} />
  );
}
createRoot(document.getElementById("root")).render(
  <Provider store={store}>
    <HashRouter>
      <App />
    </HashRouter>
  </Provider>,
);
