import { describe, expect, it } from "vitest";
import { roomWith } from "./memory-people";
import { BOTTLE_FULL, MUG_FULL } from "../src/room-client";
import type { RoomView } from "../src/view-model";

const member = (v: RoomView, uid: string) => v.members.find((m) => m.uid === uid)!;

describe("Drinking by sips", () => {
  it("every new Member gets a full Mug and Water Bottle", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const v = await people[0].see(roomId, (v) => v.members.length === 2);
    for (const m of v.members) {
      expect(m.mug).toMatchObject({ sips: MUG_FULL, level: 1 });
      expect(m.bottle).toMatchObject({ sips: BOTTLE_FULL, level: 1 });
    }
  });

  it("an empty drink stays empty", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    for (let i = 0; i < BOTTLE_FULL + 2; i++) await alice.client.sip(roomId, "bottle");
    const v = await alice.see(roomId, (v) => member(v, alice.uid).bottle.sips === 0);
    expect(member(v, alice.uid).bottle.level).toBe(0);
  });
});
