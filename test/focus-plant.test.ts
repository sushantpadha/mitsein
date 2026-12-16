import { describe, expect, it } from "vitest";
import { plantLabel, plantStage } from "../src/focus-plant";

describe("plantStage", () => {
  it("starts as a sprout and grows at 1, 5, 15, 40 and 100 hours", () => {
    expect(plantStage(0)).toBe(0);
    expect(plantStage(59)).toBe(0);
    expect(plantStage(60)).toBe(1);
    expect(plantStage(5 * 60)).toBe(2);
    expect(plantStage(15 * 60 - 1)).toBe(2);
    expect(plantStage(40 * 60)).toBe(4);
    expect(plantStage(100 * 60)).toBe(5);
    expect(plantStage(10_000 * 60)).toBe(5);
  });
  it("labels whole hours", () => {
    expect(plantLabel(125)).toBe("The Room's Focus Plant: 2h of Focus");
  });
});
