import { beforeAll, describe, expect, it, vi } from "vitest";
import { bitten } from "../src/dish-view";
import { defaultSettings, soundIds, soundLabels, soundPolicy, type SoundId } from "../src/sound-policy";

let recipes: typeof import("../src/sounds").recipes;
beforeAll(async () => {
  // sounds.ts listens for a first touch when it loads; there is no window here.
  vi.stubGlobal("addEventListener", () => {});
  recipes = (await import("../src/sounds")).recipes;
});

/** The most the voices can add up to at once, each at its peak for its whole length. Noise goes through a narrow filter, which leaves about 0.3 of it. */
const peak = (id: SoundId) => {
  const voices = [...(recipes[id].tones ?? []), ...(recipes[id].noise ?? []).map((n) => ({ ...n, gain: 0.3 * (n.gain ?? 0.5) }))];
  return Math.max(...voices.map((a) => voices.reduce((sum, b) => sum + (b.at <= a.at && a.at < b.at + b.dur ? (b.gain ?? 0.5) : 0), 0)));
};
const mine = ["pour", "fill", "cast", "bite", "reel", "slip", "catch", "splash", "eat", "henEat", "cowEat", "sheepEat"] as const;

describe("fishing, drink and eating sounds", () => {
  it("are clearer than before, and no louder than the loudest other effect", () => {
    const others = Math.max(...soundIds.filter((s) => !(mine as readonly SoundId[]).includes(s)).map(peak));
    for (const s of mine) expect(peak(s), s).toBeLessThanOrEqual(others);
    expect(peak("pour")).toBeGreaterThan(0.62);
    expect(peak("slip")).toBeGreaterThan(0.35);
  });
  it("has a named splash that follows the sound rules", () => {
    expect(recipes.splash.noise?.length).toBeGreaterThan(0);
    expect(soundLabels.splash).toBe("Fishing: splash");
    const ev = { sound: "splash", by: "me", me: "me", myFocus: false, visible: true } as const;
    expect(soundPolicy(ev, defaultSettings()).play).toBe(true);
    expect(soundPolicy({ ...ev, myFocus: true }, defaultSettings()).play).toBe(false);
    expect(soundPolicy({ ...ev, visible: false }, defaultSettings()).play).toBe(false);
    expect(soundPolicy(ev, { ...defaultSettings(), groups: { effects: false, music: true, ambience: true } }).play).toBe(false);
    expect(soundPolicy(ev, { ...defaultSettings(), off: ["splash"] }).play).toBe(false);
  });
});

describe("the page turn", () => {
  it("is a quiet rustle of noise, softer than any tone", () => {
    expect(recipes.pageTurn.tones ?? []).toEqual([]);
    expect(peak("pageTurn")).toBeLessThanOrEqual(0.15);
    expect(soundLabels.pageTurn).toBe("Book: page turn");
    const ev = { sound: "pageTurn", by: "me", me: "me", myFocus: false, visible: true } as const;
    expect(soundPolicy(ev, defaultSettings()).play).toBe(true);
  });
});

describe("a bite of a Dish", () => {
  it("is each bite less, the last one included, and not a Dish put down or swapped", () => {
    const dish = (bites: number, id = "a") => ({ id, bites });
    expect(bitten(dish(3), dish(2))).toBe(true);
    expect(bitten(dish(1), undefined)).toBe(true);
    expect(bitten(dish(2), dish(2))).toBe(false);
    expect(bitten(undefined, dish(3))).toBe(false);
    expect(bitten(undefined, undefined)).toBe(false);
  });
});
