// The Room themes' occasional sounds: when they play and when they stop.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ambientEvents } from "../src/ambient-events";
import { defaultSettings } from "../src/sound-policy";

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
