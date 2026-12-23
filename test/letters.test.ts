import { describe, expect, it } from "vitest";
import { edited, emptyDraft, opensAt, recipientFor } from "../src/letters";

const H = 3_600_000;
const open = (now: string, tz: string) => new Date(opensAt(Date.parse(now), tz)).toISOString();

describe("opensAt", () => {
  it("is the next 06:00 there that is at least four hours away", () => {
    expect(open("2026-03-04T14:00:00Z", "UTC")).toBe("2026-03-05T06:00:00.000Z");
    expect(open("2026-03-04T01:00:00Z", "UTC")).toBe("2026-03-04T06:00:00.000Z");
    // Exactly four hours still counts; a second less waits a day.
    expect(open("2026-03-04T02:00:00Z", "UTC")).toBe("2026-03-04T06:00:00.000Z");
    expect(open("2026-03-04T02:00:01Z", "UTC")).toBe("2026-03-05T06:00:00.000Z");
    expect(open("2026-03-04T05:59:00Z", "UTC")).toBe("2026-03-05T06:00:00.000Z");
  });

  it("follows the reader's zone", () => {
    const now = "2026-03-04T14:00:00Z";
    expect(open(now, "Asia/Tokyo")).toBe("2026-03-04T21:00:00.000Z");
    expect(open(now, "America/New_York")).toBe("2026-03-05T11:00:00.000Z");
    expect(open(now, "Asia/Kolkata")).toBe("2026-03-05T00:30:00.000Z");
    expect(open(now, "Asia/Kathmandu")).toBe("2026-03-05T00:15:00.000Z");
    expect(open(now, "Australia/Adelaide")).toBe("2026-03-04T19:30:00.000Z");
    expect(open(now, "Pacific/Kiritimati")).toBe("2026-03-05T16:00:00.000Z");
    // 03:00 there, so that day's 06:00 is too close.
    expect(open(now, "Pacific/Pago_Pago")).toBe("2026-03-05T17:00:00.000Z");
  });

  it("is right across clock changes", () => {
    // London springs forward on 29 March and falls back on 25 October: 06:00 to 06:00 is 23 hours, then 25.
    expect(opensAt(Date.parse("2026-03-28T06:00:00Z"), "Europe/London") - Date.parse("2026-03-28T06:00:00Z")).toBe(23 * H);
    expect(opensAt(Date.parse("2026-10-24T05:00:00Z"), "Europe/London") - Date.parse("2026-10-24T05:00:00Z")).toBe(25 * H);
    expect(open("2026-03-29T00:30:00Z", "Europe/London")).toBe("2026-03-29T05:00:00.000Z");
    // 03:30Z is 04:30 there by then, only half an hour before its 06:00.
    expect(open("2026-03-29T03:30:00Z", "Europe/London")).toBe("2026-03-30T05:00:00.000Z");
    expect(open("2026-03-08T00:00:00Z", "America/New_York")).toBe("2026-03-08T10:00:00.000Z");
    expect(open("2026-11-01T00:00:00Z", "America/New_York")).toBe("2026-11-01T11:00:00.000Z");
  });

  it("is never under four hours nor over three days, in any zone, any hour of a year", () => {
    for (const tz of ["UTC", "Europe/London", "Australia/Lord_Howe", "America/St_Johns", "Pacific/Apia", "Asia/Kathmandu"])
      for (let now = Date.parse("2026-01-01T00:00:00Z"); now < Date.parse("2027-01-01T00:00:00Z"); now += 7 * H + 13 * 60_000) {
        const wait = opensAt(now, tz) - now;
        expect(wait >= 4 * H && wait <= 30 * H, `${tz} ${new Date(now).toISOString()} ${wait / H}`).toBe(true);
      }
  });

  it("counts an unknown zone as UTC", () => {
    expect(open("2026-03-04T14:00:00Z", "Not/AZone")).toBe("2026-03-05T06:00:00.000Z");
  });
});

describe("Who a Letter being written is for", () => {
  const others = ["bob", "cara"];

  it("is someone by itself only while there is nothing in it", () => {
    expect(recipientFor(emptyDraft(), others)).toBe("bob");
    expect(recipientFor(emptyDraft(), [])).toBe("");
  });

  it("is fixed by the first word, or the first thing enclosed, as whoever was shown", () => {
    for (const change of [{ text: "D" }, { item: "x" }]) {
      const d = edited(emptyDraft(), change, "bob");
      expect(d.to).toBe("bob");
      expect(recipientFor(d, ["cara", "bob"])).toBe("bob");
      // Bob has left: choose again, never Cara by default.
      expect(recipientFor(d, ["cara"])).toBe("");
      expect(recipientFor(edited(d, { text: "Dear" }, ""), ["cara"])).toBe("");
    }
  });

  it("is chosen again for words with nobody on them, and is whoever I pick", () => {
    expect(recipientFor({ to: "", text: "hi" }, others)).toBe("");
    expect(edited({ to: "bob", text: "hi" }, { to: "cara" }, "cara").to).toBe("cara");
  });
});
