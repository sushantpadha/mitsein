// One party-frame chip per Member: portrait, name, presence, device,
// timer, "Working on" line, Mug and Water Bottle level. Tapping a chip selects that Member.
import { icons } from "./assets";
import { h, svg } from "./dom";
import { drinkInfo } from "./drinks";
import { bottleSprite, characterSprite, mugSprite, presenceLabel, setBottle, setMug } from "./room-scene";
import { memberColor } from "./theme";
import type { MemberView, RoomView } from "./view-model";

interface Chip {
  el: HTMLButtonElement;
  portrait: HTMLElement;
  name: HTMLElement;
  presence: HTMLElement;
  device: HTMLElement;
  timer: HTMLElement;
  work: HTMLElement;
  mug: HTMLElement;
  bottle: HTMLElement;
  bar: HTMLElement;
  key: string;
}

/** Extra text for a Member's timer slot; filled in by the timer feature. */
export type TimerText = (m: MemberView, now: number) => string;

export function createStrip(el: HTMLElement, onSelect: (uid: string) => void, timerText: TimerText = () => "", onAway: (away: boolean) => void = () => {}) {
  const chips = new Map<string, Chip>();
  let away = false;
  const awayBtn = h("button", { class: "away-toggle", title: "Appear Away", onclick: () => onAway(!away) }, "💤");

  function chipFor(m: MemberView) {
    let c = chips.get(m.uid);
    if (c) return c;
    const portrait = h("span", { class: "portrait" });
    const name = h("span", { class: "chip-name" });
    const presence = h("span", { class: "chip-presence" });
    const device = h("span", { class: "chip-device" });
    const timer = h("span", { class: "chip-timer" });
    const work = h("span", { class: "chip-work" });
    const mug = mugSprite();
    const bottle = bottleSprite();
    const bar = h("span", { class: "bar-fill" });
    const el = h(
      "button",
      { class: "chip", role: "listitem", onclick: () => onSelect(m.uid) },
      portrait,
      h("span", { class: "chip-body" }, h("span", { class: "chip-top" }, name, device), presence, timer, work, h("span", { class: "chip-mug" }, mug, h("span", { class: "bar" }, bar), bottle)),
    );
    el.style.setProperty("--member", memberColor(m.desk));
    c = { el, portrait, name, presence, device, timer, work, mug, bottle, bar, key: "" };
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
          order.push(awayBtn);
        }
        const key = JSON.stringify(m.character);
        if (key !== c.key) {
          c.key = key;
          c.portrait.replaceChildren(characterSprite(m.character));
        }
        c.name.textContent = m.isMe ? `${m.name} (you)` : m.name;
        const presence = presenceLabel(m, now);
        c.presence.textContent = presence.replace("Offline, last here", "Offline ·");
        c.el.className = `chip presence-${m.presence} phase-${m.timer.phase}${selected === m.uid ? " selected" : ""}${m.isMe ? " me" : ""}`;
        c.device.replaceChildren(m.device && m.presence !== "offline" ? svg(icons[m.device]) : "");
        c.device.title = m.device && m.presence !== "offline" ? `On ${m.device}` : "";
        const timer = timerText(m, now);
        c.timer.textContent = timer;
        c.work.textContent = m.workingOn ?? "";
        setMug(c.mug, m.mug);
        setBottle(c.bottle, m.bottle);
        c.bar.style.width = `${Math.round(m.mug.level * 100)}%`;
        c.el.classList.toggle("cooled", m.mug.cooled);
        const mug = m.mug.cooled ? "Mug cooled" : `Mug of ${drinkInfo[m.mug.drink].label} ${Math.round(m.mug.level * 100)}% full`;
        const device = m.device && m.presence !== "offline" ? `, on ${m.device}` : "";
        c.el.setAttribute("aria-label", `${m.name}${m.isMe ? " (you)" : ""}: ${presence}${device}${timer ? `, ${timer}` : ""}${m.workingOn ? `, working on ${m.workingOn}` : ""}, ${mug}, Water Bottle ${Math.round(m.bottle.level * 100)}% full`);
        if (!m.isMe) c.el.setAttribute("aria-pressed", String(selected === m.uid));
      }
      for (const [uid, c] of chips) if (!view.members.some((m) => m.uid === uid)) (c.el.remove(), chips.delete(uid));
      if (order.some((e, i) => el.children[i] !== e)) el.replaceChildren(...order);
    },
  };
}
