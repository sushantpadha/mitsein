import { describe, expect, it } from "vitest";
import { dayOf, rainyDays, weatherOn } from "../src/calendar";
import { seedsIn } from "../src/content/crops";
import { growCrop, plotName, type RawCrop, type Sky } from "../src/garden/growth";

const roomId = "a-room";
/** The first day from March 2026 on which this Room has `weather`, and the day before it doesn't. */
function first(weather: string) {
  for (let d = Date.parse("2026-03-03T00:00:00Z"); ; d += 86_400_000) {
    const day = new Date(d).toISOString().slice(0, 10), before = new Date(d - 86_400_000).toISOString().slice(0, 10);
    if (weatherOn(roomId, day) === weather && weatherOn(roomId, before) !== "rain") return { day, before };
  }
}
const noon = (day: string) => Date.parse(`${day}T12:00:00Z`);
const crop = (day: string, more: Partial<RawCrop> = {}): RawCrop => ({ id: "c", kind: "carrot", by: "alice", at: noon(day), focus: 1000, ...more });
const sky = (day: string, focusTotal: number, tz = "UTC"): Sky => ({ roomId, tz, day, focusTotal });

describe("Crop growth", () => {
  const dry = first("clear").day;

  it("is the Room's Focus since planting, in four stages", () => {
    const at = (grown: number) => growCrop(crop(dry), sky(dry, 1000 + grown));
    expect([0, 33, 34, 66, 67, 99, 100, 5000].map((g) => at(g).stage)).toEqual(["seed", "seed", "sprout", "sprout", "growing", "growing", "ripe", "ripe"]);
    expect([0, 40, 100, 5000].map((g) => at(g).left)).toEqual([100, 60, 0, 0]);
  });

  it("adds waterings", () => {
    expect(growCrop(crop(dry, { boost: 30 }), sky(dry, 1050)).left).toBe(20);
    expect(growCrop(crop(dry, { boost: 20, wateredOn: dry }), sky(dry, 1000)).watered).toBe("water");
    expect(growCrop(crop(dry, { wateredOn: "2026-03-01" }), sky(dry, 1000)).watered).toBeUndefined();
  });

  it("adds 20 for a rainy day after planting, which is that day's watering", () => {
    const { day, before } = first("rain");
    const next = growCrop(crop(before), sky(day, 1000));
    expect([next.left, next.watered]).toEqual([80, "rain"]);
    // Planted on the rainy day itself: nothing added yet, and it can still be watered.
    const same = growCrop(crop(day), sky(day, 1000));
    expect([same.left, same.watered]).toEqual([100, undefined]);
  });

  it("counts every rainy day for as long as it stands, so a ripe crop stays ripe", () => {
    const later = "2026-04-30";
    const rainy = rainyDays(roomId, dry, later);
    expect(rainy).toBeGreaterThan(3);
    expect(growCrop(crop(dry, { kind: "sunflower" }), sky(later, 1000)).left).toBe(Math.max(0, 600 - 20 * rainy));
    expect(growCrop(crop(dry), sky("2027-03-01", 1100)).stage).toBe("ripe");
  });

  it("takes the planting day from the Room's time zone", () => {
    const { day, before } = first("rain");
    // 23:00 UTC the day before is already the rainy day in Auckland, and still the day before in Lima.
    const late = crop(before, { at: Date.parse(`${before}T23:00:00Z`) });
    expect(dayOf(late.at, "Pacific/Auckland")).toBe(day);
    expect(growCrop(late, sky(day, 1000, "Pacific/Auckland")).left).toBe(100);
    expect(growCrop(late, sky(day, 1000, "America/Lima")).left).toBe(80);
  });

  it("never ripens a crop it doesn't know, from a newer client", () => {
    const p = growCrop(crop(dry, { kind: "moon-melon", boost: 100_000 }), sky("2027-03-01", 1_000_000));
    expect([p.stage, p.left]).toEqual(["growing", Infinity]);
  });

  it("counts a watering dated ahead of today as done, as the rules would refuse another", () => {
    expect(growCrop(crop(dry, { wateredOn: "2030-01-01" }), sky(dry, 1000)).watered).toBe("water");
  });

  it("names a Plot, and offers each season its own two seeds beside the year-round three", () => {
    expect(plotName(1)).toBe("Plot 2, empty");
    expect(plotName(1, growCrop(crop(dry, { kind: "tomato" }), sky(dry, 1250)))).toBe("Plot 2, tomato, growing");
    const own = { spring: ["strawberry", "tulip"], summer: ["corn", "blueberry"], autumn: ["pumpkin", "grape"], winter: ["snowdrop", "leek"] } as const;
    for (const [season, two] of Object.entries(own)) expect(seedsIn(season as keyof typeof own)).toEqual(["carrot", "tomato", "sunflower", ...two]);
  });
});
