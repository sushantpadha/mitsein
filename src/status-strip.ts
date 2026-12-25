// One party-frame chip per Member, two lines at most: a presence dot, name and device, then the timer and what they're
// working on. Its label says the rest. Tapping a chip selects that Member.
import { icons } from "./assets";
import { h, svg } from "./dom";
import { invitePlaces } from "./invite";
import { drinkInfo } from "./drinks";
import { ago, characterSprite, presenceLabel } from "./room-scene";
import { memberColor } from "./theme";
import type { MemberView, RoomView } from "./view-model";
import { whereabouts } from "./ways";

interface Chip {
  /** The chip's frame; it holds `select` and, on my own chip, the Appear Away toggle. */
  el: HTMLElement;
  select: HTMLButtonElement;
  portrait: HTMLElement;
  name: HTMLElement;
  device: HTMLElement;
  timer: HTMLElement;
  note: HTMLElement;
  key: string;
}

/** Extra text for a Member's timer slot; filled in by the timer feature. */
export type TimerText = (m: MemberView, now: number) => string;

export function createStrip(el: HTMLElement, onSelect: (uid: string) => void, timerText: TimerText = () => "", onAway: (away: boolean) => void = () => {}, onInvite: () => void = () => {}) {
  const chips = new Map<string, Chip>();
  let away = false;
  const awayBtn = h("button", { class: "away-toggle", title: "Appear Away", onclick: () => onAway(!away) }, "💤");

  // Where the friend's chip will be, while I'm alone.
  const invite = h("div", { class: "chip invite-chip", role: "listitem" }, h("button", { class: "btn small primary", "aria-haspopup": "dialog", onclick: () => onInvite() }, "Invite a friend"));

  function chipFor(m: MemberView) {
    let c = chips.get(m.uid);
    if (c) return c;
    const portrait = h("span", { class: "portrait" });
    const name = h("span", { class: "chip-name" });
    const device = h("span", { class: "chip-device" });
    const timer = h("span", { class: "chip-timer" });
    const note = h("span", { class: "chip-note" });
    const select = h(
      "button",
      { class: "chip-select", onclick: () => onSelect(m.uid) },
      portrait,
      h("span", { class: "chip-body" }, h("span", { class: "chip-top" }, name, device), h("span", { class: "chip-line" }, timer, note)),
    );
    const el = h("div", { class: "chip", role: "listitem" }, select);
    el.style.setProperty("--member", memberColor(m.desk));
    c = { el, select, portrait, name, device, timer, note, key: "" };
    chips.set(m.uid, c);
    return c;
  }

  return {
    update(view: RoomView, selected: string | null, now: number) {
      const order: HTMLElement[] = [];
      for (const m of view.members) {
        const c = chipFor(m);
        order.push(c.el);
        if (m.isMe) {
          away = !!m.manualAway;
          awayBtn.setAttribute("aria-pressed", String(away));
          awayBtn.setAttribute("aria-label", away ? "Appearing Away, tap to appear Online" : "Appear Away");
          if (awayBtn.parentElement !== c.el) c.el.append(awayBtn);
        }
        const key = JSON.stringify(m.character);
        if (key !== c.key) {
          c.key = key;
          c.portrait.replaceChildren(characterSprite(m.character));
        }
        c.name.textContent = m.isMe ? "You" : m.name;
        const presence = presenceLabel(m, now);
        const outside = whereabouts(m.where.scene);
        c.el.className = `chip presence-${m.presence} phase-${m.timer.phase}${selected === m.uid ? " selected" : ""}${m.isMe ? " me" : ""}`;
        c.device.replaceChildren(m.device && m.presence !== "offline" ? svg(icons[m.device]) : "");
        c.device.title = m.device && m.presence !== "offline" ? `On ${m.device}` : "";
        const timer = timerText(m, now);
        // The square's colour says which timer it is, and the dot and the greying whether they're here; the label says it all in words.
        c.timer.textContent = timer.replace(/^(Focus|Break) | and counting$/g, "");
        const gone = m.presence === "offline" && m.lastSeen ? ago(now - m.lastSeen) : "";
        c.note.textContent = [gone, outside.replace(/^, (in|at) the /, ""), m.workingOn].filter(Boolean).join(" · ");
        const mug = m.mug.cooled ? "Mug cooled" : `Mug of ${drinkInfo[m.mug.drink].label} ${Math.round(m.mug.level * 100)}% full`;
        const device = m.device && m.presence !== "offline" ? `, on ${m.device}` : "";
        const words = `${m.name}${m.isMe ? " (you)" : ""}: ${presence}${outside}${device}${timer ? `, ${timer}` : ""}${m.workingOn ? `, working on ${m.workingOn}` : ""}, ${mug}, Water Bottle ${Math.round(m.bottle.level * 100)}% full`;
        c.select.setAttribute("aria-label", words);
        c.select.title = words;
        if (!m.isMe) c.select.setAttribute("aria-pressed", String(selected === m.uid));
      }
      if (invitePlaces(view).strip) order.push(invite);
      else invite.remove();
      for (const [uid, c] of chips) if (!view.members.some((m) => m.uid === uid)) (c.el.remove(), chips.delete(uid));
      if (order.some((e, i) => el.children[i] !== e)) el.replaceChildren(...order);
    },
  };
}
