// The bar under a game (#128): on a phone, the time left, four things to send and Chat, since a game there covers the
// panels. What friends send shows just above it for a moment, and on a laptop at the foot of the game.
import { actionArt, icons } from "./assets";
import { onBack, OVER } from "./back";
import { h, svg } from "./dom";
import { actionIcon } from "./room-scene";
import type { ActionKind } from "./room-client";
import { TAP_GUARD_MS } from "./seat-cards";
import type { RoomView } from "./view-model";

export const barKinds = ["heart", "smile", "hug", "kiss"] as const satisfies readonly ActionKind[];
/** How long a line above the bar stays. */
const SAY_MS = 3500;

type Player = Pick<RoomView["members"][number], "uid" | "name" | "isMe" | "presence" | "tables" | "activity"> & { timer: { phase: string; leftMs: number } };

/** Who a press on the bar sends to: everyone else in this game, or with nobody there `picked`, the one the Send tab has. */
export function barTargets(members: Player[], game: string | undefined, picked: string | null): Player[] {
  const others = members.filter((m) => !m.isMe);
  const here = others.filter((m) => m.presence !== "offline" && (m.tables.some((t) => t === game) || (m.timer.phase === "break" && m.activity === game)));
  return here.length ? here : others.filter((m) => m.uid === picked);
}

/** "4:59", or "Break over" in a game that outlasts it. */
export function barTime(timer: { phase: string; leftMs: number } | undefined): string {
  if (timer?.phase !== "break") return "Break over";
  const s = Math.max(0, Math.ceil(timer.leftMs / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export interface BarState {
  time: string;
  /** Names of who a press sends to; with none the buttons can't be pressed. */
  to: string[];
  /** Nobody else is in the Room, so there is nothing to send and no Chat. */
  alone: boolean;
  /** A Desk Hop run is on: only the time shows, so a hop never sends a Kiss. */
  running: boolean;
}

export function gameBar(o: { send(kind: ActionKind): void; /** The Chat panel is wanted in the sheet, or given back. */ chat(open: boolean): void }) {
  let shownAt = 0, open = false, saying: ReturnType<typeof setTimeout> | undefined, offBack = () => {};
  const time = h("span", { class: "game-bar-time" });
  const guarded = (f: () => void) => () => void (performance.now() - shownAt >= TAP_GUARD_MS && f());
  const sends = barKinds.map((kind) => h("button", { class: "btn", type: "button", "data-kind": kind, onclick: guarded(() => o.send(kind)) }, actionIcon(kind)));
  const chat = h("button", { class: "btn game-bar-chat", type: "button", "aria-label": "Chat", "aria-expanded": "false", onclick: guarded(() => setChat(true)) }, svg(icons.chat), h("span", { class: "dot", "aria-hidden": "true" }));
  const buttons = h("div", { class: "game-bar-buttons" }, ...sends, chat);
  const line = h("p", { class: "game-says", "aria-hidden": "true", hidden: true });
  const holder = h("div", { class: "game-chat-body" });
  const sheet = h(
    "div",
    {
      class: "game-chat frame",
      role: "dialog",
      "aria-label": "Chat",
      hidden: true,
      // The game takes keys too: none typed here are for it, and Escape closes only the Chat.
      onkeydown: (e: KeyboardEvent) => (e.stopPropagation(), e.key === "Escape" && setChat(false)),
    },
    h("div", { class: "game-chat-head" }, h("h2", {}, "Chat"), h("button", { class: "btn", type: "button", "aria-label": "Close Chat", onclick: () => setChat(false) }, "✕")),
    holder,
  );
  const el = h("div", { class: "game-foot" }, line, h("div", { class: "game-bar", role: "group", "aria-label": "Your Break and your friends" }, time, buttons), sheet);
  function setChat(on: boolean) {
    if (on === open) return;
    open = on;
    if (on) offBack = onBack(() => setChat(false), OVER.chat);
    else offBack();
    sheet.hidden = !on;
    chat.setAttribute("aria-expanded", String(on));
    if (on) hush();
    o.chat(on);
    if (on) holder.querySelector("input")?.focus({ preventScroll: true });
    else if (el.isConnected) chat.focus({ preventScroll: true });
  }
  function hush() {
    clearTimeout(saying);
    line.hidden = true;
  }
  return {
    el,
    /** Where the Chat panel goes while it is open here. */
    holder,
    chatOpen: () => open,
    closeChat: () => setChat(false),
    unread: (on: boolean) => {
      chat.classList.toggle("unread", on);
      chat.setAttribute("aria-label", on ? "Chat, unread" : "Chat");
    },
    update(s: BarState) {
      if (time.textContent !== s.time) time.textContent = s.time;
      const hide = s.alone || s.running;
      if (hide) setChat(false);
      if (buttons.hidden && !hide) shownAt = performance.now();
      buttons.hidden = hide;
      sends.forEach((b, i) => {
        b.disabled = !s.to.length;
        b.setAttribute("aria-label", [actionArt[barKinds[i]].label, ...(s.to.length ? [`to ${new Intl.ListFormat("en-GB").format(s.to)}`] : [])].join(" "));
      });
    },
    /** One line above the bar, with the icon of `kind`. A new one takes the last one's place. */
    say(text: string, kind?: string) {
      if (open) return;
      hush();
      line.replaceChildren(...(kind && actionArt[kind] ? [actionIcon(kind)] : []), h("span", {}, text));
      line.hidden = false;
      saying = setTimeout(hush, SAY_MS);
    },
    hush,
  };
}
