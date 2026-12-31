import React, { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  RadioTower,
  Compass,
  AudioLines,
  Waves,
} from "lucide-react";
import { api } from "./session";
const roles = [
  ["pilot", Compass, "Choose packets and direct transmissions."],
  ["relay", RadioTower, "Report whether each transmission arrived."],
  ["scientist", AudioLines, "Examine the recordings and publish findings."],
];
function Chart() {
  return (
    <div className="chart" aria-hidden="true">
      <svg viewBox="0 0 520 540" preserveAspectRatio="xMidYMid slice">
        <defs>
          <pattern
            id="dots"
            width="16"
            height="16"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="2" cy="2" r="1" fill="#518e85" opacity=".38" />
          </pattern>
        </defs>
        <rect width="520" height="540" fill="url(#dots)" />
        {Array.from({ length: 32 }, (_, i) => (
          <path
            key={i}
            d="M-100 550 Q-20 405 118 418 T340 328 Q380 264 415 267 T575 148"
            transform={"translate(" + -i * 7 + " " + -i * 10 + ")"}
            stroke="#6cab9e"
            strokeWidth={i % 5 ? 1 : 2}
            opacity=".49"
            fill="none"
          />
        ))}
        <g transform="translate(298 318)">
          {[48, 96, 144, 192].map((r) => (
            <circle key={r} r={r} fill="none" stroke="#207c70" opacity=".45" />
          ))}
          <path
            d="M-212 0H212M0 -212V212"
            stroke="#207c70"
            strokeDasharray="3 5"
          />
          <path
            d="M0 0L146 -125 A192 192 0 0 1 190 -29Z"
            fill="#07776a"
            opacity=".13"
          />
          <g transform="rotate(-24)">
            <path
              d="M-45 0Q-18 -21 26 -11Q62 0 26 11Q-18 21 -45 0L-60 11V-11Z"
              fill="#0b504b"
            />
            <path
              d="M-7 -10L-24 -30H-34L-25 -6M-7 10L-24 30H-34L-25 6"
              fill="#0b504b"
            />
            <circle cx="23" r="5" fill="#b5ebd5" />
          </g>
        </g>
        {[
          [126, 264],
          [431, 192],
          [138, 410],
        ].map(([x, y]) => (
          <g key={x} transform={"translate(" + x + " " + y + ")"}>
            <circle r="12" fill="#fff" opacity=".8" />
            <circle r="6" fill="#d4572f" />
          </g>
        ))}
      </svg>
      <div className="chartcopy">
        <span className="eyebrow">Acoustic research program</span>
        <h1>
          Under-ice
          <br />
          mission control
        </h1>
      </div>
      <div className="chartfoot">NEREID &nbsp; / &nbsp; RELAY NETWORK</div>
    </div>
  );
}
export default function Login({ enter, expired }) {
  const location = useLocation(),
    go = useNavigate();
  const matched = /^\/dive\/([a-z0-9-]{1,40})\//.exec(location.pathname);
  const [role, choose] = useState("pilot"),
    [id, edit] = useState(matched?.[1] || localStorage.dive || "abyss"),
    [password, set] = useState(""),
    [error, fail] = useState(expired ? "Session expired. Sign in again." : ""),
    [busy, lock] = useState(false);
  async function submit(e) {
    e.preventDefault();
    lock(true);
    try {
      const result = await api("/login", { name: role, password });
      sessionStorage.role = role;
      sessionStorage.token = result.token;
      localStorage.dive = id;
      if (matched?.[1] !== id) go("/dive/" + id + "/network");
      enter(role);
    } catch (e) {
      fail(e.message);
      lock(false);
    }
  }
  return (
    <main className="sign">
      <div className="loginbox">
        <Chart />
        <form onSubmit={submit}>
          <div className="brand">
            <span>
              <Waves size={23} />
            </span>
            Nereid
          </div>
          <h2>Sign in to your console</h2>
          <fieldset>
            <legend>Operator role</legend>
            <div className="roles">
              {roles.map(([name, Icon]) => (
                <button
                  type="button"
                  key={name}
                  aria-pressed={role === name}
                  onClick={() => choose(name)}
                >
                  <Icon size={21} />
                  {name}
                </button>
              ))}
            </div>
          </fieldset>
          <p className="muted">{roles.find((r) => r[0] === role)[2]}</p>
          <label>
            Dive name
            <input
              required
              pattern="[a-z0-9\-]+"
              maxLength={40}
              title="Lowercase letters, numbers or hyphens"
              value={id}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <label>
            Password
            <input
              autoComplete="current-password"
              required
              type="password"
              value={password}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"} <ArrowRight size={18} />
          </button>
        </form>
      </div>
    </main>
  );
}
