import { describe, expect, it } from "vitest";
import { inSweetSpot, meterAt, moveCell, resolveKick, TUNING } from "../src/shootout/kick";

const { sweet } = TUNING;
const mid = Math.round((sweet.from + sweet.to) / 2);

describe("the power meter", () => {
  it("sweeps up to 100 and back down, over and over", () => {
    expect(meterAt(0)).toBe(0);
    expect(meterAt(TUNING.meterMs / 2)).toBe(50);
    expect(meterAt(TUNING.meterMs)).toBe(100);
    expect(meterAt(TUNING.meterMs * 1.5)).toBe(50);
    expect(meterAt(TUNING.meterMs * 2)).toBe(0);
    expect(meterAt(TUNING.meterMs * 2 + 1)).toBeGreaterThanOrEqual(0);
  });
  it("starts easy: the sweet spot is wide, and takes a good while to cross", () => {
    expect(sweet.to - sweet.from).toBeGreaterThanOrEqual(30);
    expect(TUNING.meterMs).toBeGreaterThanOrEqual(2000);
    expect(inSweetSpot(mid)).toBe(true);
    expect(inSweetSpot(sweet.to + 1)).toBe(false);
    expect(inSweetSpot(sweet.from - 1)).toBe(false);
  });
});

describe("a kick against a dive", () => {
  it("scores when the keeper guesses another cell", () => {
    expect(resolveKick({ col: 0, row: 0, power: mid }, { col: 2, row: 1 })).toBe("goal");
    expect(resolveKick({ col: 0, row: 0, power: mid }, { col: 1, row: 0 })).toBe("goal");
    // The same column, the other height, is a different cell.
    expect(resolveKick({ col: 1, row: 1, power: mid }, { col: 1, row: 0 })).toBe("goal");
  });
  it("is saved by a dive to the same cell", () => {
    expect(resolveKick({ col: 2, row: 1, power: mid }, { col: 2, row: 1 })).toBe("saved");
  });
  it("goes over the bar with too much power, whatever the keeper does", () => {
    expect(resolveKick({ col: 0, row: 0, power: sweet.to + 1 }, { col: 2, row: 1 })).toBe("over");
    expect(resolveKick({ col: 0, row: 0, power: 100 }, { col: 0, row: 0 })).toBe("over");
  });
  it("is easier to reach when soft", () => {
    expect(TUNING.softReach).toBeGreaterThan(0);
    expect(resolveKick({ col: 1, row: 0, power: sweet.from - 1 }, { col: 0, row: 0 })).toBe("saved");
    expect(resolveKick({ col: 0, row: 0, power: sweet.from - 1 }, { col: 2, row: 0 })).toBe("goal");
    expect(resolveKick({ col: 1, row: 0, power: sweet.from }, { col: 0, row: 0 })).toBe(TUNING.keeperReach >= 1 ? "saved" : "goal");
  });
});

describe("moving about the goal with the arrows", () => {
  it("stays on the goal", () => {
    expect(moveCell({ col: 0, row: 0 }, "ArrowLeft")).toEqual({ col: 0, row: 0 });
    expect(moveCell({ col: 2, row: 1 }, "ArrowRight")).toEqual({ col: 2, row: 1 });
    expect(moveCell({ col: 1, row: 0 }, "ArrowUp")).toEqual({ col: 1, row: 1 });
    expect(moveCell({ col: 1, row: 0 }, "ArrowDown")).toEqual({ col: 1, row: 0 });
    expect(moveCell({ col: 1, row: 0 }, "x")).toEqual({ col: 1, row: 0 });
  });
});
