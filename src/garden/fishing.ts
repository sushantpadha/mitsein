// The fishing game's rules. Pure: a seed, whether the button is down and the time gone by in, the state out. It runs in
// fixed steps, so every frame rate plays the same game. The fish swims to and fro along a bar from 0 (left) to 1; each tap
// while it is over the net pulls it in, and a tap that misses costs one of a few tries.
import { biting, fish, fishOf, type FishKind, type Water } from "../content/fish";
import { register } from "../layout-registry";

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
/** The net's width, the milliseconds to tap in once something bites, how fast the fish is, and how many taps may miss. */
export const MODES = { normal: { net: 0.27, window: 4000, speed: 1.15, tries: 3 }, easy: { net: 0.42, window: 8000, speed: 0.6, tries: 5 } };
/** The middle of the net, as a share of it: a tap there is perfect and pulls twice. */
export const PERFECT = 0.36;
/** How far outside the net still counts, for a thumb a moment late. */
const GRACE = 0.02;
/** Pulls to land a fish, and from which difficulty on it takes one more. */
const PULLS = 3, STRONG = 0.7;
/** Bars a second for the most placid fish, what the wildest adds, and how much faster each pull makes it. */
const SWIM = { base: 0.32, wild: 0.38, pull: 0.07 };
const EDGE = 0.05;
/** Taps this soon (ms) after hooking or a pull are the same press, still. */
const SETTLE = { hook: 450, tap: 220 };
/** With no tap for this long (ms), the fish slips away. */
const BORED = 20_000;

export type Phase = "wait" | "bite" | "reel" | "caught" | "missed";
export type Pull = "good" | "perfect" | "miss";
export interface Game {
  phase: Phase;
  /** What is on the line, and its size in cm; settled at the cast, shown once caught. */
  kind: FishKind;
  size: number;
  easy: boolean;
  seed: number;
  /** Milliseconds left to wait, to tap once it bites, or until a wild fish may turn. */
  left: number;
  /** Where the fish is, and which way it swims. */
  fish: number;
  dir: 1 | -1;
  /** The net's left edge. */
  net: number;
  /** Pulls so far and needed, and tries left. */
  pulls: number;
  need: number;
  tries: number;
  /** The last tap, and how many there have been. */
  last?: Pull;
  taps: number;
  /** Milliseconds before a tap counts, and since the last one that did. */
  settle: number;
  idle: number;
  /** Time not yet stepped. */
  spare: number;
  /** Whether it was held at the last step: only a fresh press counts. */
  held: boolean;
}

export const modeOf = (g: Game) => (g.easy ? MODES.easy : MODES.normal);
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
export function cast(seed: number, water: Water, easy: boolean, kind?: FishKind): Game {
  const g: Game = { phase: "wait", kind: "minnow", size: 0, easy, seed: seed >>> 0, left: 0, fish: EDGE, dir: 1, net: 0.5, pulls: 0, need: PULLS, tries: 0, taps: 0, settle: 0, idle: 0, spare: 0, held: false };
  const can = biting(water);
  let n = roll(g) * can.reduce((sum, k) => sum + fish[k].weight, 0);
  g.kind = fishOf(kind ?? "") ? kind! : (can.find((k) => (n -= fish[k].weight) < 0) ?? "minnow");
  const [small, big] = fish[g.kind].size;
  // Big ones are rarer.
  g.size = Math.round(small + (big - small) * roll(g) ** 2);
  g.left = 1000 * (tuning.waitMin + Math.max(0, tuning.waitMax - tuning.waitMin) * roll(g));
  g.need = PULLS + (fish[g.kind].difficulty >= STRONG ? 1 : 0);
  g.tries = modeOf(g).tries;
  return g;
}

/** Puts the net somewhere the fish isn't, so there is always a moment to see it coming. */
function moveNet(g: Game) {
  const w = modeOf(g).net, room = 1 - 2 * EDGE - w, clear = w / 2 + 0.16;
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
    const speed = (SWIM.base + SWIM.wild * wild) * (1 + SWIM.pull * g.pulls) * tuning.difficulty * mode.speed;
    g.fish += g.dir * speed * s;
    if (g.fish <= EDGE) ((g.fish = EDGE), (g.dir = 1));
    if (g.fish >= 1 - EDGE) ((g.fish = 1 - EDGE), (g.dir = -1));
    // A wild one sometimes doubles back, but never at the net's edge or over it.
    if ((g.left -= STEP) <= 0) {
      const far = g.fish < g.net - 0.15 || g.fish > g.net + mode.net + 0.15;
      if (far && roll(g) < wild - 0.4) g.dir = g.dir === 1 ? -1 : 1;
      g.left = 700 + 900 * roll(g);
    }
    if ((g.idle += STEP) >= BORED) return void (g.phase = "missed");
    if (g.settle > 0) return void (g.settle -= STEP);
    if (!pressed) return;
    g.taps++;
    g.idle = 0;
    g.settle = SETTLE.tap;
    if (!overNet(g)) {
      g.last = "miss";
      if (--g.tries <= 0) g.phase = "missed";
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
