// How what can be used looks beside the rest, apart from its outline: a gentle lift in brightness and colour (the
// `vivid` class on `.scene`, one rule in style.css). One switch; flip it here once the look is settled.

/** Usable things a little brighter and more saturated than the scenery. */
export const VIVID = false;

/** Whether the scene is vivid. On the dev server `?vivid` turns it on and `?vivid=0` off, with or without `?sandbox=...`. */
export function vivid(): boolean {
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search).get("vivid");
    if (q !== null) return q !== "0";
  }
  return VIVID;
}

import { allThings, canUse, type ThingId, type When } from "./things";
import type { Timer } from "./timers";

// "Highlight things you can use": what can be used right now glows (the `glow` class on `.scene`, rules in style.css).
// Saved on this device, off by default. The scene follows a change at once, also from the Pop out window.
const GLOW_KEY = "mitsein:glow";
const glowListeners = new Set<() => void>();
export const glowOn = () => {
  try {
    return localStorage.getItem(GLOW_KEY) === "1";
  } catch {
    return false;
  }
};
export const setGlow = (on: boolean) => {
  try {
    localStorage.setItem(GLOW_KEY, on ? "1" : "0");
  } catch {}
  for (const f of glowListeners) f();
};
/** Calls `f` when the switch changes here or in another window; returns the way to stop. */
export const onGlow = (f: () => void) => {
  glowListeners.add(f);
  const storage = (e: StorageEvent) => e.key === GLOW_KEY && f();
  addEventListener("storage", storage);
  return () => (glowListeners.delete(f), removeEventListener("storage", storage));
};

/** Whether a thing usable `when` glows in `phase`: whatever `canUse` allows, including what offers a Break. */
export const glows = (when: When, phase: Timer["phase"]) => canUse(when, phase) !== "no";
/** The things that glow in `phase`. Plots are among them; Characters are no thing, so they never are. */
export const glowing = (phase: Timer["phase"]): ThingId[] => allThings().filter((t) => glows(t.when, phase)).map((t) => t.id);
