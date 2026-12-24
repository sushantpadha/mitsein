import { describe, expect, it } from "vitest";
import { BODY, characterZ, COUCH, couchSpot, floorZ, footballZ } from "../src/desk-layout";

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

  it("goes under the Couch's edge when further back than the Couch, over it when nearer, and the Couch stays under its sitters", () => {
    for (const x of [COUCH.x - 2, COUCH.x + COUCH.w + 2])
      for (let y = COUCH.feet - 20; y < COUCH.feet; y++) expect(footballZ({ x, y })).toBeLessThan(COUCH.feet);
    expect(footballZ({ x: COUCH.x - 2, y: COUCH.feet })).toBeGreaterThanOrEqual(COUCH.feet);
    // Clear of the Couch it stacks by its feet alone.
    expect(footballZ({ x: COUCH.x - 10, y: 124 })).toBe(floorZ(124));
    expect(characterZ(couchSpot(0, 1))).toBeGreaterThan(COUCH.feet);
  });
});
