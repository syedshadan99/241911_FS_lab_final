import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
} from "react";
import { configureStore, createSlice } from "@reduxjs/toolkit";
const desk = createSlice({
  name: "desk",
  initialState: { draft: "", selected: "" },
  reducers: {
    draft: (s, a) => {
      s.draft = a.payload;
    },
    branch: (s, a) => {
      s.selected = a.payload;
    },
    reset: () => ({ draft: "", selected: "" }),
  },
});
export const actions = desk.actions;
export const store = configureStore({ reducer: desk.reducer });
export const Dive = createContext(null);
export const useDive = () => useContext(Dive);
export const pct = (q) => (q * 100).toFixed(1) + "%";
export async function api(path, body) {
  const res = await fetch(path, {
    method: body ? "POST" : "GET",
    signal: AbortSignal.timeout(10000),
    headers: {
      "Content-Type": "application/json",
      ...(sessionStorage.token
        ? { Authorization: "Bearer " + sessionStorage.token }
        : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (res.status === 401 && path !== "/login")
    window.dispatchEvent(new Event("session-ended"));
  if (!res.ok || !data)
    throw Object.assign(new Error(data?.message || "Service unavailable"), {
      status: res.status,
    });
  return data;
}
export function useStation(id, role, v) {
  const path = "/api/dive/" + id,
    key = "retry:" + role + ":" + id;
  const [data, set] = useState(null),
    [error, fail] = useState(""),
    [message, note] = useState("");
  const [pending, queue] = useState(() =>
      JSON.parse(sessionStorage.getItem(key) || "null"),
    ),
    [busy, lock] = useState(false);
  const version = useRef(-1),
    generation = useRef(0);
  const refresh = useCallback(async () => {
    const ticket = ++generation.current;
    try {
      const s = await api(path + (v === null ? "" : "?at=" + v));
      if (ticket !== generation.current) return;
      if (version.current !== s.version) {
        const [m, events] = await Promise.all([
          api("/api/mission?dive=" + id),
          api(path + "/events?at=" + s.version),
        ]);
        if (ticket !== generation.current) return;
        if (m.manifestId !== s.manifestId)
          throw Error("Campaign changed. Refresh this dive.");
        version.current = s.version;
        store.dispatch(actions.reset());
        set({ s, m, events });
      }
      fail("");
    } catch (e) {
      if (ticket === generation.current)
        fail(
          e.status && e.status < 500
            ? e.message
            : "Disconnected. Retrying the live connection.",
        );
    }
  }, [id, path, v]);
  useEffect(() => {
    refresh();
    const timer = v === null ? setInterval(refresh, 3500) : null;
    return () => {
      generation.current++;
      clearInterval(timer);
    };
  }, [refresh, v]);
  async function send(action, retry = false) {
    if (busy || v !== null || (!retry && pending)) return;
    const cmd = retry
      ? pending
      : { ...action, version: data.s.version, key: crypto.randomUUID() };
    sessionStorage.setItem(key, JSON.stringify(cmd));
    queue(cmd);
    lock(true);
    note("");
    function clear() {
      sessionStorage.removeItem(key);
      queue(null);
    }
    try {
      const result = await api(path, cmd);
      clear();
      note("Accepted · " + cmd.action + " · v" + result.version);
    } catch (e) {
      if (e.status >= 400 && e.status < 500 && e.status !== 401) {
        clear();
        note(e.message + " · Current state requested.");
      } else
        note(
          "Response interrupted. Retry the same command to confirm its result.",
        );
    } finally {
      await refresh();
      lock(false);
    }
  }
  return {
    ...data,
    id,
    path,
    role,
    v,
    pending,
    busy,
    send,
    refresh,
    error,
    message,
    note,
  };
}
