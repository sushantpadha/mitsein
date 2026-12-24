import { describe, expect, it } from "vitest";
import { addDays, dayOf, daysBetween, hourOf, nextChange, rainyDays, SEASON_EPOCH, seasonOf, weatherOn, weekday, weekKey, zoneOr } from "../src/calendar";

const at = (iso: string) => Date.parse(iso);
const HOUR = 60 * 60_000;
/** A year of days from a Monday. */
const year = Array.from({ length: 364 }, (_, i) => addDays("2026-01-05", i));

describe("the Room's day", () => {
  it("turns over at midnight in the Room's zone", () => {
    const now = at("2026-03-08T20:00:00Z");
    expect(dayOf(now, "UTC")).toBe("2026-03-08");
    expect(dayOf(now, "Asia/Kolkata")).toBe("2026-03-09");
    expect(hourOf(now, "Asia/Kolkata")).toBe(1);
    expect(hourOf(at("2026-03-09T00:00:00Z"), "UTC")).toBe(0);
  });
  it("is UTC for a missing or unknown zone", () => {
    expect(zoneOr("Mars/Olympus")).toBe("UTC");
    expect(zoneOr(undefined)).toBe("UTC");
    expect(dayOf(at("2026-03-08T23:30:00Z"), "Mars/Olympus")).toBe("2026-03-08");
  });
  it("counts days, weekdays and weeks", () => {
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(daysBetween("2026-12-31", "2027-01-02")).toBe(2);
    expect([weekday("2026-12-23"), weekKey("2026-12-23")]).toEqual(["wed", "2026-12-21"]);
    expect([weekday("2026-12-27"), weekKey("2026-12-27")]).toEqual(["sun", "2026-12-21"]);
    expect([weekday("2023-12-31"), weekKey("2023-12-31")]).toEqual(["sun", "2023-12-25"]);
  });
  it("next changes at the next midnight there, across clock changes", () => {
    const next = (iso: string, tz: string) => new Date(nextChange(at(iso), tz)).toISOString();
    expect(next("2026-03-04T14:00:00Z", "UTC")).toBe("2026-03-05T00:00:00.000Z");
    // New York springs forward on 8 March and falls back on 1 November: 23 and 25 hour days.
    expect(next("2026-03-08T05:00:00Z", "America/New_York")).toBe("2026-03-09T04:00:00.000Z");
    expect(next("2026-11-01T04:00:00Z", "America/New_York")).toBe("2026-11-02T05:00:00.000Z");
    expect(nextChange(at("2026-11-01T04:00:00Z"), "America/New_York") - at("2026-11-01T04:00:00Z")).toBe(25 * HOUR);
    // Samoa skipped 30 December 2011.
    expect(dayOf(nextChange(at("2011-12-29T20:00:00Z"), "Pacific/Apia"), "Pacific/Apia")).toBe("2011-12-31");
  });
});

describe("seasons", () => {
  it("start on a Monday, last a week and come round every four", () => {
    expect(weekday(SEASON_EPOCH)).toBe("mon");
    expect([0, 6, 7, 14, 21, 28].map((n) => seasonOf(addDays(SEASON_EPOCH, n)))).toEqual(["spring", "spring", "summer", "autumn", "winter", "spring"]);
    for (const day of year) expect(seasonOf(day)).toBe(seasonOf(addDays(day, 28)));
    expect(seasonOf(addDays(SEASON_EPOCH, -1))).toBe("winter");
  });
  it("change on Monday in the Room's zone", () => {
    const sunday = at("2026-12-27T23:30:00Z");
    expect(seasonOf(dayOf(sunday, "UTC"))).toBe("winter");
    expect(seasonOf(dayOf(sunday, "Europe/Paris"))).toBe("spring");
  });
});

describe("weather", () => {
  it("is the same for one Room and day, and differs between Rooms", () => {
    const week = (room: string) => year.slice(0, 30).map((d) => weatherOn(room, d)).join();
    expect(week("a")).toBe(week("a"));
    expect(week("a")).not.toBe(week("b"));
  });
  it("shows every kind over a year, with snow in winter only and rain never then", () => {
    for (const room of ["-Oa1", "-Ob2", "room-3"]) {
      const days = year.map((d) => [seasonOf(d), weatherOn(room, d)]);
      expect(new Set(days.map(([, w]) => w))).toEqual(new Set(["clear", "cloudy", "rain", "wind", "snow"]));
      for (const [season, weather] of days) expect(weather).not.toBe(season === "winter" ? "rain" : "snow");
    }
  });
  it("counts rainy days after one day up to today", () => {
    const rain = year.filter((d) => weatherOn("a", d) === "rain");
    const [first, second] = rain;
    expect(rainyDays("a", first, first)).toBe(0);
    expect(rainyDays("a", first, second)).toBe(1);
    expect(rainyDays("a", addDays(first, -1), second)).toBe(2);
    expect(rainyDays("a", "2026-01-04", year[363])).toBe(rain.length);
    expect(rainyDays("a", second, first)).toBe(0);
    expect(rainyDays("a", "nonsense", second)).toBe(0);
  });
});
