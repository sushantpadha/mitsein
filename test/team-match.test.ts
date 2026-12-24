import { describe, expect, it } from "vitest";
import { canStart, isAvailable, OFFLINE_GRACE_MS, rosters, rotate, shotNews, type Team } from "../src/team-match";

const lobby = (red: string[], blue: string[]) => ({ ...Object.fromEntries(red.map((u) => [u, "red" as Team])), ...Object.fromEntries(blue.map((u) => [u, "blue" as Team])) });

describe("the lobby", () => {
  it("lists each team in uid order", () => {
    expect(rosters({ c: "red", a: "blue", b: "red" })).toEqual({ red: ["b", "c"], blue: ["a"] });
  });
  it("starts with one on each team, even uneven, and not with an empty team", () => {
    expect(canStart(lobby(["a", "b", "c"], ["d"]))).toBe(true);
    expect(canStart(lobby(["a"], ["b"]))).toBe(true);
    expect(canStart(lobby(["a", "b"], []))).toBe(false);
    expect(canStart({})).toBe(false);
  });
  it("counts only available Members when asked", () => {
    expect(canStart(lobby(["a"], ["b"]), (u) => u !== "b")).toBe(false);
  });
});

describe("whose turn", () => {
  const roster = ["a", "b", "c"];
  const everyone = () => true;
  it("rotates through a team, the one with the fewest turns first", () => {
    expect(rotate(roster, everyone, [])).toBe("a");
    expect(rotate(roster, everyone, ["a"])).toBe("b");
    expect(rotate(roster, everyone, ["a", "b"])).toBe("c");
    expect(rotate(roster, everyone, ["a", "b", "c"])).toBe("a");
  });
  it("a team of one keeps the turn", () => {
    expect(rotate(["a"], everyone, ["a", "a", "a"])).toBe("a");
  });
  it("passes over someone who isn't available, and brings them back when they are", () => {
    expect(rotate(roster, (u) => u !== "b", ["a"])).toBe("c");
    expect(rotate(roster, everyone, ["a", "c"])).toBe("b");
  });
  it("gives nobody when nobody is available", () => {
    expect(rotate(roster, () => false, [])).toBeUndefined();
  });
});

describe("who is here", () => {
  const here = (presence: string, phase = "none", lastSeen?: number) => ({ presence, timer: { phase }, lastSeen });
  it("counts a Member who just went Offline for 20 s, never one on a Focus", () => {
    expect(isAvailable(here("offline", "none", 1000), 1000 + OFFLINE_GRACE_MS)).toBe(true);
    expect(isAvailable(here("offline", "none", 1000), 1001 + OFFLINE_GRACE_MS)).toBe(false);
    expect(isAvailable(here("online", "focus"), 0)).toBe(false);
    expect(isAvailable(undefined, 0)).toBe(false);
  });
});

describe("playing out the shot log", () => {
  it("plays each new shot, and those of a rematch too, but not what was there when the screen opened", () => {
    let shown: number | undefined;
    const news = [5, 6, 6, 0, 1, 2].map((count) => {
      const n = shotNews(shown, count);
      shown = count;
      return n;
    });
    expect(news).toEqual([null, "play", null, "drop", "play", "play"]);
  });
});
