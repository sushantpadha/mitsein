// The Room screen. Compact (phones, narrow windows): header, status strip,
// Room, panel, tab bar. Wide (>= 600px): Room in the centre, sidebar with
// the strip and panels. CSS does the switch; this file wires the parts.
import type { User } from "firebase/auth";
import { h } from "./dom";
import { client } from "./firebase";
import { mePanel, placeholderPanel, type Panel } from "./panels";
import type { RoomState } from "./room-client";
import { createScene, fitScale, ROOM_H, ROOM_W } from "./room-scene";
import { createStrip } from "./status-strip";
import { roomView, type RoomView } from "./view-model";

export const shareLink = (joinKey: string) => `${location.origin}${location.pathname}#/j/${joinKey}`;

type Tab = "send" | "timer" | "me";
const TAB_KEY = "mitsein:tab";
const ACTIVE_EVERY = 60_000;

const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};

export function openRoom(root: HTMLElement, roomId: string, me: User, opts: { gone(): void; signOut(): void }) {
  let state: RoomState | null = null;
  let view: RoomView | null = null;
  const ctx = { roomId, shareLink, signOut: opts.signOut };
  const panels: Record<Tab, Panel> = {
    send: placeholderPanel("Send", "Actions arrive soon."),
    timer: placeholderPanel("Timer", "Focus timers arrive soon."),
    me: mePanel(ctx),
  };
  let tab = (store.get(TAB_KEY) as Tab) || "send";
  if (!(tab in panels)) tab = "send";

  // Who my next Action goes to: the partner in a 2-person Room, else my pick.
  const TARGET_KEY = `mitsein:target:${roomId}`;
  let picked = store.get(TARGET_KEY);
  const target = (v: RoomView) => {
    const others = v.members.filter((m) => !m.isMe);
    if (others.length === 1) return others[0].uid;
    return others.some((m) => m.uid === picked) ? picked : null;
  };
  const select = (uid: string) => {
    if (uid === me.uid) return;
    picked = uid;
    store.set(TARGET_KEY, uid);
    refresh();
  };

  const title = h("h1", { class: "room-name" });
  const stripEl = h("div", { class: "strip", role: "list", "aria-label": "Members" });
  const stage = h("div", { class: "stage" });
  const panel = h("div", { class: "panel frame", role: "tabpanel" });
  const tabButtons = (Object.keys(panels) as Tab[]).map((t) =>
    h("button", { class: "tab", role: "tab", "data-tab": t, onclick: () => selectTab(t) }, t[0].toUpperCase() + t.slice(1)),
  );
  const tabbar = h("nav", { class: "tabbar", role: "tablist", "aria-label": "Panels" }, ...tabButtons);
  const scene = createScene({ onSelect: select, onRefill: () => client.refill(roomId) });
  const sceneBox = h("div", { class: "scene-box" }, scene.el);
  const strip = createStrip(stripEl, select);
  stage.append(sceneBox);
  const screen = h(
    "div",
    { class: "room-screen" },
    h("header", { class: "room-header" }, h("a", { class: "btn small", href: "#/", "aria-label": "My Rooms" }, "◂"), title),
    stage,
    h("aside", { class: "side" }, stripEl, panel, tabbar),
  );
  root.append(screen);

  function selectTab(t: Tab) {
    tab = t;
    store.set(TAB_KEY, t);
    for (const b of tabButtons) b.setAttribute("aria-selected", String(b.dataset.tab === t));
    panel.replaceChildren(panels[t].el);
  }
  selectTab(tab);

  const fit = () => {
    const k = fitScale(stage.clientWidth, stage.clientHeight);
    sceneBox.style.setProperty("--scene-w", `${ROOM_W * k}px`);
    sceneBox.style.setProperty("--scene-h", `${ROOM_H * k}px`);
    scene.el.style.transform = `scale(${k})`;
  };
  const ro = new ResizeObserver(fit);
  ro.observe(stage);

  function refresh() {
    if (!state) return;
    const now = client.now();
    view = roomView(state, me.uid, now);
    const sel = target(view);
    title.textContent = view.name;
    document.title = `${view.name} · Mitsein`;
    scene.update(view, sel, now);
    strip.update(view, sel, now);
    for (const p of Object.values(panels)) p.update(view);
  }
  const tick = setInterval(refresh, 1000);

  const stop = client.subscribe(
    roomId,
    (s) => {
      if (!s.room?.members?.[me.uid]) return opts.gone();
      state = s;
      refresh();
    },
    () => opts.gone(),
  );

  // Presence: Online while open; activity keeps it fresh, at most once a minute.
  const presence = client.connect(roomId, matchMedia("(pointer: coarse)").matches ? "phone" : "desktop");
  let lastActive = Date.now();
  const active = () => {
    if (document.hidden || Date.now() - lastActive < ACTIVE_EVERY) return;
    lastActive = Date.now();
    presence.markActive();
  };
  const onVisible = () => {
    if (document.hidden) return;
    lastActive = Date.now();
    presence.markActive();
  };
  const activity = ["pointerdown", "keydown", "pointermove", "wheel"];
  for (const e of activity) addEventListener(e, active, { passive: true });
  document.addEventListener("visibilitychange", onVisible);

  return () => {
    stop();
    clearInterval(tick);
    ro.disconnect();
    presence.disconnect();
    for (const e of activity) removeEventListener(e, active);
    document.removeEventListener("visibilitychange", onVisible);
    document.title = "Mitsein";
  };
}
