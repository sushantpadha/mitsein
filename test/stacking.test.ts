import { describe, expect, it } from "vitest";
import { BODY, characterZ, floorZ } from "../src/desk-layout";

describe("Football stacking", () => {
  // The Character draws over the Football at an equal z-index, as it comes later in the scene.
  const at = { x: 60, y: 100 };
  const feet = at.y + BODY.y1;

  it("draws a Character in front of a Football whose feet are higher, and behind one whose feet are lower", () => {
    for (let d = 1; d <= 20; d++) {
      expect(characterZ(at)).toBeGreaterThan(floorZ(feet - d));
      expect(characterZ(at)).toBeLessThan(floorZ(feet + d));
    }
    expect(characterZ(at)).toBe(floorZ(feet));
  });
});
