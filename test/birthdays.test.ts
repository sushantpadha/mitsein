import { describe, expect, it } from "vitest";
import { dayOf } from "../src/calendar";
import { isBirthday, validBirthday } from "../src/birthdays";

describe("birthdays", () => {
  it("accept real days, 29 February included", () => {
    for (const ok of ["01-01", "02-29", "04-30", "12-31"]) expect(validBirthday(ok)).toBe(true);
    for (const bad of ["02-30", "04-31", "13-01", "00-10", "1-1", "01-00", "2026-01-01", "", undefined, 101]) expect(validBirthday(bad)).toBe(false);
  });

  it("are today only on their own day", () => {
    expect(isBirthday("03-04", "2026-03-04")).toBe(true);
    expect(isBirthday("03-04", "2026-03-05")).toBe(false);
    expect(isBirthday(undefined, "2026-03-04")).toBe(false);
  });

  it("celebrate 29 February on the 28th in other years", () => {
    expect(isBirthday("02-29", "2028-02-29")).toBe(true);
    expect(isBirthday("02-29", "2028-02-28")).toBe(false);
    expect(isBirthday("02-29", "2027-02-28")).toBe(true);
    expect(isBirthday("02-29", "2027-03-01")).toBe(false);
    // Centuries are leap years only every fourth.
    expect(isBirthday("02-29", "2100-02-28")).toBe(true);
    expect(isBirthday("02-29", "2000-02-28")).toBe(false);
  });

  it("follow the day in the Room's zone", () => {
    const at = Date.parse("2026-03-03T20:00:00Z");
    expect(isBirthday("03-04", dayOf(at, "Asia/Kolkata"))).toBe(true);
    expect(isBirthday("03-04", dayOf(at, "America/New_York"))).toBe(false);
  });
});
