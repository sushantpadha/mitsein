import { describe, expect, it } from "vitest";
import { follower, followKey, followStep } from "../src/follow";
import type { BreakActivity, Timer } from "../src/timers";

const t = (phase: Timer["phase"], endsAt?: number, joinedOf?: string): Timer => ({ phase, endsAt, leftMs: 1, focusMin: 25, breakMin: 5, ...(phase === "focus" ? { joinedFocusOf: joinedOf } : { joinedBreakOf: joinedOf }) });
const who = (uid: string, timer: Timer, activity: BreakActivity = "couch") => ({ uid, timer, activity });

describe("followStep", () => {
  it("does nothing while they have no timer", () => {
    expect(followStep(who("a", t("break", 9)), who("b", t("none")))).toBeNull();
  });
  it("joins their Focus, or its host's when theirs was joined", () => {
    expect(followStep(who("a", t("break", 9)), who("b", t("focus", 5)))).toEqual({ joinFocus: "b" });
    expect(followStep(who("a", t("none")), who("b", t("focus", 5, "c")))).toEqual({ joinFocus: "c" });
  });
  it("does nothing once on their Focus, or when the Focus is mine", () => {
    expect(followStep(who("a", t("focus", 5, "b")), who("b", t("focus", 5)))).toBeNull();
    expect(followStep(who("a", t("none")), who("b", t("focus", 5, "a")))).toBeNull();
  });
  it("joins their Break, or its host's when theirs was joined", () => {
    expect(followStep(who("a", t("none")), who("b", t("break", 9)))).toEqual({ join: "b" });
    expect(followStep(who("a", t("none")), who("b", t("break", 9, "c")))).toEqual({ join: "c" });
  });
  it("never ends my Focus for their Break", () => {
    expect(followStep(who("a", t("focus", 5)), who("b", t("break", 9)))).toBeNull();
    expect(followStep(who("a", t("focus", 5)), who("b", t("break", 9), "pool"))).toBeNull();
  });
  it("never moves my Focus to theirs, which ends at another time", () => {
    expect(followStep(who("a", t("focus", 5)), who("b", t("focus", 9)))).toBeNull();
  });
  it("joins the Focus they started during mine once mine is over", () => {
    const follow = follower(), them = who("b", t("focus", 9));
    follow.see(them, null);
    expect(follow.step(who("a", t("focus", 5)), them)).toBeUndefined();
    expect(follow.step(who("a", t("break", 7)), them)).toEqual({ joinFocus: "b" });
  });
  it("doesn't join a Break whose host has left", () => {
    expect(followStep(who("a", t("none")), who("b", t("break", 9)), false)).toBeNull();
  });
  it("doesn't join a Break I host", () => {
    expect(followStep(who("a", t("none")), who("b", t("break", 9, "a")))).toBeNull();
  });
  it("joins at their Arcade Activity, in the same write", () => {
    expect(followStep(who("a", t("none")), who("b", t("break", 9), "pool"))).toEqual({ join: "b", at: "pool" });
    expect(followStep(who("a", t("none")), who("b", t("break", 9), "desk"))).toEqual({ join: "b" });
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
  it("changes with a new Focus", () => {
    expect(followKey(who("b", t("focus", 5)), null)).not.toBe(followKey(who("b", t("focus", 6)), null));
  });
});

// Desk Hop's wait (#117): their sitting is news before the run is, and the run is news again.
describe("following someone who waits for a Desk Hop partner", () => {
  it("catches up as they sit down to wait, once, and again as the run starts", () => {
    const them = who("b", t("break", 9), "hop");
    expect(followKey(them, "k1")).not.toBe(followKey(them, null));
    expect(followKey(them, 7)).not.toBe(followKey(them, "k1"));
    // Two who Follow each other: on the same Break and Activity, neither writes anything more.
    const me = who("a", t("break", 9, "b"), "hop");
    expect(followStep(me, them, true, true)).toBeNull();
    expect(followStep(them, me, true, true)).toBeNull();
  });
});

describe("following someone on a Break while I focus", () => {
  it("waits for my Focus to end, then catches up with them", () => {
    const f = follower();
    const them = { ...who("b", t("break", 9), "pool"), breakSince: 1 };
    f.see(them, null);
    expect(f.step(who("a", t("focus", 5)), them)).toBeUndefined();
    expect(f.step(who("a", t("focus", 5)), them)).toBeUndefined();
    expect(f.step(who("a", t("break", 7)), them)).toEqual({ join: "b", at: "pool" });
  });
  it("leaves me out of their Focus once I end mine early, until they start something new", () => {
    const f = follower(), them = who("b", t("focus", 9));
    f.see(them, null);
    expect(f.step(who("a", t("none")), them, true, 1)).toEqual({ joinFocus: "b" });
    expect(f.step(who("a", t("focus", 9, "b")), them, true, 2)).toBeUndefined();
    for (const now of [3, 4]) {
      f.see(them, null);
      expect(f.step(who("a", t("none")), them, true, now)).toBeUndefined();
    }
    const later = who("b", t("focus", 20));
    f.see(later, null);
    expect(f.step(who("a", t("none")), later, true, 10)).toEqual({ joinFocus: "b" });
  });
});
