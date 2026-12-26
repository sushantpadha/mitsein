import { describe, expect, it } from "vitest";
import { FRESH_TOWER } from "../src/room-client";
import { canPull, finalRisk, myTurn, greenHalf, pull, pullRisk, stack, zoneAt } from "../src/tower";

describe("Tower rules (pure)", () => {
  it("a block comes out only below the top two layers, and never a layer's last block", () => {
    expect(canPull(FRESH_TOWER, 0, 1)).toBe(true);
    expect(canPull(FRESH_TOWER, 15, 0)).toBe(true);
    expect(canPull(FRESH_TOWER, 16, 0)).toBe(false);
    expect(canPull(FRESH_TOWER, 17, 0)).toBe(false);
    expect(canPull("277", 0, 1)).toBe(false);
    expect(canPull("677", 0, 2)).toBe(false);
  });

  it("stacks on top left to right, then starts a new layer", () => {
    expect(stack("77")).toBe("774");
    expect(stack("774")).toBe("776");
    expect(stack("776")).toBe("777");
  });

  it("a lone side block is far riskier than a lone middle", () => {
    const side = pullRisk("67777", 0, 1); // leaves only the left block
    const middle = pullRisk("77777", 0, 0); // leaves middle and right
    const lone = pullRisk("57777", 0, 0); // L+R → only right
    expect(lone).toBeGreaterThan(0.4);
    expect(middle).toBeLessThan(0.1);
    expect(side).toBeGreaterThan(0.4);
  });

  it("the meter's green zone cuts the risk and red raises it", () => {
    expect(finalRisk(0.2, "green")).toBeLessThan(0.2);
    expect(finalRisk(0.2, "red")).toBeGreaterThan(0.2);
    expect(zoneAt(0.5, 0.1, 18)).toBe("green");
    expect(zoneAt(0, 0.1, 18)).toBe("red");
  });

  it("the green zone narrows as the Tower grows, and never closes", () => {
    expect(greenHalf(0.02, 18)).toBeCloseTo(0.156);
    expect(greenHalf(0.02, 22)).toBeCloseTo(0.108);
    expect(zoneAt(0.6, 0.02, 18)).toBe("green");
    expect(zoneAt(0.6, 0.02, 26)).toBe("amber");
    expect(greenHalf(0.9, 60)).toBe(0.03);
  });

  it("has a wider green zone on Easy mode", () => {
    expect(greenHalf(0.02, 18, true)).toBeGreaterThan(greenHalf(0.02, 18));
    expect(greenHalf(0.9, 60, true)).toBeGreaterThan(greenHalf(0.9, 60));
    expect(zoneAt(0.7, 0.02, 18)).toBe("amber");
    expect(zoneAt(0.7, 0.02, 18, true)).toBe("green");
  });

  it("falls when the roll is under the risk, and moves the block to the top either way", () => {
    const held = pull(FRESH_TOWER, 3, 1, 0.99, "amber");
    expect(held.fell).toBe(false);
    expect(held.layers).toBe("7775" + "7".repeat(14) + "4");
    expect(pull(FRESH_TOWER, 3, 1, 0, "amber").fell).toBe(true);
    expect(() => pull(FRESH_TOWER, 17, 1, 0.5, "green")).toThrow();
  });

  it("with another Tower player, no one pulls twice in a row", () => {
    expect(myTurn("me", "me", true)).toBe(false);
    expect(myTurn("you", "me", true)).toBe(true);
    expect(myTurn("me", "me", false)).toBe(true);
  });
});
