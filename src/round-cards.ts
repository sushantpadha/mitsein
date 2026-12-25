// The round card's drawing (#127), in the seat cards' place and look. `rounds.ts` decides what it says.
import { h } from "./dom";
import type { RoundCard } from "./rounds";
import { TAP_GUARD_MS } from "./seat-cards";

export function roundCardView(o: { yes(card: RoundCard): void; no(card: RoundCard): void; /** Opens my own Lengths. */ custom(): void }) {
  const el = h("div", { class: "seat-cards round-cards", role: "group", "aria-label": "The next Focus" });
  el.hidden = true;
  const text = h("p", {});
  let card: RoundCard | undefined, id = "", drawnAt = 0;
  const button = (cls: string, f: (c: RoundCard) => void) => h("button", { class: cls, type: "button", onclick: () => card && performance.now() - drawnAt >= TAP_GUARD_MS && f(card) });
  const yes = button("btn primary", o.yes), no = button("btn", o.no), custom = button("btn", o.custom);
  custom.textContent = "Custom";
  el.append(h("div", { class: "seat-card frame" }, text, h("div", { class: "seat-card-row" }, yes, custom, no)));
  return {
    el,
    /** True the first time a card is shown, to say it aloud. The minutes in it change in place, under a finger or not. */
    update(next: RoundCard | undefined): boolean {
      card = next;
      el.hidden = !next;
      if (!next) return ((id = ""), false);
      const now = `${next.ids[0]} ${next.yes}`, fresh = now !== id;
      if (fresh) ((id = now), (drawnAt = performance.now()));
      if (text.textContent !== next.text) text.textContent = next.text;
      yes.textContent = next.yes;
      no.textContent = next.no;
      // A friend's Focus has their Lengths.
      custom.hidden = !!next.host;
      return fresh;
    },
  };
}

const KEY = "mitsein:no-end";
let noEnd: boolean | undefined;
/** Whether Start Focus starts one with no end. Kept on this device. */
export const noEndOn = () => {
  try {
    return (noEnd ??= localStorage.getItem(KEY) === "1");
  } catch {
    return (noEnd ??= false);
  }
};
export const setNoEnd = (on: boolean) => {
  noEnd = on;
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {}
};
