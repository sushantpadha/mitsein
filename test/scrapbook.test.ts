import { describe, expect, it } from "vitest";
import { moments, pairDays, roomDays, since, type Kept } from "../src/scrapbook";
import { DAY } from "../src/together";

const at = (date: string) => Date.parse(`${date}T12:00:00Z`);
const d = (date: string) => Math.floor(at(date) / DAY);
const name = (uid: string) => uid.toUpperCase();
const empty: Kept = { together: {}, focusSpans: {}, found: {}, members: [], tz: "UTC", day: "2026-03-04" };

describe("the scrapbook", () => {
  it("has nothing where nothing is kept", () => expect(moments(empty, name, at("2026-03-04"))).toEqual([]));

  it("adds what the Focus logs hold beyond the kept days, without counting it twice", () => {
    const s = at("2026-03-04"), span = [{ s: s - 60 * 60_000, e: s }];
    const pairs = pairDays({ a: { b: { [`d${d("2026-03-04")}`]: { d: d("2026-03-04"), m: 40 } } }, a2: { gone: { d1: { d: 1, m: 5 } } } }, { a: span, b: span }, s);
    expect(pairs.map((p) => [p.a, p.b, [...p.days.values()]])).toEqual([
      ["a", "b", [60]],
      ["a2", "gone", [5]],
    ]);
    expect(roomDays(pairs).get(d("2026-03-04"))).toBe(60);
  });

  it("tells hours, the longest day, the joining and the first and biggest fish", () => {
    const list = moments(
      {
        ...empty,
        together: { a: { b: { d1: { d: d("2025-03-10"), m: 90 }, d2: { d: d("2025-04-01"), m: 30 } } } },
        createdAt: at("2025-03-04"),
        members: [
          { uid: "a", name: "A", joinedAt: at("2025-03-04") },
          { uid: "b", name: "B", joinedAt: at("2025-03-09") },
        ],
        found: {
          "old-boot": { by: "a", at: 1, size: 34, sizeBy: "a" },
          perch: { by: "a", at: at("2025-03-06"), size: 20, sizeBy: "a" },
          minnow: { by: "b", at: at("2025-03-05"), size: 8, sizeBy: "b" },
        },
      },
      name,
      at("2026-03-04"),
    );
    expect(list.map((m) => [m.title, ...m.lines])).toEqual([
      ["A and B", "2 h 0 min of Focus together", "on 2 days"],
      ["Your longest day", "1 h 30 min together", "10 Mar 2025"],
      ["The Room opened", "4 Mar 2025", "1 year ago today"],
      ["B joined", "9 Mar 2025", "11 months ago"],
      ["First fish", "Minnow, caught by B", "5 Mar 2025"],
      ["Biggest fish", "Perch, 20 cm", "caught by A"],
    ]);
  });

  it("says how long ago", () => {
    expect(since("2026-03-04", "2026-03-04")).toBe("today");
    expect(since("2026-03-01", "2026-03-04")).toBe("3 days ago");
    expect(since("2026-02-04", "2026-03-04")).toBe("1 month ago");
    expect(since("2024-02-01", "2026-03-04")).toBe("over 2 years ago");
    expect(since("2024-03-04", "2026-03-04")).toBe("2 years ago today");
  });
});
