import { describe, expect, it } from "vitest";
import { biting, fish, type FishKind } from "../src/content/fish";
import { fishArt } from "../src/content/fish-art";
import { cropOf } from "../src/content/crops";
import { seasons, weatherWeights } from "../src/content/weather";
import { cast, hasLanded, MISS_COST, modeOf, MODES, NET_SLIDE, overNet, step, STEP, tuning, type Game } from "../src/garden/fishing";
import type { LightPhase } from "../src/lighting";

const phases: LightPhase[] = ["dawn", "day", "dusk", "night"];
const water = { season: "autumn", weather: "rain", phase: "night" } as const;
const kinds = Object.keys(fish) as FishKind[];

/** Whether the button is down, seeing the game. */
type Player = (g: Game, ms: number) => boolean;
/** Taps on the bite, then once the fish is well over the net, letting go between taps. */
const careful: Player = (g) => !g.held && (g.phase === "bite" || (g.phase === "reel" && g.settle <= 0 && Math.abs(g.fish - g.net - modeOf(g).net / 2) < modeOf(g).net * 0.4));
const idle: Player = () => false;
const holds: Player = () => true;
/** Hooks, then does nothing. */
const lazy: Player = (g) => g.phase === "bite";
/** Taps as fast as it can, never looking. */
const masher: Player = (g) => !g.held;
/** The careful player with a slow hand: it acts on what it saw `late` frames ago, one press at a time. */
function slow(late = 15): Player {
  const seen: boolean[] = [];
  return (g) => {
    seen.push(g.phase === "reel" && overNet(g));
    return g.phase === "bite" ? !g.held : g.phase === "reel" && !g.held && g.settle <= 0 && (seen[seen.length - late] ?? false);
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
  it("waits 2 to 6 s for a bite", () => {
    for (const seed of seeds) {
      let g = cast(seed, water, false), ms = 0;
      while (g.phase === "wait") ((g = step(g, false, STEP)), (ms += STEP));
      expect(ms).toBeGreaterThanOrEqual(1000 * tuning.waitMin - STEP);
      expect(ms).toBeLessThanOrEqual(1000 * tuning.waitMax + 2 * STEP);
    }
  });

  it("is won by looking, even with a slow hand, and lost by doing nothing or holding on", () => {
    expect(rate(() => careful)).toBe(1);
    expect(rate(() => slow())).toBeGreaterThan(0.8);
    for (const easy of [false, true]) for (const player of [idle, holds, lazy]) expect(rate(() => player, easy)).toBe(0);
    // Tapping blindly is a poor plan.
    expect(rate(() => masher)).toBeLessThan(0.4);
  });

  it("takes three pulls, four for a strong fish, and a perfect one counts twice", () => {
    for (const [kind, need] of [["minnow", 3], ["pike", 4]] as const) {
      const g = play(3, careful, false, STEP, kind);
      expect([g.phase, g.need, g.pulls]).toEqual(["caught", need, need]);
      expect(g.taps).toBeLessThanOrEqual(need);
    }
    let g = cast(3, water, false, "pike");
    while (g.phase !== "reel") g = step(g, g.phase === "bite", STEP);
    while (Math.abs(g.fish - g.net - MODES.normal.net / 2) > 0.02 || g.settle > 0) g = step(g, false, STEP);
    g = step(g, true, STEP);
    expect([g.last, g.pulls, g.taps]).toEqual(["perfect", 2, 1]);
  });

  it("takes time off for each miss until none is left, and never moves the net onto the fish", () => {
    let g = cast(9, water, false, "carp");
    let taps = 0, ms = 0;
    while (g.phase !== "caught" && g.phase !== "missed") {
      const was = g;
      g = step(g, !g.held && (g.phase === "bite" || (g.phase === "reel" && g.settle <= 0 && Math.abs(g.fish - g.net - modeOf(g).net / 2) > 0.25)), STEP);
      if (was.phase === "reel") ms += STEP;
      if (g.taps > was.taps) {
        taps++;
        expect(g.time).toBeCloseTo(Math.max(0, was.time - STEP - MISS_COST));
      }
      // A jump, not its slow slide.
      if (Math.abs(g.net - was.net) > 0.01) expect(overNet(g)).toBe(false);
    }
    expect([g.phase, g.time]).toEqual(["missed", 0]);
    expect(taps).toBeGreaterThan(3);
    expect(ms).toBeLessThan(MODES.normal.time);
  });

  it("gives 12 s to land a fish, 28 on Easy catch", () => {
    for (const [easy, time] of [[false, 12_000], [true, 28_000]] as const) {
      let g = cast(3, water, easy);
      while (g.phase !== "reel") g = step(g, g.phase === "bite", STEP);
      g = step(g, false, time - 100);
      expect(g.phase).toBe("reel");
      expect(step(g, false, 200).phase).toBe("missed");
    }
  });

  it("speeds up with each pull, half as much on Easy catch, and is at one pace in between", () => {
    for (const easy of [false, true]) {
      const pace = (pulls: number) => {
        const g = { ...cast(3, water, easy, "minnow"), phase: "reel" as const, fish: 0.3, left: 1e6, pulls };
        const a = step(g, false, STEP), b = step(a, false, STEP);
        expect(b.fish - a.fish).toBeCloseTo(a.fish - g.fish, 9);
        return a.fish - g.fish;
      };
      expect(pace(1) / pace(0)).toBeCloseTo(easy ? 1.075 : 1.15);
      expect(pace(2) / pace(0)).toBeCloseTo(easy ? 1.15 : 1.3);
    }
  });

  it("wanders up and down within the water, which changes nothing about a tap", () => {
    let g = cast(9, water, false);
    while (g.phase !== "reel") g = step(g, g.phase === "bite", STEP);
    const highs: number[] = [];
    while (g.phase === "reel") ((g = step(g, false, STEP)), highs.push(g.high));
    expect(Math.max(...highs.map(Math.abs))).toBeLessThanOrEqual(1.02);
    expect(Math.max(...highs) - Math.min(...highs)).toBeGreaterThan(0.8);
    expect(overNet({ ...g, high: 1 })).toBe(overNet({ ...g, high: -1 }));
  });

  it("slides the net slowly at one pace, turning at the ends", () => {
    let g: Game = { ...cast(9, water, false), phase: "reel", time: 1e6, net: 0.3, slide: -1 };
    const at: number[] = [], turns: number[] = [];
    for (let i = 0; i < 60 * 40; i++) {
      const was = g;
      g = step(g, false, STEP);
      expect(Math.abs(g.net - was.net)).toBeLessThanOrEqual((NET_SLIDE * STEP) / 1000 + 1e-9);
      if (g.slide !== was.slide) turns.push(g.slide);
      at.push(g.net);
    }
    expect(turns.slice(0, 2)).toEqual([1, -1]);
    expect(Math.min(...at)).toBeCloseTo(0.05);
    expect(Math.max(...at) + MODES.normal.net).toBeCloseTo(0.95);
  });

  it("is easier on Easy catch, for the same fish", () => {
    // Half a second behind.
    expect(rate(() => slow(30), true)).toBeGreaterThan(rate(() => slow(30)) + 0.1);
    for (const seed of seeds) {
      const a = cast(seed, water, false), b = cast(seed, water, true);
      expect([b.kind, b.size, b.left]).toEqual([a.kind, a.size, a.left]);
    }
  });

  it("plays the same at any frame rate", () => {
    const at = (frame: number) => {
      let g = cast(5, water, false);
      // The button down for the second half of every 400 ms, after the bite.
      for (let ms = 0; ms < 20_000; ms += frame) g = step(g, Math.round(ms) % 400 >= 200, frame);
      return [g.phase, g.kind, g.pulls, g.taps, +g.fish.toFixed(2)];
    };
    expect(at(50)).toEqual(at(100));
    expect(at(STEP)).toEqual(at(50));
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

describe("The first catch", () => {
  const first = (seed: number, easy = false) => cast(seed, water, easy, undefined, true);
  const play = (g: Game, player: Player) => {
    for (let ms = 0; ms < 200_000 && g.phase !== "caught" && g.phase !== "missed"; ms += STEP) g = step(g, player(g, ms), STEP);
    return g;
  };

  it("has the issue's numbers", () => {
    expect(MODES.first).toEqual({ net: 0.45, window: 12_000, speed: 0.5, pull: 0.04, time: 60_000, miss: 0, pulls: 3, bites: ["minnow", "perch"] });
  });

  it("bites only minnow or perch, wants three pulls, and is used with Easy catch on too", () => {
    for (let seed = 0; seed < 200; seed++) {
      const g = first(seed, seed % 2 === 1);
      expect(["minnow", "perch"]).toContain(g.kind);
      expect([g.need, modeOf(g)]).toEqual([3, MODES.first]);
    }
  });

  it("loses no time for a missed tap, and a careful or a slow hand lands it", () => {
    let g = first(1);
    while (g.phase !== "bite") g = step(g, false, STEP);
    g = step(g, true, STEP);
    for (let i = 0; i < 60; i++) g = step(g, false, STEP);
    while (overNet(g)) g = step(g, false, STEP);
    const before = g.time;
    g = step(g, true, STEP);
    expect([g.last, before - g.time < 2 * STEP]).toEqual(["miss", true]);
    for (let seed = 0; seed < 50; seed++) for (const player of [careful, slow()]) expect(play(first(seed), player).phase).toBe("caught");
  });

  it("is over once the room shows a fish of mine landed", () => {
    const found = (by: string, sizeBy = by) => ({ by, at: 0, size: 10, sizeBy });
    const item = (by: string, size?: number) => ({ id: "x", kind: "perch", by, at: 0, ...(size ? { size } : {}) });
    expect(hasLanded({ found: {}, pantry: [] }, "me")).toBe(false);
    expect(hasLanded({ found: { pike: found("you"), carrot: { by: "me", at: 0 } }, pantry: [item("you", 9), item("me")] }, "me")).toBe(false);
    expect(hasLanded({ found: { pike: found("me") }, pantry: [] }, "me")).toBe(true);
    expect(hasLanded({ found: { pike: found("you", "me") }, pantry: [] }, "me")).toBe(true);
    expect(hasLanded({ found: {}, pantry: [item("me", 9)] }, "me")).toBe(true);
  });
});
