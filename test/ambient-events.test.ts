// The Room themes' occasional sounds: when they play and when they stop.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ambientEvents, ambientVariation, VARIATION } from "../src/ambient-events";
import { defaultSettings } from "../src/sound-policy";

describe("ambientVariation", () => {
  // A fixed sequence, so every draw is known: the ends, the middle and nearly 1.
  const draws = [0, 0.25, 0.5, 0.75, 0.999999];
  const fixed = (values: number[]) => {
    let i = 0;
    return () => values[i++ % values.length];
  };

  it("maps 0 and 1 to the ends of each range", () => {
    const low = ambientVariation(() => 0);
    expect(low.volume).toBeCloseTo(VARIATION.level[0]);
    expect(low.rate).toBeCloseTo(VARIATION.rate[0]);
    expect(low.pan).toBeCloseTo(-VARIATION.pan);
    const mid = ambientVariation(() => 0.5);
    expect(mid).toEqual({ volume: 0.9, rate: 1, pan: 0 });
  });

  it("stays inside its ranges, never louder than the Ambience volume", () => {
    const random = fixed(draws);
    const seen = draws.map(() => ambientVariation(random));
    for (const v of seen) {
      expect(v.volume).toBeGreaterThanOrEqual(0.8);
      expect(v.volume).toBeLessThanOrEqual(1);
      expect(v.rate).toBeGreaterThanOrEqual(0.97);
      expect(v.rate).toBeLessThanOrEqual(1.03);
      expect(Math.abs(v.pan)).toBeLessThanOrEqual(0.25);
    }
    // The draws differ, so visits differ.
    expect(new Set(seen.map((v) => v.volume)).size).toBeGreaterThan(1);
  });
});

describe("ambientEvents", () => {
  beforeAll(() => void vi.useFakeTimers());
  afterAll(() => void vi.useRealTimers());

  it("plays a theme's sounds at gaps, never one twice running", () => {
    const heard: string[] = [];
    const run = ambientEvents((name) => void heard.push(name));
    run("beach");
    vi.advanceTimersByTime(2999);
    expect(heard).toEqual([]);
    vi.advanceTimersByTime(4001);
    expect(heard.length).toBe(1);
    vi.advanceTimersByTime(19000);
    run("beach"); // every tick repeats the theme: not a change
    vi.advanceTimersByTime(600_000);
    expect(heard.length).toBeGreaterThan(10);
    expect(heard.every((name, i) => name.startsWith("beach-") && name !== heard[i - 1])).toBe(true);
    run();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cuts the clip and leaves no timer on another theme or none", () => {
    const cut = vi.fn();
    const run = ambientEvents(() => cut);
    run("office");
    vi.advanceTimersByTime(7000);
    run("court");
    expect(cut).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(7000);
    run("rooftop"); // it has its own visitors
    expect(cut).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("the Room's occasional sounds", () => {
  it("stop on mute, a hidden page and stop(), and resume", async () => {
    vi.useFakeTimers();
    let visibility = () => {};
    const page = { hidden: false };
    vi.stubGlobal("addEventListener", (type: string, fn: () => void) => type === "visibilitychange" && (visibility = fn));
    vi.stubGlobal("document", page);
    const { sounds } = await import("../src/sounds");
    sounds.ambience("office");
    expect(vi.getTimerCount()).toBe(1);
    sounds.toggleSound();
    expect(vi.getTimerCount()).toBe(0);
    sounds.toggleSound();
    expect(vi.getTimerCount()).toBe(1);
    page.hidden = true;
    visibility();
    expect(vi.getTimerCount()).toBe(0);
    page.hidden = false;
    visibility();
    expect(vi.getTimerCount()).toBe(1);
    sounds.set({ ...defaultSettings(), volume: 0 });
    expect(vi.getTimerCount()).toBe(0);
    sounds.set(defaultSettings());
    sounds.stop();
    expect(vi.getTimerCount()).toBe(0);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
});
