import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { roomFloor } from "../src/places";
import { across, footfall, frames, STEP_FRAMES } from "../src/physical-walk";
import { nextTo, wayOut } from "../src/ways";
import { WALK_STEP } from "../src/motion";
import type { SceneId } from "../src/layout-registry";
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

  it("are on grass in the Garden and at the Farm", () => {
    expect(footfall(0, a, b, "room")).toBe("floor");
    expect(footfall(0, a, b, "garden")).toBe("grass");
    expect(footfall(0, a, b, "farm")).toBe("grass");
  });

  /** Every footstep of a walk between two scenes, from one porch to the other, as the scene plays it. */
  function heard(from: SceneId, to: SceneId) {
    const start = wayOut(from, nextTo(from, to)).porch, end = wayOut(to, nextTo(to, from)).porch;
    let scene = from, pos = start;
    return frames(across({ at: start, scene: from }, { at: end, scene: to }, roomFloor(2, "lofi")), WALK_STEP).flatMap((f, n) => {
      if (f.scene) scene = f.scene;
      const on = footfall(n, pos, f, scene);
      pos = f;
      return on ? [`${scene} ${on}`] : [];
    });
  }
  it("cover the Farm Gate, and the walk from the Room to the Farm and back", () => {
    expect(new Set(heard("garden", "farm"))).toEqual(new Set(["garden grass", "farm grass"]));
    expect([...new Set(heard("room", "farm"))]).toEqual(["room floor", "garden grass", "farm grass"]);
    expect([...new Set(heard("farm", "room"))]).toEqual(["farm grass", "garden grass", "room floor"]);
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
