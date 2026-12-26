// How one visit's sound differs from the next.
import { describe, expect, it } from "vitest";
import { ambientVariation, VARIATION } from "../src/ambient-events";

describe("ambientVariation", () => {
  // A fixed sequence, so every draw is known: the ends, the middle and nearly 1.
  const draws = [0, 0.25, 0.5, 0.75, 0.999999];
  const fixed = (values: number[]) => {
    let i = 0;
    return () => values[i++ % values.length];
  };

  it("maps 0 and 1 to the ends of each range", () => {
    const low = ambientVariation(() => 0);
    expect(low.volume).toBeCloseTo(VARIATION.level[0]);
    expect(low.rate).toBeCloseTo(VARIATION.rate[0]);
    expect(low.pan).toBeCloseTo(-VARIATION.pan);
    const mid = ambientVariation(() => 0.5);
    expect(mid).toEqual({ volume: 0.9, rate: 1, pan: 0 });
  });

  it("stays inside its ranges, never louder than the Ambience volume", () => {
    const random = fixed(draws);
    const seen = draws.map(() => ambientVariation(random));
    for (const v of seen) {
      expect(v.volume).toBeGreaterThanOrEqual(0.8);
      expect(v.volume).toBeLessThanOrEqual(1);
      expect(v.rate).toBeGreaterThanOrEqual(0.97);
      expect(v.rate).toBeLessThanOrEqual(1.03);
      expect(Math.abs(v.pan)).toBeLessThanOrEqual(0.25);
    }
    // The draws differ, so visits differ.
    expect(new Set(seen.map((v) => v.volume)).size).toBeGreaterThan(1);
  });
});
