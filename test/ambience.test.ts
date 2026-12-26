// The scenes' ambience (#111): what the tuning schedules, and what the player sounds.
import { existsSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ambiencePlayer } from "../src/ambience";
import { ambienceEnv, bedLevels, nextEffect, played, type Env } from "../src/ambience-schedule";
import { TUNING } from "../src/content/ambience";

const day: Env = { time: "day", weather: "clear", cooking: false, forenoon: false };
const heard = (scene: string, env: Env, t = 0) =>
  bedLevels(TUNING.scenes[scene], env, t).filter((b) => b.level > 0.01).map((b) => `${b.layer.name} ${+b.level.toFixed(2)}`);

describe("the tuning", () => {
  it("names only files that are there", () => {
    for (const s of Object.values(TUNING.scenes))
      for (const { file } of [...(s.bed ?? []), ...(s.alternate?.layers ?? []), ...s.effects]) expect(existsSync(`public/audio/${file}.ogg`), file).toBe(true);
  });

  it("picks the Garden's bed by time, weather and cooking", () => {
    expect(heard("garden", day)).toEqual(["garden-day-A 1", "garden-pond-B 0.5"]);
    expect(heard("garden", { time: "night", weather: "rain", cooking: true, forenoon: false })).toEqual(["garden-night-A 0.3", "garden-rain-B 1", "garden-fire-B 0.8"]);
    expect(heard("garden", { ...day, weather: "wind" })).toEqual(["garden-day-A 0.6", "garden-wind-A 0.9"]);
  });

  it("has Lo-fi's two loops take turns", () => {
    expect(heard("lofi", day)).toEqual(["lofi-bed-rain-C 1"]);
    expect(heard("lofi", day, 162.5)).toEqual(["lofi-bed-rain-C 0.71", "lofi-bed-city-B 0.71"]);
    expect(heard("lofi", day, 200)).toEqual(["lofi-bed-city-B 1"]);
  });

  it("keeps effects to their conditions and apart", () => {
    const farm = TUNING.scenes.farm;
    const night: Env = { ...day, time: "night" };
    expect(Object.keys(nextEffect(farm, night, {}, 0, 0, Math.random).due)).toEqual(["farm-sheep-B", "farm-cow-A", "farm-creak-B"]);
    const n = nextEffect(farm, day, {}, 0, 500, () => 0);
    expect(n.at).toBe(500);
    expect(played(n.due, n.effect!, day, 500, () => 0)[n.effect!.name]).toBeGreaterThan(500);
  });

  it("reads the conditions off the Room", () => {
    expect(ambienceEnv({ light: "dawn", weather: "wind" }, 0, false)).toEqual({ time: "morning", weather: "wind", cooking: false, forenoon: true });
    expect(ambienceEnv({ light: "dusk", weather: "snow" }, 0, true)).toEqual({ time: "night", weather: "snow", cooking: true, forenoon: false });
  });

  it("has the rooster crow from dawn until noon", () => {
    const at = (h: number) => ambienceEnv({ weather: "clear" }, new Date(2026, 0, 1, h).getTime(), false);
    const crows = (h: number) => "farm-rooster-B" in nextEffect(TUNING.scenes.farm, at(h), {}, 0, 0, Math.random).due;
    expect([4, 5, 11, 12, 19].map(crows)).toEqual([false, true, true, false, false]);
  });

  it("silences the pond and wildlife in snow", () => {
    const snow: Env = { ...day, weather: "snow" };
    expect(heard("garden", snow)).toEqual(["garden-day-A 1"]);
    expect(Object.keys(nextEffect(TUNING.scenes.garden, snow, {}, 0, 0, Math.random).due)).toEqual([]);
  });
});

describe("the player", () => {
  const started: { file: string; stopped: boolean }[] = [];
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {} });
  const node = () => ({ gain: param(), pan: param(), to: undefined as any, connect(to: any) { return (this.to = to); }, disconnect() { this.to = undefined; } });
  const c = {
    state: "running",
    currentTime: 0,
    destination: {},
    createGain: node,
    createStereoPanner: node,
    createBufferSource() {
      const s = { ...node(), buffer: undefined as any, playbackRate: param(), loop: false, stopped: false, file: "", start: () => void ((s.file = s.buffer.file), started.push(s)), stop: () => void (s.stopped = true) };
      return s;
    },
    decodeAudioData: async (file: string) => ({ file, duration: 1 }),
  };
  const sounding = () => started.filter((s) => !s.stopped).map((s) => s.file);
  /** Whether a source is still wired to the speakers, fading or not. */
  const wired = (n: any): boolean => n === c.destination || (!!n && wired(n.to));
  const page = { hidden: false };
  const make = () => ambiencePlayer({ context: () => c as unknown as AudioContext, url: (f) => f, volume: () => 0.3, random: () => 0 });
  const wait = async (seconds: number) => {
    for (let i = 0; i < seconds * 2; i++) {
      c.currentTime += 0.5;
      await vi.advanceTimersByTimeAsync(500);
    }
  };
  beforeEach(() => {
    vi.useFakeTimers();
    started.length = 0;
    page.hidden = false;
    vi.stubGlobal("document", page);
    vi.stubGlobal("fetch", async (file: string) => ({ arrayBuffer: async () => file }));
  });
  afterEach(() => (vi.unstubAllGlobals(), vi.useRealTimers()));

  it("loops the bed, swaps it with the scene and mutes at once", async () => {
    const player = make();
    player.play("office", day);
    await wait(1);
    expect(sounding()).toContain("office-bed-B");
    player.play("beach", day);
    await wait(1);
    expect(sounding()).toContain("beach-bed-C");
    expect(sounding()).not.toContain("office-bed-B");
    player.play("rooftop", day); // it has its own visitors
    expect(sounding()).toEqual([]);
    player.play("farm", day);
    await wait(1);
    player.mute();
    expect(sounding()).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cuts a scene that is still fading out on mute", async () => {
    const player = make();
    player.play("office", day);
    await wait(1);
    player.play("garden", day);
    const office = started.filter((s) => s.file.startsWith("office"));
    expect(office.some(wired)).toBe(true);
    player.mute();
    expect(office.some(wired)).toBe(false);
  });

  it("plays effects, none in a hidden tab, where the bed plays on", async () => {
    const player = make();
    player.play("beach", day);
    await wait(120);
    expect(started.map((s) => s.file)).toContain("beach-wave");
    page.hidden = true;
    player.play("beach", day);
    const before = started.length;
    await wait(300);
    expect(started.length).toBe(before);
    expect(sounding()).toContain("beach-bed-C");
    player.mute();
  });
});
