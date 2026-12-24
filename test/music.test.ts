// The music button's states, and the audio element that drives them.
import { beforeAll, describe, expect, it, vi } from "vitest";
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
});
