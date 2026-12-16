import { describe, expect, it } from "vitest";
import { nextRadioTrack, radioFor } from "../src/radio";
import type { Timer } from "../src/timers";
import { RADIO_TRACKS, trackLabel } from "../src/radio";

const onBreak = (endsAt: number): Timer => ({ phase: "break", endsAt, leftMs: 1, focusMin: 25, breakMin: 5 });

describe("radioFor", () => {
  it("is silent off a Radio Break", () => {
    expect(radioFor({ timer: onBreak(9), activity: "couch" }, undefined)).toBeNull();
    expect(radioFor({ timer: { ...onBreak(9), phase: "focus" }, activity: "radio" }, undefined)).toBeNull();
  });
  it("plays the Room's pick for my Break, else the first track", () => {
    const radio = { track: 3, by: "a", at: 100, endsAt: 9 };
    expect(radioFor({ timer: onBreak(9), activity: "radio" }, radio)).toEqual({ track: 3, at: 100 });
    expect(radioFor({ timer: onBreak(8), activity: "radio" }, radio)).toEqual({ track: 0 });
    expect(radioFor({ timer: onBreak(9), activity: "radio" }, undefined)).toEqual({ track: 0 });
  });
});

describe("nextRadioTrack", () => {
  it("wraps round every track", () => {
    expect(nextRadioTrack(0)).toBe(1);
    expect(nextRadioTrack(RADIO_TRACKS - 1)).toBe(0);
  });
});

describe("trackLabel", () => {
  it("names a track from its file", () => {
    expect(trackLabel(0)).toBe("Late tea");
    expect(trackLabel(4)).toBe("Last train");
  });
});
