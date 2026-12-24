import { describe, expect, it } from "vitest";
import { bedPlays, defaultSettings, OTHERS_GAIN, soundPolicy, timerSound, WEATHER_GAIN, weatherSound, type SoundEvent } from "../src/sound-policy";
import type { Timer } from "../src/timers";

const ev = (o: Partial<SoundEvent> = {}): SoundEvent => ({ sound: "sip", by: "me", me: "me", myFocus: false, visible: true, ...o });
const settings = defaultSettings;

describe("sound policy", () => {
  it("plays my own sounds at the master volume, centred", () => {
    expect(soundPolicy(ev(), settings())).toEqual({ play: true, volume: 0.3, pan: 0 });
  });
  it("plays others quieter and panned by where they are", () => {
    const left = soundPolicy(ev({ by: "bob", at: 0.1 }), settings());
    const right = soundPolicy(ev({ by: "bob", at: 0.9 }), settings());
    expect(left.volume).toBeCloseTo(0.3 * OTHERS_GAIN);
    expect(left.pan).toBeLessThan(0);
    expect(right.pan).toBeGreaterThan(0);
  });
  it("is silent while the tab is hidden", () => {
    expect(soundPolicy(ev({ visible: false }), settings()).play).toBe(false);
  });
  it("in my Focus lets only my own timer ring", () => {
    const f = (o: Partial<SoundEvent>) => soundPolicy(ev({ myFocus: true, ...o }), settings()).play;
    expect(f({ sound: "focusEnd" })).toBe(true);
    expect(f({ sound: "focusEnd", by: "bob" })).toBe(false);
    expect(f({ sound: "sip" })).toBe(false);
    expect(f({ sound: "chat", by: "bob" })).toBe(false);
  });
  it("never plays my own Me-tab Actions", () => {
    expect(soundPolicy(ev({ viaMeTab: true }), settings()).play).toBe(false);
  });
  it("respects a switched-off effect and group", () => {
    expect(soundPolicy(ev(), { ...settings(), off: ["sip"] }).play).toBe(false);
    expect(soundPolicy(ev({ sound: "pour" }), { ...settings(), off: ["sip"] }).play).toBe(true);
    expect(soundPolicy(ev(), { ...settings(), groups: { effects: false, music: true, ambient: true } }).play).toBe(false);
    expect(soundPolicy(ev(), { ...settings(), groups: { effects: true, music: false, ambient: false } }).play).toBe(true);
  });
  it("is silent at zero volume", () => {
    expect(soundPolicy(ev(), { ...settings(), volume: 0 }).play).toBe(false);
  });
  it("plays the Kiss and Hug end sounds for others at the lower volume, with their own switch", () => {
    for (const sound of ["kissEnd", "hugEnd"] as const) {
      expect(soundPolicy(ev({ sound, by: "bob" }), settings()).volume).toBeCloseTo(0.3 * OTHERS_GAIN);
      expect(soundPolicy(ev({ sound, by: "bob", myFocus: true }), settings()).play).toBe(false);
      expect(soundPolicy(ev({ sound, by: "bob", visible: false }), settings()).play).toBe(false);
      expect(soundPolicy(ev({ sound, by: "bob" }), { ...settings(), off: [sound] }).play).toBe(false);
      expect(soundPolicy(ev({ sound: "kiss", by: "bob" }), { ...settings(), off: [sound] }).play).toBe(true);
    }
  });
});

const t = (phase: Timer["phase"], endsAt?: number, leftMs = 0): Timer => ({ phase, endsAt, leftMs, focusMin: 25, breakMin: 5 });
describe("timer sounds", () => {
  it("names each phase change", () => {
    expect(timerSound(t("none"), t("focus", 100, 50), 0)).toBe("focusStart");
    expect(timerSound(t("none"), t("break", 100, 50), 0)).toBe("breakStart");
    expect(timerSound(t("break", 100, 1), t("none"), 100)).toBe("breakEnd");
    expect(timerSound(t("focus", 100, 1), t("none"), 100)).toBe("focusEnd");
  });
  it("a Focus rolling into its Break is a Focus end; ending it early is a Break start", () => {
    expect(timerSound(t("focus", 100, 1), t("break", 400, 300), 100)).toBe("focusEnd");
    expect(timerSound(t("focus", 100, 50), t("break", 400, 300), 50)).toBe("breakStart");
  });
  it("a restart is a start, and a plain tick is silent", () => {
    expect(timerSound(t("focus", 100, 10), t("focus", 500, 400), 90)).toBe("focusStart");
    expect(timerSound(t("focus", 100, 10), t("focus", 100, 9), 91)).toBeNull();
  });
});

describe("music and ambient", () => {
  it("play only in my Focus, with their toggle on and the volume up", () => {
    const s = defaultSettings();
    expect(bedPlays("music", s, true)).toBe(true);
    expect(bedPlays("music", s, false)).toBe(false);
    expect(bedPlays("ambient", { ...s, groups: { ...s.groups, ambient: false } }, true)).toBe(false);
    expect(bedPlays("music", { ...s, volume: 0 }, true)).toBe(false);
  });
  it("the play and pause buttons beat the timer", () => {
    const s = settings();
    expect(bedPlays("music", s, false, false, true)).toBe(true);
    expect(bedPlays("music", s, true, false, false)).toBe(false);
    expect(bedPlays("music", s, false, true, false)).toBe(false);
    // Pause silences the Focus loop too, and play doesn't start it outside a Focus.
    expect(bedPlays("ambient", s, true, false, false)).toBe(false);
    expect(bedPlays("ambient", s, false, false, true)).toBe(false);
  });
});

describe("weather sound", () => {
  it("is heard for rain and wind, quietly, and not for the rest", () => {
    expect(weatherSound("rain", settings(), false, true)).toEqual({ loop: "rain", volume: 0.3 * WEATHER_GAIN });
    expect(weatherSound("wind", settings(), false, true)?.loop).toBe("wind");
    for (const w of ["clear", "cloudy", "snow"] as const) expect(weatherSound(w, settings(), false, true)).toBeNull();
  });
  it("stops in my Focus, while hidden, and when switched off", () => {
    expect(weatherSound("rain", settings(), true, true)).toBeNull();
    expect(weatherSound("rain", settings(), false, false)).toBeNull();
    expect(weatherSound("rain", { ...settings(), off: ["weather"] }, false, true)).toBeNull();
    expect(weatherSound("rain", { ...settings(), groups: { ...settings().groups, effects: false } }, false, true)).toBeNull();
    expect(weatherSound("rain", { ...settings(), volume: 0 }, false, true)).toBeNull();
  });
});
