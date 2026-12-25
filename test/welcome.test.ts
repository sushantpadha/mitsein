import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { crops } from "../src/content/crops";
import { basket } from "../src/garden/basket";
import type { MemoryStore } from "../src/memory-store";
import { roomView, type RoomView } from "../src/view-model";
import { now, signInAs, signInVia, type Person } from "./memory-people";
import { waitFor } from "./shared-people";

const look = (who: Person, roomId: string) => waitFor(who.client, roomId, (s) => roomView(s, who.uid, now()));
async function newRoom() {
  const alice = await signInAs("alice"), bob = await signInAs("bob");
  const { roomId, joinKey } = await alice.client.createRoom("Ours");
  return { alice, bob, roomId, joinKey };
}
const kinds = (v: RoomView) => v.pantry.map((x) => x.kind).sort();

describe("A new Room's welcome basket", () => {
  it("is there before anyone joins: 3 carrots, 2 tomatoes and a sunflower 30 minutes short", async () => {
    const { alice, roomId } = await newRoom();
    const view = await look(alice, roomId);
    expect(kinds(view)).toEqual(["carrot", "carrot", "carrot", "tomato", "tomato"]);
    expect(view.pantry.every((x) => x.gift && x.by === alice.uid)).toBe(true);
    expect(view.plots.filter(Boolean)).toHaveLength(1);
    expect(view.plots[0]).toMatchObject({ kind: "sunflower", by: alice.uid, left: 30, stage: "growing" });
  });

  it("is ripe after one watering from a friend, and harvests like any crop", async () => {
    const { alice, bob, roomId, joinKey } = await newRoom();
    await bob.client.joinRoom(joinKey);
    const id = (await look(bob, roomId)).plots[0]!.id;
    expect(await bob.client.water(roomId, 0, id)).toBe("watered");
    expect((await look(bob, roomId)).plots[0]).toMatchObject({ stage: "ripe", left: 0 });
    expect(await bob.client.harvest(roomId, 0, id)).toBe("harvested");
    const view = await look(alice, roomId);
    expect(view.pantry.find((x) => x.id === id)).toMatchObject({ kind: "sunflower", by: alice.uid });
    expect(view.pantry.find((x) => x.id === id)!.gift).toBeUndefined();
    expect(view.found.sunflower).toMatchObject({ by: alice.uid });
  });

  it("leaves 10 minutes if the planter waters it", async () => {
    const { alice, roomId } = await newRoom();
    const id = (await look(alice, roomId)).plots[0]!.id;
    await alice.client.water(roomId, 0, id);
    expect((await look(alice, roomId)).plots[0]).toMatchObject({ left: 10, watered: "water" });
  });

  it("counts as no find, though a carrot grown later does", async () => {
    const { alice, roomId } = await newRoom();
    let view = await look(alice, roomId);
    await alice.client.backfillFinds(roomId, view.pantry, view.found);
    await alice.client.plant(roomId, 1, "carrot");
    view = await look(alice, roomId);
    expect(view.found).toEqual({});
    await alice.store.set(`rooms/${roomId}/focusTotal`, 100);
    await alice.client.harvest(roomId, 1, view.plots[1]!.id);
    expect((await look(alice, roomId)).found.carrot).toBeDefined();
  });

  it("can be left out, and a refused one doesn't stop the Room from being made", async () => {
    const refusing = (s: MemoryStore) => ({
      ...s,
      update: ((changes, expect) => (JSON.stringify(changes).includes('"gift"') ? Promise.reject(new Error("PERMISSION_DENIED")) : s.update(changes, expect))) as MemoryStore["update"],
    });
    const cara = await signInVia("cara", refusing);
    const { roomId } = await cara.client.createRoom("Ours");
    const view = await look(cara, roomId);
    expect([view.pantry, view.plots.filter(Boolean), view.members.length]).toEqual([[], [], 1]);
    const plain = await cara.client.createRoom("Bare", false);
    expect((await look(cara, plain.roomId)).pantry).toEqual([]);
  });

  it("asks of the rules no more than they allow", () => {
    const rules = JSON.parse(readFileSync("database.rules.json", "utf8"));
    const focus: string = rules.rules.rooms.$roomId.plots.$i.focus[".validate"];
    expect(focus).toContain(`>= ${basket.short - crops[basket.kind].minutes}`);
  });
});
