import { describe, expect, it } from "vitest";
import { lightPhase } from "../src/lighting";

const at = (h: number, m = 0) => lightPhase(new Date(2026, 11, 16, h, m));

describe("lightPhase", () => {
  it("follows the local clock through the day", () => {
    expect(at(4, 59)).toBe("night");
    expect(at(5)).toBe("dawn");
    expect(at(6, 59)).toBe("dawn");
    expect(at(7)).toBe("day");
    expect(at(17, 59)).toBe("day");
    expect(at(18)).toBe("dusk");
    expect(at(20, 59)).toBe("dusk");
    expect(at(21)).toBe("night");
    expect(at(0)).toBe("night");
  });
});
