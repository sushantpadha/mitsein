import { describe, expect, it } from "vitest";
import { defaultSettings, musicPlays, OTHERS_GAIN, soundPolicy, timerSound, type SoundEvent } from "../src/sound-policy";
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
    expect(soundPolicy(ev(), { ...settings(), groups: { effects: false, music: true, ambience: true } }).play).toBe(false);
    expect(soundPolicy(ev(), { ...settings(), groups: { effects: true, music: false, ambience: true } }).play).toBe(true);
  });
  it("is silent at zero volume", () => {
    const s = settings();
    expect(soundPolicy(ev(), { ...s, groupVolumes: { ...s.groupVolumes, effects: 0 } }).play).toBe(false);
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

describe("music", () => {
  it("plays in my Focus or on my Radio Break, with its toggle on and the volume up", () => {
    const s = defaultSettings();
    expect(musicPlays(s, true)).toBe(true);
    expect(musicPlays(s, false)).toBe(false);
    expect(musicPlays(s, false, true)).toBe(true);
    expect(musicPlays({ ...s, groups: { ...s.groups, music: false } }, true)).toBe(false);
    expect(musicPlays({ ...s, groupVolumes: { ...s.groupVolumes, music: 0 } }, true)).toBe(false);
  });
  it("the play and pause buttons beat the timer", () => {
    const s = settings();
    expect(musicPlays(s, false, false, true)).toBe(true);
    expect(musicPlays(s, true, false, false)).toBe(false);
    expect(musicPlays(s, false, true, false)).toBe(false);
  });
});
