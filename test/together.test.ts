import { describe, expect, it } from "vitest";
import { DAY, dayMinutes, endingFocus, focusSpans, grownDays, hoursText, inAllLines, inAllWith, minutesText, togetherTime, weekStart, type Together } from "../src/together";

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

/** Day 100's midnight, UTC. */
const MIDNIGHT = 100 * DAY;
const at = (from: number, to: number) => ({ s: MIDNIGHT + from * MIN, e: MIDNIGHT + to * MIN });
const later = MIDNIGHT + 2 * DAY;

describe("dayMinutes", () => {
  it("splits a Focus at UTC midnight", () => {
    expect([...dayMinutes([at(-30, 45)], [at(-20, 60)], later)]).toEqual([[99, 20], [100, 45]]);
  });
  it("counts a moment once, adds separate stretches and stops at now", () => {
    expect([...dayMinutes([at(0, 30), at(10, 40), at(60, 120)], [at(0, 180)], MIDNIGHT + 70 * MIN)]).toEqual([[100, 50]]);
  });
  it("skips a day with under half a minute, and never passes 1440", () => {
    expect([...dayMinutes([{ s: MIDNIGHT, e: MIDNIGHT + 20_000 }], [at(0, 5)], later)]).toEqual([]);
    expect([...dayMinutes([at(0, 1500)], [at(0, 1500)], later)]).toEqual([[100, 1440], [101, 60]]);
  });
});

describe("the hours kept", () => {
  const spans = { a: [at(0, 30)], b: [at(0, 30)], c: [at(0, 10)] };
  const kept = (m: number): Together => ({ a: { b: { d100: { d: 100, m } } } });

  it("gives the same figure to both of a pair, and only to my pairs", () => {
    expect(grownDays({}, spans, "a", later)).toEqual([{ a: "a", b: "b", d: 100, m: 30, was: 0 }, { a: "a", b: "c", d: 100, m: 10, was: 0 }]);
    expect(grownDays({}, spans, "b", later)[0]).toEqual({ a: "a", b: "b", d: 100, m: 30, was: 0 });
  });
  it("grows a day, never shrinks one, and writes nothing when nothing changed", () => {
    const two = { a: spans.a, b: spans.b };
    expect(grownDays(kept(20), two, "a", later)).toEqual([{ a: "a", b: "b", d: 100, m: 30, was: 20 }]);
    expect(grownDays(kept(30), two, "a", later)).toEqual([]);
    expect(grownDays(kept(90), { a: spans.a, b: [] }, "a", later)).toEqual([]);
    expect(inAllWith(kept(90), two, "a", later)).toEqual({ b: 90 });
  });
  it("adds up what is kept and what the logs hold beyond it, for each person", () => {
    const stored: Together = { a: { b: { d50: { d: 50, m: 60 }, d100: { d: 100, m: 20 } }, gone: { d60: { d: 60, m: 5 } } } };
    expect(inAllWith(stored, { a: spans.a, b: spans.b }, "a", later)).toEqual({ b: 90, gone: 5 });
    expect(inAllWith(stored, { b: spans.b, a: spans.a }, "b", later)).toEqual({ a: 90 });
  });
  it("ignores a pair stored the wrong way round, which would count twice", () => {
    expect(inAllWith({ b: { a: { d100: { d: 100, m: 500 } } } }, {}, "a", later)).toEqual({});
  });
  it("reads as hours and minutes", () => {
    expect(minutesText(25)).toBe("25 min");
    expect(minutesText(750)).toBe("12 h 30 min");
    expect(minutesText(720)).toBe("12 h 0 min");
  });
  const name = (u: string) => ({ b: "Bob", c: "Cara" })[u] ?? "someone";
  it("shows one figure when there is one other person, here or gone", () => {
    expect(inAllLines({ b: 750 }, ["b"], name)).toEqual({ one: "In all: 12 h 30 min", each: [] });
    expect(inAllLines({ gone: 25 }, [], name)).toEqual({ one: "In all: 25 min", each: [] });
    expect(inAllLines({}, ["b"], name)).toEqual({ one: "", each: [] });
  });
  it("shows a line for each with more, never a sum, the Members first and in their order", () => {
    expect(inAllLines({ gone: 5, c: 60, b: 750 }, ["b", "c"], name)).toEqual({ one: "", each: ["In all with Bob: 12 h 30 min", "In all with Cara: 1 h 0 min", "In all with someone: 5 min"] });
  });
});
