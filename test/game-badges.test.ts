import { describe, expect, it } from "vitest";
import { gameBadges } from "../src/assets";
import { isBold, silhouette } from "../src/outline";

describe("the team games' badges", () => {
  it.each(["pool", "shootout"] as const)("%s is dark and whole all round its silhouette", (g) => {
    expect(silhouette(gameBadges[g]).filter((c) => !isBold(c))).toEqual([]);
  });
});
