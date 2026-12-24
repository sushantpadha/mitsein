import { describe, expect, it } from "vitest";
import { gameBadges } from "../src/assets";
import { isBold, silhouette } from "../src/outline";
import { poolTable } from "../src/pool/pool-art";

describe("pool's art", () => {
  it("the table is dark and whole all round its silhouette, as a thing you can use is", () => {
    expect(silhouette(poolTable).filter((c) => !isBold(c))).toEqual([]);
  });
  it("the Arcade's Pool badge is whole too", () => {
    expect(silhouette(gameBadges.pool).filter((c) => !isBold(c))).toEqual([]);
  });
});
