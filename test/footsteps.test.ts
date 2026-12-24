import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { footfall, STEP_FRAMES } from "../src/physical-walk";
import { defaultSettings, soundPolicy, SOFT_GAIN, type SoundEvent } from "../src/sound-policy";

const a = { x: 10, y: 50 }, b = { x: 12, y: 50 };

describe("footsteps", () => {
  it("fall once each bob of the walk animation", () => {
    const css = readFileSync("src/style.css", "utf8");
    const bob = Number(/\.pose-walk \.character \{ animation: idle ([\d.]+)s/.exec(css)![1]);
    expect(STEP_FRAMES * 60).toBe(bob * 1000);
    const steps = Array.from({ length: 11 }, (_, n) => footfall(n, a, b, "room"));
    expect(steps.flatMap((s, n) => (s ? [n] : []))).toEqual([0, 5, 10]);
  });

  it("are on grass in the Garden", () => {
    expect(footfall(0, a, b, "room")).toBe("floor");
    expect(footfall(0, a, b, "garden")).toBe("grass");
  });

  it("don't fall while standing or fading at a Door", () => {
    expect(footfall(0, a, a, "room")).toBeNull();
    expect(footfall(0, a, { ...b, fade: true }, "room")).toBeNull();
  });

  it("are softer on grass and follow the sound rules", () => {
    const e: SoundEvent = { sound: "footsteps", by: "me", me: "me", myFocus: false, visible: true };
    const s = defaultSettings();
    expect(soundPolicy({ ...e, soft: true }, s).volume).toBe(soundPolicy(e, s).volume * SOFT_GAIN);
    expect(soundPolicy({ ...e, myFocus: true }, s).play).toBe(false);
    expect(soundPolicy({ ...e, visible: false }, s).play).toBe(false);
    expect(soundPolicy(e, { ...s, off: ["footsteps"] }).play).toBe(false);
  });
});
