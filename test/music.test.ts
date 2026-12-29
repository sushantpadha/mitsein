// The music button's states, and the audio element that drives them.
import { beforeAll, describe, expect, it, vi } from "vitest";
import { defaultSettings } from "../src/sound-policy";
import { musicState } from "../src/sound-policy";

describe("musicState", () => {
  const m = (o = {}) => ({ sounding: false, failed: false, blocked: false, ...o });
  it("is off, loading, playing or failed", () => {
    expect(musicState(false, m({ failed: true }))).toBe("off");
    expect(musicState(true, m())).toBe("loading");
    expect(musicState(true, m({ sounding: true }))).toBe("playing");
    expect(musicState(true, m({ failed: true }))).toBe("failed");
  });
  it("is off, not loading or failed, while the browser wants a tap", () => {
    expect(musicState(true, m({ blocked: true }))).toBe("off");
  });
});

/** Just enough of an audio element: play() resolves or rejects as `refuse` says. */
class FakeAudio extends EventTarget {
  static made: FakeAudio[] = [];
  static refuse: string | null = null;
  src = "";
  paused = true;
  readyState = 0;
  error: object | null = null;
  duration = NaN;
  plays = 0;
  loads = 0;
  constructor() {
    super();
    FakeAudio.made.push(this);
  }
  play() {
    this.plays++;
    if (FakeAudio.refuse) return Promise.reject(Object.assign(new Error(), { name: FakeAudio.refuse }));
    this.paused = false;
    this.emit("play");
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
    this.emit("pause");
  }
  load() {
    this.loads++;
    this.paused = true;
    this.error = null;
    this.readyState = 0;
  }
  removeAttribute() {
    this.src = "";
  }
  emit(type: string, readyState = this.readyState) {
    this.readyState = readyState;
    this.dispatchEvent(new Event(type));
  }
}

describe("the music's state", () => {
  let sounds: typeof import("../src/sounds").sounds;
  const el = () => FakeAudio.made[0];
  const settle = () => new Promise((r) => setTimeout(r));
  beforeAll(async () => {
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("Audio", FakeAudio);
    vi.stubGlobal("location", { href: "http://localhost/" });
    ({ sounds } = await import("../src/sounds"));
  });

  it("loads from the press until sound starts, and again when it runs dry", () => {
    expect(sounds.state()).toBe("off");
    sounds.play();
    expect(sounds.state()).toBe("loading");
    el().emit("playing", 4);
    expect(sounds.state()).toBe("playing");
    el().emit("stalled");
    expect(sounds.state()).toBe("playing");
    el().emit("waiting", 2);
    expect(sounds.state()).toBe("loading");
    sounds.pause();
    expect(sounds.state()).toBe("off");
  });

  it("waits for a press after a failure, then reloads", () => {
    sounds.play();
    el().error = {};
    el().emit("error", 0);
    expect(sounds.state()).toBe("failed");
    const { plays, loads } = el();
    sounds.focus(false);
    sounds.focus(false);
    expect(el().plays).toBe(plays);
    sounds.play();
    expect([el().loads, el().plays, sounds.state()]).toEqual([loads + 1, plays + 1, "loading"]);
  });

  it("forgets a failure on another track and on stop", () => {
    const fail = () => ((el().error = {}), el().emit("error", 0));
    fail();
    el().error = null;
    el().paused = true;
    sounds.nextTrack();
    expect(sounds.state()).toBe("loading");
    fail();
    sounds.stop();
    expect(sounds.state()).toBe("off");
    sounds.focus(true);
    expect(sounds.state()).toBe("loading");
    sounds.stop();
  });

  it("ignores a late event from the old source", () => {
    sounds.play();
    el().paused = true;
    el().readyState = 0;
    sounds.nextTrack();
    el().emit("playing");
    el().emit("error");
    expect(sounds.state()).toBe("loading");
    sounds.stop();
  });

  it("is off, not failed, when the browser or a pause refuses play()", async () => {
    FakeAudio.refuse = "NotAllowedError";
    sounds.focus(true);
    await settle();
    expect(sounds.state()).toBe("off");
    FakeAudio.refuse = "AbortError";
    sounds.play();
    await settle();
    expect(sounds.state()).toBe("loading");
    FakeAudio.refuse = "NotSupportedError";
    sounds.focus(true);
    await settle();
    expect(sounds.state()).toBe("failed");
    FakeAudio.refuse = null;
    sounds.stop();
  });

  it("turns on at each Focus start and off at each end, after any press", () => {
    sounds.pause();
    sounds.focus(true);
    expect(sounds.playing()).toBe(true);
    sounds.pause();
    expect(sounds.playing()).toBe(false);
    sounds.focus(true); // every tick repeats the value: not a change
    expect(sounds.playing()).toBe(false);
    sounds.play();
    sounds.focus(false);
    expect(sounds.playing()).toBe(false);
    sounds.focus(true);
    expect(sounds.playing()).toBe(true);
    sounds.focus(false);
    sounds.stop();
  });

  it("keeps a play pressed on a Break, and a Radio Break that starts as the Focus ends", () => {
    sounds.play();
    sounds.focus(false);
    sounds.focus(false);
    expect(sounds.playing()).toBe(true);
    sounds.stop();
    sounds.focus(true);
    sounds.pause();
    sounds.focus(false);
    sounds.radio({ track: 1 });
    expect(sounds.playing()).toBe(true);
    expect(sounds.track()).toBe(1);
    sounds.pause();
    expect(sounds.playing()).toBe(false);
    sounds.stop();
  });

  it("starts nothing by itself with Music off in Settings", () => {
    sounds.set({ ...defaultSettings(), groups: { effects: true, music: false, ambience: true } });
    sounds.focus(true);
    sounds.radio({ track: 0 });
    expect(sounds.playing()).toBe(false);
    sounds.stop();
    sounds.set(defaultSettings());
  });
  it("has a sound button that a Break turns back on, apart from the music", () => {
    sounds.ambience("beach");
    sounds.play();
    sounds.toggleSound();
    expect(sounds.soundOn()).toBe(false);
    expect(sounds.playing()).toBe(true);
    sounds.rest(true);
    expect(sounds.soundOn()).toBe(true);
    sounds.toggleSound();
    sounds.rest(true); // still the same Break
    expect(sounds.soundOn()).toBe(false);
    sounds.stop();
  });
});

describe("saved settings", () => {
  it("keeps saved sound settings and ignores retired ambient settings", async () => {
    vi.resetModules();
    const saved = { volume: 0.7, groups: { effects: false, music: true, ambient: false }, off: ["sip", "weather", "nope"] };
    vi.stubGlobal("localStorage", { getItem: () => JSON.stringify(saved), setItem: () => {} });
    const { sounds: fresh } = await import("../src/sounds");
    expect(fresh.settings()).toEqual({
      groups: { effects: false, music: true, ambience: true },
      groupVolumes: { effects: 0.7, music: 0.7, ambience: 0.7 },
      off: ["sip"],
    });
    vi.unstubAllGlobals();
  });

  it("seeds channel volumes from legacy master volume, keeping 0 silent", async () => {
    vi.resetModules();
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("localStorage", { getItem: () => JSON.stringify({ volume: 0 }), setItem: () => {} });
    const { sounds: fresh } = await import("../src/sounds");
    expect(fresh.settings().groupVolumes).toEqual({ effects: 0, music: 0, ambience: 0 });
    vi.unstubAllGlobals();
  });

  it("lets saved groupVolumes win over legacy master volume, including 0", async () => {
    vi.resetModules();
    vi.stubGlobal("addEventListener", () => {});
    const saved = { volume: 0.8, groupVolumes: { effects: 0, music: 0.25 } };
    vi.stubGlobal("localStorage", { getItem: () => JSON.stringify(saved), setItem: () => {} });
    const { sounds: fresh } = await import("../src/sounds");
    expect(fresh.settings().groupVolumes).toEqual({ effects: 0, music: 0.25, ambience: 0.8 });
    vi.unstubAllGlobals();
  });
});
