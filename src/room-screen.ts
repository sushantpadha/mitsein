// The Room screen. Compact (phones, narrow windows): header, status strip,
// Room, panel, tab bar. Wide (>= 600px): Room in the centre, sidebar with
// the strip and panels. CSS does the switch; this file wires the parts.
import type { User } from "firebase/auth";
import { h } from "./dom";
import { client } from "./firebase";
import { mePanel, placeholderPanel, type Panel } from "./panels";
import { fitScale, renderScene, ROOM_H, ROOM_W } from "./room-scene";
import { roomView, type RoomView } from "./view-model";

export const shareLink = (joinKey: string) => `${location.origin}${location.pathname}#/j/${joinKey}`;

type Tab = "send" | "timer" | "me";
const TAB_KEY = "mitsein:tab";

export function openRoom(root: HTMLElement, roomId: string, me: User, opts: { gone(): void; signOut(): void }) {
  let view: RoomView | null = null;
  const ctx = { roomId, shareLink, signOut: opts.signOut };
  const panels: Record<Tab, Panel> = {
    send: placeholderPanel("Send", "Actions arrive soon."),
    timer: placeholderPanel("Timer", "Focus timers arrive soon."),
    me: mePanel(ctx),
  };
  let tab: Tab = (localStorage.getItem(TAB_KEY) as Tab) || "send";
  if (!(tab in panels)) tab = "send";

  const title = h("h1", { class: "room-name" });
  const strip = h("div", { class: "strip", role: "list", "aria-label": "Members" });
  const stage = h("div", { class: "stage" });
  const panel = h("div", { class: "panel frame", role: "tabpanel" });
  const tabButtons = (Object.keys(panels) as Tab[]).map((t) =>
    h("button", { class: "tab", role: "tab", "data-tab": t, onclick: () => selectTab(t) }, t[0].toUpperCase() + t.slice(1)),
  );
  const tabbar = h("nav", { class: "tabbar", role: "tablist", "aria-label": "Panels" }, ...tabButtons);
  const screen = h(
    "div",
    { class: "room-screen" },
    h("header", { class: "room-header" }, h("a", { class: "btn small", href: "#/", "aria-label": "My Rooms" }, "◂"), title),
    stage,
    h("aside", { class: "side" }, strip, panel, tabbar),
  );
  root.append(screen);

  function selectTab(t: Tab) {
    tab = t;
    localStorage.setItem(TAB_KEY, t);
    for (const b of tabButtons) b.setAttribute("aria-selected", String(b.dataset.tab === t));
    panel.replaceChildren(panels[t].el);
  }
  selectTab(tab);

  const fit = () => {
    const box = stage.firstElementChild as HTMLElement | null;
    if (!box) return;
    const k = fitScale(stage.clientWidth, stage.clientHeight);
    box.style.setProperty("--scene-w", `${ROOM_W * k}px`);
    box.style.setProperty("--scene-h", `${ROOM_H * k}px`);
    (box.firstElementChild as HTMLElement).style.transform = `scale(${k})`;
  };
  const ro = new ResizeObserver(fit);
  ro.observe(stage);

  const render = () => {
    if (!view) return;
    title.textContent = view.name;
    document.title = `${view.name} · Mitsein`;
    stage.replaceChildren(h("div", { class: "scene-box" }, renderScene(view)));
    fit();
    for (const p of Object.values(panels)) p.update(view);
  };

  const stop = client.subscribe(
    roomId,
    (s) => {
      if (!s.room?.members?.[me.uid]) return opts.gone();
      view = roomView(s, me.uid, Date.now());
      render();
    },
    () => opts.gone(),
  );

  return () => {
    stop();
    ro.disconnect();
    document.title = "Mitsein";
  };
}
