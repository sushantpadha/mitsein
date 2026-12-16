import { describe, expect, it } from "vitest";
import { followKey, followStep } from "../src/follow";
import type { BreakActivity, Timer } from "../src/timers";

const t = (phase: Timer["phase"], endsAt?: number, joinedBreakOf?: string): Timer => ({ phase, endsAt, leftMs: 1, focusMin: 25, breakMin: 5, joinedBreakOf });
const who = (uid: string, timer: Timer, activity: BreakActivity = "couch") => ({ uid, timer, activity });

describe("followStep", () => {
  it("does nothing while they aren't on a Break", () => {
    expect(followStep(who("a", t("break", 9)), who("b", t("focus", 5)))).toBeNull();
  });
  it("joins their Break, or its host's when theirs was joined", () => {
    expect(followStep(who("a", t("focus", 5)), who("b", t("break", 9)))).toEqual({ join: "b" });
    expect(followStep(who("a", t("none")), who("b", t("break", 9, "c")))).toEqual({ join: "c" });
  });
  it("doesn't join a Break whose host has left", () => {
    expect(followStep(who("a", t("none")), who("b", t("break", 9)), false)).toBeNull();
  });
  it("doesn't join a Break I host", () => {
    expect(followStep(who("a", t("none")), who("b", t("break", 9, "a")))).toBeNull();
  });
  it("matches their Break Activity once on the same Break", () => {
    expect(followStep(who("a", t("break", 9, "b")), who("b", t("break", 9), "hop"))).toEqual({ activity: "hop" });
    expect(followStep(who("a", t("break", 9, "b"), "hop"), who("b", t("break", 9), "hop"))).toBeNull();
  });
});

describe("followKey", () => {
  it("changes with a new Activity or a new Desk Hop run, not with time", () => {
    const b = who("b", t("break", 9), "hop");
    expect(followKey(b, 1)).toBe(followKey({ ...b, timer: { ...b.timer, leftMs: 500 } }, 1));
    expect(followKey(b, 1)).not.toBe(followKey(b, 2));
    expect(followKey(b, 1)).not.toBe(followKey({ ...b, activity: "tower" }, 1));
    expect(followKey(who("b", t("break", 9)), 1)).toBe(followKey(who("b", t("break", 9)), 2));
  });
});
