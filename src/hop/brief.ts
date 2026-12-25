// Desk Hop's controls, shown once on this device before the first run, and what the results say got me.
import { h } from "../dom";
import type { Cause } from "./sim";

const KEY = "mitsein:hop-seen";
/** Whether the controls have been shown here. Without storage they would show every time, so they count as seen. */
export const hopSeen = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return true;
  }
};
export const setHopSeen = (on = true) => {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {}
};

export function hopBrief(touch: boolean, ready: () => void): HTMLElement {
  return h(
    "div",
    { class: "hop-wait hop-brief frame" },
    h("p", {}, "Hop across a busy office floor and stay ahead of the Roomba."),
    h("p", {}, touch ? "Tap to hop forward, and swipe to go any other way." : "Hop with the arrow keys or WASD."),
    h("p", {}, `${touch ? "The Leap button" : "Space"} jumps two rows at once, and nothing can touch you in the air.`),
    h("button", { class: "btn primary", type: "button", onclick: ready }, "I'm ready"),
  );
}

const BY: Record<Exclude<Cause, "time" | "left">, string> = {
  chair: "A rolling chair got you",
  plane: "A paper plane got you",
  water: "You landed in the spill",
  edge: "The spill carried you off the floor",
  roomba: "The Roomba caught up with you",
};
/** What knocked me, for the moment I'm down. */
export const knockedBy = (cause: Cause | undefined) => (cause && cause in BY ? BY[cause as keyof typeof BY] : "You're down");
/** How my run ended. `knock` is what put me down before nobody came in time. */
export function endedBy(cause: Cause | undefined, knock?: Cause): string {
  if (cause === "time") return `${knockedBy(knock)}, and nobody could reach you in time.`;
  return !cause || cause === "left" ? "Run over" : `${knockedBy(cause)}.`;
}
