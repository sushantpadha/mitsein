import { describe, expect, it } from "vitest";
import { fitScale } from "../src/room-scene";
import { ROOM_H, ROOM_W } from "../src/desk-layout";

describe("fitScale", () => {
  it("is a whole number on a wide stage", () => {
    expect(fitScale(1000, 900)).toBe(Math.floor(Math.min(1000 / ROOM_W, 900 / ROOM_H)));
    expect(fitScale(1000, 900)).toBe(5);
    expect(fitScale(ROOM_W * 3 + 100, 2000)).toBe(3);
  });

  it("fills the width on a narrow stage, capped by height", () => {
    expect(fitScale(390, 1000)).toBeCloseTo(390 / ROOM_W);
    expect(fitScale(390, 200)).toBeCloseTo(200 / ROOM_H);
  });

  it("never drops below 1", () => {
    expect(fitScale(100, 100)).toBe(1);
  });
});
