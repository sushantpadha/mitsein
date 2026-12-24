import { describe, expect, it } from "vitest";
import { addDays, dayOf, seasonOf } from "../src/calendar";
import { decorations } from "../src/content/decorations";
import { festivals } from "../src/content/festivals";
import { seasons } from "../src/content/weather";
import { cleanWish, festivalIn, festivalOn, weekFor } from "../src/festivals";

describe("when a festival is on", () => {
  it("is each week's Saturday and Sunday, one to a Season, round again in four weeks", () => {
    // 2026-03-02 is a Monday.
    const week = "2026-03-02";
    for (let i = 0; i < 5; i++) expect(festivalOn(addDays(week, i)), `day ${i}`).toBeUndefined();
    const sat = festivalOn(addDays(week, 5))!, sun = festivalOn(addDays(week, 6))!;
    expect([sat.week, sat.lastDay, sun.week, sun.lastDay]).toEqual([week, false, week, true]);
    expect(sat.name).toBe(festivals[seasonOf(week)].name);
    const next = [1, 2, 3, 4].map((n) => festivalOn(addDays(week, 5 + 7 * n))!);
    expect(new Set([sat.name, ...next.slice(0, 3).map((f) => f.name)]).size).toBe(4);
    expect(next[3].name).toBe(sat.name);
    expect(next[3].week).not.toBe(sat.week);
  });

  it("goes by the Room's zone, through a clock change", () => {
    const at = (iso: string, tz: string) => festivalOn(dayOf(Date.parse(iso), tz));
    // Friday evening in London is Saturday morning in Auckland, and still Friday in Honolulu.
    expect(at("2026-03-06T20:00:00Z", "Pacific/Auckland")).toBeDefined();
    expect(at("2026-03-06T20:00:00Z", "Europe/London")).toBeUndefined();
    expect(at("2026-03-06T20:00:00Z", "Pacific/Honolulu")).toBeUndefined();
    // The weekend London's clocks go forward ends at 23:00 UTC on Sunday, not at midnight.
    expect(at("2026-03-29T22:59:00Z", "Europe/London")?.lastDay).toBe(true);
    expect(at("2026-03-29T23:00:00Z", "Europe/London")).toBeUndefined();
    // And New York's, going back, ends at 05:00 UTC on Monday.
    expect(at("2026-11-02T04:59:00Z", "America/New_York")?.lastDay).toBe(true);
    expect(at("2026-11-02T05:00:00Z", "America/New_York")).toBeUndefined();
  });

  it("finds a week for any Season, and each keepsake is a festival's own Decoration", () => {
    for (const season of seasons) {
      const week = weekFor("2026-03-04", season);
      expect(festivalIn(week).season).toBe(season);
      expect(decorations[festivals[season].keepsake]?.from).toBe("festival");
    }
    expect(Object.keys(decorations).filter((k) => decorations[k].from === "festival")).toHaveLength(4);
  });

  it("keeps a wish to one trimmed line of 40, never half an emoji", () => {
    expect(cleanWish("  rain \n please  ")).toBe("rain please");
    expect(cleanWish("x".repeat(50))).toHaveLength(40);
    expect(cleanWish(`${"x".repeat(39)}🌸`)).toBe("x".repeat(39));
    expect(cleanWish(" \n ")).toBe("");
  });
});
