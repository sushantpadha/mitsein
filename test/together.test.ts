import { describe, expect, it } from "vitest";
import { endingFocus, focusSpans, hoursText, togetherTime, weekStart } from "../src/together";

const MIN = 60_000;
const sp = (s: number, e: number) => ({ s: s * MIN, e: e * MIN });

describe("endingFocus", () => {
  it("ends a running Focus now and an ended one at its end; nothing for a Break", () => {
    const f = { phase: "focus" as const, startedAt: 0, endsAt: 25 * MIN, focusMin: 25, breakMin: 5 };
    expect(endingFocus(f, 10 * MIN)).toEqual(sp(0, 10));
    expect(endingFocus(f, 40 * MIN)).toEqual(sp(0, 25));
    expect(endingFocus({ ...f, phase: "break" }, 10 * MIN)).toBeNull();
  });
});

describe("focusSpans", () => {
  it("adds the timer's Focus unless it is already logged", () => {
    const f = { phase: "focus" as const, startedAt: 0, endsAt: 25 * MIN, focusMin: 25, breakMin: 5 };
    expect(focusSpans({ f1: sp(-60, -30) }, f, 10 * MIN)).toEqual([sp(-60, -30), sp(0, 10)]);
    expect(focusSpans({ f0: sp(0, 25) }, f, 40 * MIN)).toEqual([sp(0, 25)]);
  });
});

describe("togetherTime", () => {
  it("counts overlap with each Member, and each moment once in the total", () => {
    const t = togetherTime([sp(0, 60)], { a: [sp(30, 90)], b: [sp(40, 50), sp(45, 55)] }, 0, 1000 * MIN);
    expect(t.withEach).toEqual({ a: 30 * MIN, b: 15 * MIN });
    expect(t.total).toBe(30 * MIN);
  });
  it("clips to the week", () => {
    expect(togetherTime([sp(0, 60)], { a: [sp(0, 60)] }, 50 * MIN, 1000 * MIN).total).toBe(10 * MIN);
  });
});

describe("weekStart", () => {
  it("is the Monday midnight before, in local time", () => {
    const wed = new Date(2026, 11, 16, 15, 30).getTime();
    expect(weekStart(wed)).toBe(new Date(2026, 11, 14).getTime());
    const mon = new Date(2026, 11, 14, 0, 0).getTime();
    expect(weekStart(mon)).toBe(mon);
    expect(weekStart(new Date(2026, 11, 20, 23).getTime())).toBe(new Date(2026, 11, 14).getTime());
  });
});

describe("hoursText", () => {
  it("formats minutes and hours", () => {
    expect(hoursText(25 * MIN)).toBe("25m");
    expect(hoursText(125 * MIN)).toBe("2h 05m");
  });
});
