import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { callGap, caller, CALL_MAX_MS, CALL_MIN_MS, farmCalls, hearable, mineSound, newlyFed, othersSound, playSound, pitchOf, REPEAT_MS, YOUNG_PITCH } from "../src/farm/calls";
import { defaultSettings, OTHERS_GAIN, SOFT_GAIN, soundIds, soundLabels, soundPolicy, type SoundEvent, type SoundId } from "../src/sound-policy";

let recipes: typeof import("../src/sounds").recipes;
beforeAll(async () => {
  vi.stubGlobal("addEventListener", () => {});
  recipes = (await import("../src/sounds")).recipes;
});
afterEach(() => vi.useRealTimers());

const farm = ["hen", "cow", "sheep", "ball", "henEat", "cowEat", "sheepEat", "egg", "milk", "wool", "farmCalls"] as const;
const ev = (sound: SoundId, extra: Partial<SoundEvent> = {}): SoundEvent => ({ sound, by: "me", me: "me", myFocus: false, visible: true, ...extra });
const off = (...ids: SoundId[]) => ({ ...defaultSettings(), off: ids });
const peak = (id: SoundId) => {
  const voices = [...(recipes[id].tones ?? []), ...(recipes[id].noise ?? [])];
  return Math.max(...voices.map((a) => voices.reduce((sum, b) => sum + (b.at <= a.at && a.at < b.at + b.dur ? (b.gain ?? 0.5) : 0), 0)));
};

describe("Farm sound policy", () => {
  it("has a recipe and a Farm label for each", () => {
    for (const s of farm) expect(soundIds).toContain(s), expect(soundLabels[s]).toMatch(/^Farm: /), expect(recipes[s]).toBeDefined();
    expect(soundLabels.farmCalls).toBe("Farm: now and then a call");
  });
  it("is soft, but for eating: no louder than the kick, a little above the Plot sounds at most", () => {
    for (const s of farm.filter((s) => !s.endsWith("Eat"))) expect(peak(s), s).toBeLessThan(peak("kick")), expect(peak(s), s).toBeLessThanOrEqual(0.5);
  });
  it("follows each switch on its own, and the background calls apart from the species'", () => {
    const s = off("hen");
    expect(soundPolicy(ev("hen"), s).play).toBe(false);
    expect(soundPolicy(ev("farmCalls", { as: "hen" }), s).play).toBe(true);
    expect(soundPolicy(ev("farmCalls", { as: "hen" }), off("farmCalls")).play).toBe(false);
    expect(soundPolicy(ev("hen"), off("farmCalls")).play).toBe(true);
  });
  it("is silent in my Focus, while hidden and with Effects off", () => {
    for (const s of farm) {
      expect(soundPolicy(ev(s, { myFocus: true }), defaultSettings()).play).toBe(false);
      expect(soundPolicy(ev(s, { visible: false }), defaultSettings()).play).toBe(false);
      expect(soundPolicy(ev(s), { ...defaultSettings(), groups: { effects: false, music: true, ambience: true } }).play).toBe(false);
    }
  });
  it("is quieter for others, and quieter again in the background", () => {
    const own = soundPolicy(ev("cow"), defaultSettings()).volume;
    expect(soundPolicy(ev("cow", { by: "bob" }), defaultSettings()).volume).toBeCloseTo(own * OTHERS_GAIN);
    const call = soundPolicy(ev("farmCalls", { by: "", as: "cow", soft: true }), defaultSettings()).volume;
    expect(call).toBeCloseTo(own * OTHERS_GAIN * SOFT_GAIN);
    expect(call).toBeLessThan(soundPolicy(ev("cow", { by: "bob" }), defaultSettings()).volume);
  });
  it("calls young ones higher", () => {
    expect(pitchOf(false)).toBe(1);
    expect(pitchOf(true)).toBe(YOUNG_PITCH);
    expect(YOUNG_PITCH).toBeCloseTo(1.35);
  });
});

describe("Farm sounds, when", () => {
  it("does not repeat the same sound within 500 ms, and lets others through", () => {
    const heard: Record<string, number> = {};
    expect(hearable(heard, "bob", "hen", 1000)).toBe(true);
    expect(hearable(heard, "bob", "hen", 1000 + REPEAT_MS - 1)).toBe(false);
    expect(hearable(heard, "bob", "cow", 1100)).toBe(true);
    expect(hearable(heard, "cara", "hen", 1100)).toBe(true);
    expect(hearable(heard, "bob", "hen", 1000 + REPEAT_MS)).toBe(true);
  });
  it("is the animal's own call for a pet, higher when young, and the ball for a play", () => {
    expect(playSound("pet", { species: "sheep", young: false })).toEqual(["sheep", 1]);
    expect(playSound("pet", { species: "hen", young: true })).toEqual(["hen", YOUNG_PITCH]);
    expect(playSound("play", { species: "cow", young: true })).toEqual(["ball", 1]);
  });
  it("takes only a later day for a feeding, not a refused one being taken back", () => {
    expect(newlyFed({}, { fedOn: "2026-05-04" })).toBe(true);
    expect(newlyFed({ fedOn: "2026-05-04" }, { fedOn: "2026-05-05" })).toBe(true);
    expect(newlyFed({ fedOn: "2026-05-05" }, { fedOn: "2026-05-04" })).toBe(false);
    expect(newlyFed({ fedOn: "2026-05-05" }, {})).toBe(false);
    expect(newlyFed({ fedOn: "2026-05-05" }, { fedOn: "2026-05-05" })).toBe(false);
  });
  it("plays my feeding and collecting only when the client says it went through", () => {
    expect(mineSound("feed", "fed", "cow")).toBe("cowEat");
    expect(mineSound("feed", "done", "cow")).toBeUndefined();
    expect(mineSound("feed", "ready", "hen")).toBeUndefined();
    expect(mineSound("collect", "collected", "hen")).toBe("egg");
    expect(mineSound("collect", "collected", "cow")).toBe("milk");
    expect(mineSound("collect", "collected", "sheep")).toBe("wool");
    expect(mineSound("collect", "unready", "sheep")).toBeUndefined();
    expect(mineSound("collect", "full", "hen")).toBeUndefined();
  });
  it("plays only other Members' feeding and collecting from the view", () => {
    expect(othersSound("feed", "bob", "me", "hen")).toBe("henEat");
    expect(othersSound("collect", "bob", "me", "sheep")).toBe("wool");
    expect(othersSound("feed", "me", "me", "hen")).toBeUndefined();
    expect(othersSound("collect", "me", "me", "cow")).toBeUndefined();
    expect(othersSound("collect", undefined, "me", "cow")).toBeUndefined();
  });
});

describe("Farm background calls", () => {
  it("wait 20 to 60 s, and not the same every time", () => {
    expect(callGap(() => 0)).toBe(CALL_MIN_MS);
    expect(callGap(() => 0.999999)).toBeLessThanOrEqual(CALL_MAX_MS);
    const gaps = [0.1, 0.5, 0.9, 0.3].map((r) => callGap(() => r));
    for (const g of gaps) expect(g).toBeGreaterThanOrEqual(CALL_MIN_MS), expect(g).toBeLessThanOrEqual(CALL_MAX_MS);
    expect(new Set(gaps).size).toBe(gaps.length);
  });
  it("picks any animal", () => {
    const list = ["a", "b", "c"];
    expect(caller(list, () => 0)).toBe("a");
    expect(caller(list, () => 0.5)).toBe("b");
    expect(caller(list, () => 0.999999)).toBe("c");
    expect(caller([], () => 0.5)).toBeUndefined();
  });
  it("calls one at a time on uneven gaps, young ones higher, and stops", () => {
    vi.useFakeTimers();
    const rolls = [0.5, 0.9, 0, 0];
    const call = vi.fn();
    const c = farmCalls({ animals: () => [{ species: "cow", young: false }, { species: "hen", young: true }], call, random: () => rolls.shift() ?? 0.5 });
    c.start();
    c.start();
    vi.advanceTimersByTime(callGap(() => 0.5) - 1);
    expect(call).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(call).toHaveBeenCalledTimes(1);
    expect(call).toHaveBeenLastCalledWith("hen", YOUNG_PITCH);
    vi.advanceTimersByTime(CALL_MIN_MS);
    expect(call).toHaveBeenCalledTimes(2);
    expect(call).toHaveBeenLastCalledWith("cow", 1);
    c.stop();
    vi.advanceTimersByTime(CALL_MAX_MS * 3);
    expect(call).toHaveBeenCalledTimes(2);
    c.start();
    vi.advanceTimersByTime(CALL_MAX_MS);
    expect(call.mock.calls.length).toBeGreaterThan(2);
  });
  it("calls nothing when there are no animals yet, but keeps going", () => {
    vi.useFakeTimers();
    const call = vi.fn();
    farmCalls({ animals: () => [], call }).start();
    vi.advanceTimersByTime(CALL_MAX_MS * 2);
    expect(call).not.toHaveBeenCalled();
  });
});
