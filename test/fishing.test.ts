import { describe, expect, it } from "vitest";
import { biting, fish, type FishKind } from "../src/content/fish";
import { fishArt } from "../src/content/fish-art";
import { cropOf } from "../src/content/crops";
import { seasons, weatherWeights } from "../src/content/weather";
import { cast, MODES, step, STEP, tuning, type Game } from "../src/garden/fishing";
import type { LightPhase } from "../src/lighting";

const phases: LightPhase[] = ["dawn", "day", "dusk", "night"];
const water = { season: "autumn", weather: "rain", phase: "night" } as const;
const kinds = Object.keys(fish) as FishKind[];

/** Whether to hold, seeing the game. */
type Player = (g: Game, ms: number) => boolean;
/** Presses on the bite, then keeps the fish inside the marker, looking where it is heading. */
const careful: Player = (g) => {
  if (g.phase !== "reel") return g.phase === "bite";
  return g.fish > g.bar + (g.easy ? MODES.easy : MODES.normal).marker / 2 + g.v * 0.2;
};
const idle: Player = () => false;
const holds: Player = () => true;
/** Hooks, then does nothing. */
const lazy: Player = (g) => g.phase === "bite";
const always: Player = (g) => g.phase === "bite" || g.phase === "reel";
/** The careful player with a slow hand: it acts on what it saw 300 ms ago. */
function slow(): Player {
  const seen: boolean[] = [];
  return (g) => {
    seen.push(careful(g, 0));
    return g.phase === "bite" ? true : g.phase === "reel" && (seen[seen.length - 18] ?? false);
  };
}

/** Plays a cast to the end, a frame every `frame` ms. */
function play(seed: number, player: Player, easy = false, frame = STEP, kind?: FishKind) {
  let g = cast(seed, water, easy, kind), ms = 0;
  while (g.phase !== "caught" && g.phase !== "missed") {
    g = step(g, player(g, ms), frame);
    expect((ms += frame)).toBeLessThan(120_000);
  }
  return { ...g, ms };
}
const seeds = Array.from({ length: 60 }, (_, i) => i * 7919 + 1);
/** How many of the casts are caught, of every fish. */
const rate = (player: () => Player, easy = false) =>
  kinds.flatMap((k) => seeds.slice(0, 20).map((s) => play(s, player(), easy, STEP, k))).filter((g) => g.phase === "caught").length / (kinds.length * 20);

describe("Fishing", () => {
  it("waits 3 to 10 s for a bite", () => {
    for (const seed of seeds) {
      let g = cast(seed, water, false), ms = 0;
      while (g.phase === "wait") ((g = step(g, false, STEP)), (ms += STEP));
      expect(ms).toBeGreaterThanOrEqual(1000 * tuning.waitMin - STEP);
      expect(ms).toBeLessThanOrEqual(1000 * tuning.waitMax + 2 * STEP);
    }
  });

  it("is won by a careful player and lost by an idle one, or one who holds all the time", () => {
    expect(rate(() => careful)).toBeGreaterThan(0.95);
    for (const easy of [false, true]) {
      expect(rate(() => idle, easy)).toBe(0);
      expect(rate(() => holds, easy)).toBe(0);
      // Hooked, then nothing or a stuck button.
      expect(rate(() => lazy, easy)).toBeLessThan(0.05);
      expect(rate(() => always, easy)).toBeLessThan(0.05);
    }
  });

  it("is easier on Easy catch, for the same fish", () => {
    expect(rate(slow, true)).toBeGreaterThan(rate(slow) + 0.1);
    for (const seed of seeds) {
      const a = cast(seed, water, false), b = cast(seed, water, true);
      expect([b.kind, b.size, b.left]).toEqual([a.kind, a.size, a.left]);
    }
  });

  it("plays the same at any frame rate", () => {
    const at = (frame: number) => {
      let g = cast(5, water, false);
      // A button held for the second half of every 400 ms, after the bite.
      for (let ms = 0; ms < 20_000; ms += frame) g = step(g, ms % 400 >= 200, frame);
      return [g.phase, g.kind, +g.meter.toFixed(2)];
    };
    expect(at(50)).toEqual(at(100));
    expect(at(STEP)[0]).toBe(at(50)[0]);
  });

  it("has at least two fish for every season, weather and time of day", () => {
    for (const season of seasons)
      for (const weather of Object.keys(weatherWeights[season]) as never[])
        for (const phase of phases) expect(biting({ season, weather, phase }).length, `${season} ${weather} ${phase}`).toBeGreaterThanOrEqual(2);
  });

  it("has about 16 fish, each with art, a place to be caught, and no crop's kind", () => {
    expect(kinds.length).toBeGreaterThanOrEqual(16);
    for (const k of kinds) {
      expect(fishArt[k], k).toContain("<svg");
      expect(cropOf(k), k).toBeUndefined();
      expect(k).toMatch(/^[a-z][a-z-]{0,23}$/);
      expect(fish[k].size[1]).toBeLessThanOrEqual(300);
      expect(
        seasons.some((season) => Object.keys(weatherWeights[season]).some((weather) => phases.some((phase) => biting({ season, weather: weather as never, phase }).includes(k)))),
        k,
      ).toBe(true);
    }
  });

  it("only lands what can bite there, within its size", () => {
    for (const seed of seeds) {
      const g = cast(seed, water, false);
      expect(biting(water)).toContain(g.kind);
      expect(g.size).toBeGreaterThanOrEqual(fish[g.kind].size[0]);
      expect(g.size).toBeLessThanOrEqual(fish[g.kind].size[1]);
    }
  });
});
