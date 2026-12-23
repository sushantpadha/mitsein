import { describe, expect, it } from "vitest";
import { addDays, seasonOf } from "../src/calendar";
import { seasons } from "../src/content/weather";
import { collectionGroups } from "../src/content/collection";
import { produce, stages, unknownItem } from "../src/content/crop-art";
import { cropOf, crops, seedsIn, type Crop, type CropKind } from "../src/content/crops";
import { fish } from "../src/content/fish";
import { STAGES } from "../src/garden/growth";
import { advance, now, roomWith } from "./memory-people";

const kinds = Object.keys(crops) as CropKind[];

describe("The crop table", () => {
  it("has art for every stage and the Pantry of every crop, and a Collection entry", () => {
    const entries = collectionGroups()[0].entries.map((e) => e.kind);
    expect(entries).toEqual(kinds);
    for (const k of kinds) {
      expect(stages[k], k).toHaveLength(STAGES.length);
      for (const art of [...stages[k], produce[k]]) expect(art, k).toContain("<rect");
      expect(produce[k], k).not.toBe(unknownItem);
      expect(Object.hasOwn(fish, k), `${k} is a fish too`).toBe(false);
    }
    // Only the seed looks alike.
    const grown = kinds.flatMap((k) => [...stages[k].slice(1), produce[k]]);
    expect(new Set(grown).size).toBe(grown.length);
  });

  it("offers five seeds in every season, with a flower of its own in spring and winter", () => {
    for (const season of seasons) expect(seedsIn(season), season).toHaveLength(5);
    for (const season of ["spring", "winter"] as const) expect(seedsIn(season).some((k) => (cropOf(k) as Crop).seasons && cropOf(k)!.flower), season).toBe(true);
    for (const k of kinds) expect(crops[k].minutes).toBeGreaterThanOrEqual(80);
    for (const k of kinds) expect(crops[k].minutes).toBeLessThanOrEqual(600);
  });
});

describe("A seasonal crop", () => {
  it("keeps growing after its season, and is harvested", async () => {
    const { roomId, people: [alice, bob] } = await roomWith("alice", "bob");
    const day = async () => (await alice.see(roomId, () => true, now)).day;
    while (seasonOf(await day()) !== "spring") advance(24 * 3_600_000);
    await alice.client.plant(roomId, 0, "strawberry");
    const planted = await day();
    advance(7 * 24 * 3_600_000);
    expect(seasonOf(await day())).toBe("summer");
    expect(await day()).toBe(addDays(planted, 7));
    await expect(alice.client.plant(roomId, 1, "strawberry")).rejects.toThrow("season");
    await alice.store.set(`rooms/${roomId}/focusTotal`, crops.strawberry.minutes);
    const ripe = await bob.see(roomId, (v) => v.plots[0]?.stage === "ripe", now);
    expect(await bob.client.harvest(roomId, 0, ripe.plots[0]!.id)).toBe("harvested");
    const after = await alice.see(roomId, (v) => v.pantry.length === 1 && !!v.found.strawberry, now);
    expect(after.pantry[0].kind).toBe("strawberry");
  });
});
