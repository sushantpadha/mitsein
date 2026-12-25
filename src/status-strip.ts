// One party-frame chip per Member: portrait, name, presence, device,
// timer, "Working on" line, Mug and Water Bottle level. Tapping a chip selects that Member.
import { icons } from "./assets";
import { h, svg } from "./dom";
import { invitePlaces } from "./invite";
import { drinkInfo } from "./drinks";
import { characterSprite, presenceLabel } from "./room-scene";
import { memberColor } from "./theme";
import type { MemberView, RoomView } from "./view-model";
import { whereabouts } from "./ways";

interface Chip {
  /** The chip's frame; it holds `select` and, on my own chip, the Appear Away toggle. */
  el: HTMLElement;
  select: HTMLButtonElement;
  portrait: HTMLElement;
  name: HTMLElement;
  presence: HTMLElement;
  device: HTMLElement;
  timer: HTMLElement;
  work: HTMLElement;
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
    const presence = h("span", { class: "chip-presence" });
    const device = h("span", { class: "chip-device" });
    const timer = h("span", { class: "chip-timer" });
    const work = h("span", { class: "chip-work" });
    const select = h(
      "button",
      { class: "chip-select", onclick: () => onSelect(m.uid) },
      portrait,
      h("span", { class: "chip-body" }, h("span", { class: "chip-top" }, name, device), presence, timer, work),
    );
    const el = h("div", { class: "chip", role: "listitem" }, select);
    el.style.setProperty("--member", memberColor(m.desk));
    c = { el, select, portrait, name, presence, device, timer, work, key: "" };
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
        c.name.textContent = m.isMe ? `${m.name} (you)` : m.name;
        const presence = presenceLabel(m, now);
        const outside = whereabouts(m.where.scene);
        c.presence.textContent = presence.replace("Offline, last here", "Offline ·") + outside;
        c.el.className = `chip presence-${m.presence} phase-${m.timer.phase}${selected === m.uid ? " selected" : ""}${m.isMe ? " me" : ""}`;
        c.device.replaceChildren(m.device && m.presence !== "offline" ? svg(icons[m.device]) : "");
        c.device.title = m.device && m.presence !== "offline" ? `On ${m.device}` : "";
        const timer = timerText(m, now);
        c.timer.textContent = timer;
        c.work.textContent = m.workingOn ?? "";
        const mug = m.mug.cooled ? "Mug cooled" : `Mug of ${drinkInfo[m.mug.drink].label} ${Math.round(m.mug.level * 100)}% full`;
        const device = m.device && m.presence !== "offline" ? `, on ${m.device}` : "";
        c.select.setAttribute("aria-label", `${m.name}${m.isMe ? " (you)" : ""}: ${presence}${outside}${device}${timer ? `, ${timer}` : ""}${m.workingOn ? `, working on ${m.workingOn}` : ""}, ${mug}, Water Bottle ${Math.round(m.bottle.level * 100)}% full`);
        if (!m.isMe) c.select.setAttribute("aria-pressed", String(selected === m.uid));
      }
      if (invitePlaces(view).strip) order.push(invite);
      else invite.remove();
      for (const [uid, c] of chips) if (!view.members.some((m) => m.uid === uid)) (c.el.remove(), chips.delete(uid));
      if (order.some((e, i) => el.children[i] !== e)) el.replaceChildren(...order);
    },
  };
}
