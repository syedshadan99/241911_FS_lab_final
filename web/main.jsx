import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import {
  HashRouter,
  Routes,
  Route,
  NavLink,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
  Link,
} from "react-router-dom";
import {
  Waves,
  Network,
  AudioLines,
  BookOpen,
  LogOut,
  ArrowRight,
  History,
  BatteryMedium,
  Layers,
  Radio,
  Printer,
  Download,
  RefreshCw,
  ChevronDown,
} from "lucide-react";
import "bootstrap/dist/css/bootstrap.min.css";
import "@fontsource-variable/manrope/index.css";
import "@fontsource-variable/ibm-plex-sans/index.css";
import "./style.css";
import { store, Dive, useStation, api, useDive } from "./session";
import Login from "./Login";
import NetworkPage from "./Network";
import Signal from "./Signal";
import Journal from "./Journal";
export function Brand() {
  return (
    <div className="brand">
      <span>
        <Waves size={23} />
      </span>
      Nereid
    </div>
  );
}
const tabs = [
  ["network", "Contacts", Network],
  ["signal", "Signal room", AudioLines],
  ["journal", "Black box", BookOpen],
];
function Header({ logout }) {
  const { id, v, role } = useDive();
  return (
    <header className="top no-print">
      <div className="wrap topinner">
        <Brand />
        <nav aria-label="Mission views">
          {tabs.map(([name, label, Icon]) => (
            <NavLink
              key={name}
              to={"/dive/" + id + "/" + name + (v === null ? "" : "?v=" + v)}
            >
              <Icon size={17} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="identity">
          <span className="avatar">{role[0]}</span>
          <strong>{role}</strong>
          <button
            className="plain"
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </header>
  );
}
function Switcher() {
  const { id } = useDive(),
    [draft, change] = useState(id),
    [open, edit] = useState(false);
  const go = useNavigate();
  return (
    <div className="switch no-print">
      <button
        aria-expanded={open}
        className="plain"
        onClick={() => edit(!open)}
      >
        Dive / {id} <ChevronDown size={15} />
      </button>
      {open && (
        <form
          className="panel stack"
          onSubmit={(e) => {
            e.preventDefault();
            localStorage.dive = draft;
            go("/dive/" + draft + "/network");
            edit(false);
          }}
        >
          <label>
            Dive name
            <input
              value={draft}
              required
              autoFocus
              maxLength={40}
              pattern="[a-z0-9\-]+"
              title="Lowercase letters, numbers or hyphens"
              onChange={(e) => change(e.target.value)}
            />
          </label>
          <span className="muted">A new name opens an independent dive.</span>
          <button className="primary">
            Open dive <ArrowRight size={16} />
          </button>
        </form>
      )}
    </div>
  );
}
function Summary({ page }) {
  const { m, s, v, id } = useDive();
  return (
    <>
      <div className="heading rowline">
        <div>
          <div className="overline">
            <Switcher />
            <span className={"status " + (v !== null ? "historical" : "")}>
              {v !== null ? "Historical" : "Live"} · v{s.version}
            </span>
          </div>
          <h1>{m.name}</h1>
        </div>
        <div className="stats">
          {[
            [Radio, "Contact", s.window ? s.step + 1 : "End", m.windows.length],
            [BatteryMedium, "Energy", s.energy, m.energy],
            [Layers, "Score", s.score.total, "pts"],
          ].map(([Icon, label, value, suffix]) => (
            <div key={label}>
              <span>
                <Icon size={16} />
                {label}
              </span>
              <b>{value}</b>{" "}
              <small>
                {label === "Score" ? "" : "/ "}
                {suffix}
              </small>
            </div>
          ))}
        </div>
      </div>
      {v !== null && (
        <div className="notice history">
          <History size={19} />
          Read-only preview · {id} at version {v}
          <Link to={"/dive/" + id + "/" + page}>
            Return to live <ArrowRight size={16} />
          </Link>
        </div>
      )}
    </>
  );
}
function Export() {
  const { path, id, s, events, note } = useDive();
  async function save() {
    try {
      const data = await api(path + "/export?at=" + s.version);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      );
      link.download = id + "-v" + s.version + ".json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch (e) {
      note(e.message);
    }
  }
  return (
    <div className="rowline exportbar">
      <span>
        {id} · v{s.version} · {s.phase}{" "}
        {events.length ? "· " + events.at(-1).release : ""}
      </span>
      <div className="buttons no-print">
        <button onClick={save}>
          <Download size={16} />
          Export evidence
        </button>
        <button onClick={() => window.print()}>
          <Printer size={16} />
          Print
        </button>
      </div>
    </div>
  );
}
function Station({ id, page, v, role, logout }) {
  const desk = useStation(id, role, v),
    { s, error, message, pending, busy, send, refresh } = desk;
  return (
    <Dive.Provider value={desk}>
      <Header logout={logout} />
      <main className="wrap">
        {error && (
          <div role="alert" className="notice">
            {error}
            <button onClick={refresh}>
              <RefreshCw size={16} />
              Refresh
            </button>
            <Link to={"/dive/" + id + "/network"}>Live view</Link>
          </div>
        )}
        {!s && !error && <p role="status">Connecting to {id}…</p>}
        {s && (
          <>
            <Summary page={page} />
            {(message || pending) && (
              <div role="status" className="notice no-print">
                {busy
                  ? "Submitting " + pending?.action + "…"
                  : message ||
                    "Unconfirmed " +
                      pending?.action +
                      " from v" +
                      pending?.version}
                {pending && !busy && v === null && (
                  <button onClick={() => send(null, true)}>
                    Retry command
                  </button>
                )}
              </div>
            )}
            {page === "signal" ? (
              <Signal key={s.version} />
            ) : page === "journal" ? (
              <Journal />
            ) : (
              <NetworkPage key={s.version} />
            )}
            <Export />
          </>
        )}
      </main>
    </Dive.Provider>
  );
}
function RouteDesk({ role, logout }) {
  const { id, page } = useParams(),
    [params] = useSearchParams(),
    v = params.get("v");
  if (!/^[a-z0-9-]{1,40}$/.test(id) || !tabs.some((t) => t[0] === page))
    return <Navigate replace to="/" />;
  return (
    <Station
      key={id + "/" + (v ?? "live")}
      {...{ id, page, v, role, logout }}
    />
  );
}
function App() {
  const [role, set] = useState(sessionStorage.role),
    [expired, expire] = useState(false);
  function logout() {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("role");
    set("");
  }
  useEffect(() => {
    const end = () => {
      expire(true);
      logout();
    };
    window.addEventListener("session-ended", end);
    return () => window.removeEventListener("session-ended", end);
  }, []);
  if (!role)
    return (
      <Login
        expired={expired}
        enter={(name) => {
          expire(false);
          set(name);
        }}
      />
    );
  return (
    <Routes>
      <Route
        path="/dive/:id/:page"
        element={<RouteDesk role={role} logout={logout} />}
      />
      <Route
        path="*"
        element={
          <Navigate
            replace
            to={"/dive/" + (localStorage.dive || "abyss") + "/network"}
          />
        }
      />
    </Routes>
  );
}
createRoot(document.getElementById("root")).render(
  <Provider store={store}>
    <HashRouter>
      <App />
    </HashRouter>
  </Provider>,
);
