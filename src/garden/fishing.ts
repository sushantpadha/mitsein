// The fishing game's rules. Pure: a seed, whether the button is held and the time gone by in, the state out. It runs in
// fixed steps, so every frame rate plays the same game. The bar is 0 (bottom) to 1 (top).
import { biting, fish, fishOf, type FishKind, type Water } from "../content/fish";
import { register } from "../layout-registry";

/** Seconds of waiting for a bite, and how fast every fish moves. */
export const tuning = { waitMin: 3, waitMax: 10, difficulty: 1 };
if (import.meta.env.DEV)
  for (const [key, name, min, max, step] of [["waitMin", "bite wait min", 0, 30, 0.5], ["waitMax", "bite wait max", 0, 60, 0.5], ["difficulty", "fishing difficulty", 0.3, 2, 0.1]] as const)
    register<number>({
      type: "number", name, section: "Fishing", scene: "garden", file: "src/garden/fishing.ts", min, max, step,
      get: () => tuning[key],
      set: (v) => void (tuning[key] = v),
      code: (v) => `  ${key}: ${v},`,
    });

export const STEP = 1000 / 60;
/** The marker's height, the milliseconds to press in once something bites, and how much slower the fish is. */
export const MODES = { normal: { marker: 0.28, window: 2000, speed: 1 }, easy: { marker: 0.42, window: 3000, speed: 0.6 } };
const PHYSICS = { lift: 2.2, fall: 1.7, max: 0.9, bounce: 0.3 };
/** The catch meter: where it starts, and what a second on or off the fish adds or takes. */
const METER = { start: 0.35, gain: 0.3, drain: 0.28 };
/** Where a fish swims to, and how long before it picks again (ms). */
const ROAM = { low: 0.1, high: 0.95, min: 500, max: 1600 };
/** A marker left this long (ms) against an end is no longer being worked, and the fish keeps clear of it. */
const SHY = 400;

export type Phase = "wait" | "bite" | "reel" | "caught" | "missed";
export interface Game {
  phase: Phase;
  /** What is on the line, and its size in cm; settled at the cast, shown once caught. */
  kind: FishKind;
  size: number;
  easy: boolean;
  seed: number;
  /** Milliseconds left to wait, to press, or until the fish turns. */
  left: number;
  fish: number;
  target: number;
  /** The marker's bottom edge and speed. */
  bar: number;
  v: number;
  meter: number;
  /** Time not yet stepped. */
  spare: number;
  /** How long the marker has lain against an end (ms). */
  rest: number;
  /** Whether it was held at the last step: a bite takes a fresh press. */
  held: boolean;
}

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
  const g: Game = { phase: "wait", kind: "minnow", size: 0, easy, seed: seed >>> 0, left: 0, fish: 0.7, target: 0.75, bar: 0.1, v: 0, meter: METER.start, rest: 0, spare: 0, held: false };
  const can = biting(water);
  let n = roll(g) * can.reduce((sum, k) => sum + fish[k].weight, 0);
  g.kind = fishOf(kind ?? "") ? kind! : (can.find((k) => (n -= fish[k].weight) < 0) ?? "minnow");
  const [small, big] = fish[g.kind].size;
  // Big ones are rarer.
  g.size = Math.round(small + (big - small) * roll(g) ** 2);
  g.left = 1000 * (tuning.waitMin + Math.max(0, tuning.waitMax - tuning.waitMin) * roll(g));
  return g;
}

function tick(g: Game, held: boolean) {
  const mode = g.easy ? MODES.easy : MODES.normal, s = STEP / 1000;
  const pressed = held && !g.held;
  g.held = held;
  if (g.phase === "wait") {
    if ((g.left -= STEP) <= 0) ((g.phase = "bite"), (g.left = mode.window));
  } else if (g.phase === "bite") {
    if (pressed) ((g.phase = "reel"), (g.left = 0));
    else if ((g.left -= STEP) <= 0) g.phase = "missed";
  } else if (g.phase === "reel") {
    const low = g.rest >= SHY && g.bar === 0 ? mode.marker + 0.1 : ROAM.low;
    const high = g.rest >= SHY && g.bar > 0 ? 1 - mode.marker - 0.1 : ROAM.high;
    // The moment it notices, it bolts.
    if ((g.left -= STEP) <= 0 || (g.rest >= SHY && g.rest < SHY + STEP)) {
      g.target = low + (high - low) * roll(g);
      g.left = ROAM.min + (ROAM.max - ROAM.min) * roll(g);
    }
    const speed = (0.15 + 0.4 * fish[g.kind].difficulty) * tuning.difficulty * mode.speed * s;
    g.fish += Math.max(-speed, Math.min(speed, g.target - g.fish));
    g.v = Math.max(-PHYSICS.max, Math.min(PHYSICS.max, g.v + (held ? PHYSICS.lift : -PHYSICS.fall) * s));
    g.bar += g.v * s;
    const top = 1 - mode.marker;
    if (g.bar < 0) ((g.bar = 0), (g.v = -g.v * PHYSICS.bounce));
    if (g.bar > top) ((g.bar = top), (g.v = 0));
    g.rest = g.bar === top || (g.bar === 0 && !held) ? g.rest + STEP : 0;
    const on = g.fish >= g.bar && g.fish <= g.bar + mode.marker;
    g.meter = Math.max(0, Math.min(1, g.meter + (on ? METER.gain : -METER.drain) * s));
    if (g.meter >= 1) g.phase = "caught";
    else if (g.meter <= 0) g.phase = "missed";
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
