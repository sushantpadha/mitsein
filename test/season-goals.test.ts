import { describe, expect, it } from "vitest";
import { seasonOf } from "../src/calendar";
import { seasons } from "../src/content/weather";
import type { PantryItem } from "../src/garden/growth";
import { cropsOf, dishesOf, goalOf, goalsIn, marks, TARGETS, toCount } from "../src/seasonal-goals";
import { DAY } from "../src/together";
import { advance, now, roomWith } from "./memory-people";

/** A Monday of a summer week. */
const WEEK = "2026-03-02";
const at = Date.parse(`${WEEK}T12:00:00Z`);
const item = (id: string, kind: string, extra: Partial<PantryItem> = {}): PantryItem => ({ id, kind, by: "a", at, ...extra });
const day = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY;

describe("Season goals", () => {
  it("every Season has crops and Dishes of its own", () => {
    for (const s of seasons) (expect(cropsOf(s).length, s).toBeGreaterThan(0), expect(dishesOf(s).length, s).toBeGreaterThan(0));
    expect(seasonOf(WEEK)).toBe("summer");
  });

  it("count the Season's crops and Dishes, and any fish but the boot", () => {
    expect(goalOf("summer", "corn")).toBe("grow");
    expect(goalOf("winter", "corn")).toBeUndefined();
    expect(goalOf("summer", "carrot")).toBeUndefined();
    expect(goalOf("summer", "dish-corn-chowder")).toBe("cook");
    expect(goalOf("summer", "dish-garden-soup")).toBeUndefined();
    expect(goalOf("summer", "perch")).toBe("fish");
    expect(goalOf("summer", "old-boot", true)).toBeUndefined();
  });

  it("note this week's items once, leave out gifts and older ones, and stop at the target", () => {
    const pantry = [
      item("gift", "corn", { gift: true }),
      item("old", "corn", { at: at - 7 * DAY }),
      item("had", "corn"),
      ...["1", "2", "3"].map((n, i) => item(n, "blueberry", { at: at + 1 + i })),
      item("fish", "perch", { size: 20 }),
    ];
    expect(toCount(pantry, { [WEEK]: { had: "corn" } }, "UTC", at).map((x) => x.id)).toEqual(["fish", "1", "2"]);
  });

  it("add up a week's days of Focus together, and mark each goal reached", () => {
    const together = new Map([
      [day("2026-03-01"), 500],
      [day(WEEK), 200],
      [day("2026-03-08"), 100],
      [day("2026-03-09"), 500],
    ]);
    const log = { [WEEK]: { a: "perch", b: "minnow" } };
    const goals = Object.fromEntries(goalsIn(WEEK, log, together).map((g) => [g.id, g.done]));
    expect(goals).toEqual({ grow: 0, cook: 0, fish: 2, focus: TARGETS.focus });
    expect(marks(log, new Map([[day(WEEK), 300]]))).toEqual([{ week: WEEK, season: "summer", got: ["focus"] }]);
    expect(marks(log, new Map())).toEqual([]);
  });

  it("are noted by any Member, and stay after the items are used", async () => {
    advance(at - now());
    const { roomId, people: [alice, bob] } = await roomWith("alice", "bob");
    const id = alice.client.newItemId(roomId);
    await alice.client.keepFish(roomId, id, "perch", 20);
    const seen = await bob.see(roomId, (v) => v.pantry.length === 1);
    await bob.client.countGoals(roomId, seen);
    await alice.client.countGoals(roomId, seen);
    await alice.client.consume(roomId, [id]);
    const after = await alice.see(roomId, (v) => !v.pantry.length);
    expect(after.goals).toEqual({ [WEEK]: { [id]: "perch" } });
  });

  it("count an item used at once, before any screen has noted it", async () => {
    advance(at - now());
    const { roomId, people: [alice] } = await roomWith("alice");
    const id = alice.client.newItemId(roomId);
    await alice.client.keepFish(roomId, id, "perch", 20);
    await alice.client.consume(roomId, [id]);
    const after = await alice.see(roomId, (v) => !v.pantry.length);
    expect(after.goals).toEqual({ [WEEK]: { [id]: "perch" } });
  });
});
