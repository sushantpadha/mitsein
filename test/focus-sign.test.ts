import { describe, expect, it } from "vitest";
import { askWords, focusToJoin, signOf, tabTitle, timerText, wholeMin } from "../src/focus-sign";

const MIN = 60_000;
const member = (name: string, leftMs: number, o: { isMe?: boolean; phase?: "focus" | "break" | "none"; of?: number } = {}) => ({
  name,
  isMe: !!o.isMe,
  focusSince: (o.phase ?? "focus") === "focus" ? leftMs - (o.of ?? 25 * MIN) : undefined,
  timer: { phase: o.phase ?? ("focus" as const), leftMs, endsAt: leftMs },
});

describe("whole minutes during a Focus", () => {
  it("rounds up, and never says 0 while it runs", () => {
    expect(wholeMin(25 * MIN)).toBe(25);
    expect(wholeMin(20 * MIN + 1)).toBe(21);
    expect(wholeMin(1)).toBe(1);
  });

  it("is what the cards and the panel say, while a Break still counts seconds", () => {
    expect(timerText({ phase: "focus", leftMs: 20 * MIN + 1 })).toBe("Focus 21 min");
    expect(timerText({ phase: "break", leftMs: 4 * MIN + 59_000 })).toBe("Break 4:59");
    expect(timerText({ phase: "none", leftMs: 0 })).toBe("");
  });
});

describe("the sign", () => {
  it("shows my minutes and how much is left to drain", () => {
    expect(signOf([member("Alice", 20 * MIN + 1, { isMe: true })])).toEqual({ text: "21 min", left: (20 * MIN + 1) / (25 * MIN), other: undefined });
  });

  it("is not there without a Focus of mine", () => {
    expect(signOf([member("Alice", 0, { isMe: true, phase: "none" }), member("Bob", 9 * MIN)])).toBeNull();
  });

  it("names my partner's time only while it differs", () => {
    const me = member("Alice", 21 * MIN, { isMe: true });
    expect(signOf([me, member("Bob", 13 * MIN)])?.other).toBe("Bob has 13 min");
    expect(signOf([me, member("Bob", 21 * MIN)])?.other).toBeUndefined();
    // A few seconds apart would otherwise come and go once a minute.
    expect(signOf([me, member("Bob", 21 * MIN + 5000)])?.other).toBeUndefined();
    expect(signOf([me, member("Bob", 4 * MIN, { phase: "break" })])?.other).toBeUndefined();
  });

  it("counts up in a Focus with no end, with nothing to drain", () => {
    const open = { ...member("Alice", 100 * MIN, { isMe: true }) };
    const counting = { ...open, timer: { ...open.timer, openMs: 38 * MIN + 5 } };
    expect(signOf([counting])).toEqual({ text: "38 min and counting", other: undefined });
    expect(timerText(counting.timer)).toBe("Focus 38 min and counting");
    expect(tabTitle("Our Room", counting.timer, false)).toBe("38 min · Our Room");
    expect(askWords([counting])).toBeNull();
  });

  it("leaves the others to their cards with three or four people", () => {
    expect(signOf([member("Alice", 21 * MIN, { isMe: true }), member("Bob", 13 * MIN), member("Cara", 5 * MIN)])?.other).toBeUndefined();
  });
});

describe("the tab title", () => {
  it("has the minutes in a Focus, says when one is done, and is the Room's otherwise", () => {
    expect(tabTitle("Our Room", { phase: "focus", leftMs: 20 * MIN + 1 }, false)).toBe("21 min · Our Room");
    expect(tabTitle("Our Room", { phase: "break", leftMs: MIN }, true)).toBe("Focus done · Our Room");
    expect(tabTitle("Our Room", { phase: "break", leftMs: MIN }, false)).toBe("Our Room · Mitsein");
  });
});

describe("the question before ending early", () => {
  const me = member("Alice", 21 * MIN, { isMe: true });

  it("says how long is left, and that the others carry on", () => {
    expect(askWords([me, member("Bob", 13 * MIN)])).toEqual({ ask: "End your Focus with 21 minutes left?", others: "Bob carries on with their Focus either way." });
    expect(askWords([me, member("Bob", MIN * 9), member("Cara", MIN * 9)])?.others).toBe("Bob and Cara carry on with their Focus either way.");
  });

  it("says nothing of anyone who isn't on a Focus", () => {
    expect(askWords([me, member("Bob", MIN, { phase: "break" })])?.others).toBe("");
  });

  it("isn't asked with under a minute left", () => {
    expect(askWords([member("Alice", MIN - 1, { isMe: true })])).toBeNull();
    expect(askWords([member("Alice", MIN, { isMe: true })])?.ask).toBe("End your Focus with 1 minute left?");
  });
});

describe("Focus with", () => {
  const who = (uid: string, phase: "focus" | "none", isMe = false) => ({ uid, isMe, timer: { phase } });

  it("offers the picked Member's Focus, else anyone's", () => {
    const members = [who("a", "none", true), who("b", "focus"), who("c", "focus")];
    expect(focusToJoin(members, "c")?.uid).toBe("c");
    expect(focusToJoin(members)?.uid).toBe("b");
  });

  it("is not offered during my own Focus, however theirs ends", () => {
    expect(focusToJoin([who("a", "focus", true), who("b", "focus")], "b")).toBeUndefined();
  });
});
