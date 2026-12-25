// The fishing game's rules. Pure: a seed, whether the button is down and the time gone by in, the state out. It runs in
// fixed steps, so every frame rate plays the same game. The fish swims to and fro along a bar from 0 (left) to 1; each tap
// while it is over the net pulls it in, and a tap that misses costs some of the time there is to land it.
import { biting, fish, fishOf, type FishKind, type Water } from "../content/fish";
import { register } from "../layout-registry";
import type { Found } from "./fishing-client";
import type { PantryItem } from "./growth";

/** Seconds of waiting for a bite, and how fast every fish swims. */
export const tuning = { waitMin: 2, waitMax: 6, difficulty: 1 };
if (import.meta.env.DEV)
  for (const [key, name, min, max, step] of [["waitMin", "bite wait min", 0, 30, 0.5], ["waitMax", "bite wait max", 0, 60, 0.5], ["difficulty", "fishing difficulty", 0.3, 2, 0.1]] as const)
    register<number>({
      type: "number", name, section: "Fishing", scene: "garden", file: "src/garden/fishing.ts", min, max, step,
      get: () => tuning[key],
      set: (v) => void (tuning[key] = v),
      code: (v) => `  ${key}: ${v},`,
    });

export const STEP = 1000 / 60;
/** What a tap that misses takes off the time there is to land it. */
export const MISS_COST = 3000;
export interface Mode {
  /** The net's width. */
  net: number;
  /** Milliseconds to tap in once something bites. */
  window: number;
  /** How fast the fish is, and how much each pull adds to that. */
  speed: number;
  pull: number;
  /** Milliseconds to land it in, and what a missed tap takes off them. */
  time: number;
  miss: number;
  /** Pulls needed and what can bite, where the fish and the water don't decide. */
  pulls?: number;
  bites?: readonly FishKind[];
}
/** `first` is for someone who has never landed a fish, and is gentler than `easy` in every way (#125). */
export const MODES: Record<"normal" | "easy" | "first", Mode> = {
  normal: { net: 0.21, window: 4000, speed: 1.15, pull: 0.15, time: 12_000, miss: MISS_COST },
  easy: { net: 0.34, window: 8000, speed: 0.6, pull: 0.075, time: 28_000, miss: MISS_COST },
  first: { net: 0.45, window: 12_000, speed: 0.5, pull: 0.04, time: 60_000, miss: 0, pulls: 3, bites: ["minnow", "perch"] },
};
/** How fast the net slides, in bars a second. It turns at the ends. */
export const NET_SLIDE = 0.04;
/** The middle of the net, as a share of it: a tap there is perfect and pulls twice. */
export const PERFECT = 0.36;
/** How far outside the net still counts, for a thumb a moment late. */
const GRACE = 0.02;
/** Pulls to land a fish, and from which difficulty on it takes one more. */
const PULLS = 3, STRONG = 0.7;
/** Bars a second for the most placid fish, and what the wildest adds. */
const SWIM = { base: 0.32, wild: 0.38 };
const EDGE = 0.05;
/** Taps this soon (ms) after hooking or a pull are the same press, still. */
const SETTLE = { hook: 450, tap: 220 };

export type Phase = "wait" | "bite" | "reel" | "caught" | "missed";
export type Pull = "good" | "perfect" | "miss";
export interface Game {
  phase: Phase;
  /** What is on the line, and its size in cm; settled at the cast, shown once caught. */
  kind: FishKind;
  size: number;
  easy: boolean;
  /** My first catch: see `MODES.first`. */
  first?: boolean;
  seed: number;
  /** Milliseconds left to wait, to tap once it bites, or until a wild fish may turn. */
  left: number;
  /** Where the fish is, and which way it swims. */
  fish: number;
  dir: 1 | -1;
  /** How high it swims, -1 (top) to 1: only for looks. It drifts by `rise` a second until `drift` ms are up. */
  high: number;
  rise: number;
  drift: number;
  /** The net's left edge, and which way it slides. */
  net: number;
  slide: 1 | -1;
  /** Pulls so far and needed, and milliseconds left to land it. */
  pulls: number;
  need: number;
  time: number;
  /** The last tap, and how many there have been. */
  last?: Pull;
  taps: number;
  /** Milliseconds before a tap counts. */
  settle: number;
  /** Time not yet stepped. */
  spare: number;
  /** Whether it was held at the last step: only a fresh press counts. */
  held: boolean;
}

export const modeOf = (g: Game) => MODES[g.first ? "first" : g.easy ? "easy" : "normal"];
/** Whether the Room shows a fish that `uid` has landed: one in the Pantry, or a first or biggest in the Collection. */
export const hasLanded = ({ found, pantry }: { found: Record<string, Found>; pantry: readonly PantryItem[] }, uid: string) =>
  Object.entries(found).some(([kind, f]) => !!fishOf(kind) && (f.by === uid || f.sizeBy === uid)) || pantry.some((x) => x.size !== undefined && x.by === uid);
/** Whether a tap now would pull. */
export const overNet = (g: Game) => g.fish >= g.net - GRACE && g.fish <= g.net + modeOf(g).net + GRACE;

/** A number 0..1 and the next seed (mulberry32). */
function roll(g: { seed: number }) {
  g.seed = (g.seed + 0x6d2b79f5) >>> 0;
  let t = g.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Casts into `water`; `kind` forces what bites (`?edit`). */
export function cast(seed: number, water: Water, easy: boolean, kind?: FishKind, first?: boolean): Game {
  const g: Game = { phase: "wait", kind: "minnow", size: 0, easy, first, seed: seed >>> 0, left: 0, fish: EDGE, dir: 1, high: 0, rise: 0, drift: 0, net: 0.5, slide: 1, pulls: 0, need: PULLS, time: 0, taps: 0, settle: 0, spare: 0, held: false };
  const mode = modeOf(g), can = biting(water).filter((k) => mode.bites?.includes(k) ?? true);
  let n = roll(g) * can.reduce((sum, k) => sum + fish[k].weight, 0);
  g.kind = fishOf(kind ?? "") ? kind! : (can.find((k) => (n -= fish[k].weight) < 0) ?? "minnow");
  const [small, big] = fish[g.kind].size;
  // Big ones are rarer.
  g.size = Math.round(small + (big - small) * roll(g) ** 2);
  g.left = 1000 * (tuning.waitMin + Math.max(0, tuning.waitMax - tuning.waitMin) * roll(g));
  g.need = mode.pulls ?? PULLS + (fish[g.kind].difficulty >= STRONG ? 1 : 0);
  g.time = mode.time;
  return g;
}

/** Puts the net somewhere the fish isn't, so there is always a moment to see it coming. */
function moveNet(g: Game) {
  const w = modeOf(g).net, room = 1 - 2 * EDGE - w, clear = w / 2 + 0.16;
  g.slide = roll(g) < 0.5 ? -1 : 1;
  for (let i = 0; i < 8; i++) {
    g.net = EDGE + room * roll(g);
    if (Math.abs(g.net + w / 2 - g.fish) >= clear) return;
  }
  g.net = g.fish < 0.5 ? 1 - EDGE - w : EDGE;
}

function tick(g: Game, held: boolean) {
  const mode = modeOf(g), s = STEP / 1000, wild = fish[g.kind].difficulty;
  const pressed = held && !g.held;
  g.held = held;
  if (g.phase === "wait") {
    if ((g.left -= STEP) <= 0) ((g.phase = "bite"), (g.left = mode.window));
  } else if (g.phase === "bite") {
    if (pressed) ((g.phase = "reel"), (g.settle = SETTLE.hook), (g.left = 1200), moveNet(g));
    else if ((g.left -= STEP) <= 0) g.phase = "missed";
  } else if (g.phase === "reel") {
    const speed = (SWIM.base + SWIM.wild * wild) * (1 + mode.pull * g.pulls) * tuning.difficulty * mode.speed;
    g.fish += g.dir * speed * s;
    if (g.fish <= EDGE) ((g.fish = EDGE), (g.dir = 1));
    if (g.fish >= 1 - EDGE) ((g.fish = 1 - EDGE), (g.dir = -1));
    g.net += g.slide * NET_SLIDE * s;
    if (g.net <= EDGE) ((g.net = EDGE), (g.slide = 1));
    if (g.net >= 1 - EDGE - mode.net) ((g.net = 1 - EDGE - mode.net), (g.slide = -1));
    // A wild one sometimes doubles back, but never at the net's edge or over it.
    if ((g.left -= STEP) <= 0) {
      const far = g.fish < g.net - 0.15 || g.fish > g.net + mode.net + 0.15;
      if (far && roll(g) < wild - 0.4) g.dir = g.dir === 1 ? -1 : 1;
      g.left = 700 + 900 * roll(g);
    }
    // Somewhere else up or down every so often, at one pace until then.
    if ((g.drift -= STEP) <= 0) {
      g.drift = 450 + 450 * roll(g);
      g.rise = (2 * roll(g) - 1 - g.high) / (g.drift / 1000);
    }
    g.high += g.rise * s;
    if ((g.time -= STEP) <= 0) return void ((g.time = 0), (g.phase = "missed"));
    if (g.settle > 0) return void (g.settle -= STEP);
    if (!pressed) return;
    g.taps++;
    g.settle = SETTLE.tap;
    if (!overNet(g)) {
      g.last = "miss";
      if ((g.time = Math.max(0, g.time - mode.miss)) <= 0) g.phase = "missed";
      return;
    }
    g.last = Math.abs(g.fish - g.net - mode.net / 2) <= (mode.net * PERFECT) / 2 ? "perfect" : "good";
    g.pulls = Math.min(g.need, g.pulls + (g.last === "perfect" ? 2 : 1));
    if (g.pulls >= g.need) g.phase = "caught";
    else moveNet(g);
  }
}

/** The game `elapsed` ms on, the button `held` throughout. */
export function step(game: Game, held: boolean, elapsed: number): Game {
  const g = { ...game, spare: game.spare + Math.max(0, elapsed) };
  while (g.spare >= STEP - 1e-6 && g.phase !== "caught" && g.phase !== "missed") {
    g.spare -= STEP;
    tick(g, held);
  }
  return g;
}
