// When the ambience sounds (#111): pure scheduling over content/ambience.ts. `random` returns 0 up to 1.
import type { Weather } from "./content/weather";
import { lightPhase, type LightPhase } from "./lighting";

export type Times = "morning" | "day" | "night";
export type Weathers = "clear" | "wind" | "rain" | "snow";
export interface Env {
  time: Times;
  weather: Weathers;
  /** Someone is at the Campfire. */
  cooking: boolean;
  /** From dawn until noon, for the rooster. */
  forenoon: boolean;
}
type When = { [K in keyof Env]?: Env[K][] };
type Scale = { [K in keyof Env]?: Partial<Record<string, number>> };
export interface Layer {
  name: string;
  file: string;
  volume: number;
  when?: When;
  under?: Scale;
}
export interface Effect {
  name: string;
  file: string;
  volume: number;
  every: number[];
  when?: When;
  gapIf?: Scale;
  /** Seconds to fade in and out. */
  fade?: number;
}
export interface Scene {
  minGap: number;
  bed?: Layer[];
  alternate?: { hold: number; fade: number; layers: Layer[] };
  effects: Effect[];
}
export interface Variation {
  level: number[];
  rate: number[];
  pan: number;
}
/** Each effect's next time, by name: a scene's memory. */
export type Due = Record<string, number>;

/** The conditions as the app knows them: dawn is the morning, dusk is night; cloud is clear. */
export function ambienceEnv(view: { light?: LightPhase; weather: Weather }, now: number, cooking: boolean): Env {
  const light = view.light ?? lightPhase(new Date(now));
  return {
    time: light === "dawn" ? "morning" : light === "night" || light === "dusk" ? "night" : "day",
    weather: view.weather === "cloudy" ? "clear" : view.weather,
    cooking,
    forenoon: light === "dawn" || (light === "day" && new Date(now).getHours() < 12),
  };
}

export const allows = (when: When | undefined, env: Env) =>
  !when || Object.entries(when).every(([k, v]) => (v as unknown[]).includes(env[k as keyof Env]));
const scale = (table: Scale | undefined, env: Env) =>
  Object.entries(table ?? {}).reduce((m, [k, v]) => m * (v[String(env[k as keyof Env])] ?? 1), 1);
const gap = (e: Effect, env: Env, random: () => number) => (e.every[0] + (e.every[1] - e.every[0]) * random()) * scale(e.gapIf, env);

/** The next effect after `now`, no sooner than `free` (the last one's end plus minGap). Pass {} as `due` at first, then what comes back. */
export function nextEffect(scene: Scene, env: Env, due: Due, now: number, free: number, random: () => number) {
  const kept: Due = {};
  let best: Effect | undefined;
  for (const e of scene.effects) {
    if (!allows(e.when, env)) continue;
    // A first visit lands anywhere in one gap, so a scene does not open with a volley.
    kept[e.name] = due[e.name] ?? now + gap(e, env, random) * random();
    if (!best || kept[e.name] < kept[best.name]) best = e;
  }
  return { due: kept, effect: best, at: best && Math.max(now, free, kept[best.name]) };
}

/** Memory after `effect` played at `at`. Counting from when it was due keeps the rate despite minGap. */
export function played(due: Due, effect: Effect, env: Env, at: number, random: () => number): Due {
  const g = gap(effect, env, random);
  return { ...due, [effect.name]: Math.max(due[effect.name] + g, at + g * 0.6) };
}

/** Each bed layer's level `t` seconds into the scene. */
export function bedLevels(scene: Scene, env: Env, t: number) {
  const out = (scene.bed ?? []).map((layer) => ({ layer, level: allows(layer.when, env) ? layer.volume * scale(layer.under, env) : 0 }));
  const a = scene.alternate;
  if (a) {
    const span = a.hold + a.fade, n = a.layers.length;
    const i = Math.floor(t / span) % n, x = Math.max(0, (t % span) - a.hold) / a.fade;
    a.layers.forEach((layer, j) =>
      out.push({ layer, level: layer.volume * (j === i ? Math.cos((x * Math.PI) / 2) : j === (i + 1) % n ? Math.sin((x * Math.PI) / 2) : 0) }));
  }
  return out;
}
