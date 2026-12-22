import { describe, expect, it } from "vitest";
import { serverTimestamp } from "../src/store";
import { roomWith } from "./memory-people";
import { drinkGroups, drinkInfo, drinkKinds } from "../src/drinks";
import { physicalSentence } from "../src/inbox";
import { MUG_FULL } from "../src/room-client";
import type { RoomView } from "../src/view-model";

const member = (v: RoomView, uid: string) => v.members.find((m) => m.uid === uid)!;

describe("Drinks", () => {
  it("there are eight, four hot and four cold", () => {
    expect(drinkKinds).toHaveLength(8);
    expect(drinkKinds.filter((d) => drinkInfo[d].hot)).toEqual(["coffee", "tea", "cocoa", "matcha"]);
  });

  it("the Drink choice groups them under Hot and Cold, so temperature never rests on colour", () => {
    expect(drinkGroups).toEqual([
      ["Hot", ["coffee", "tea", "cocoa", "matcha"]],
      ["Cold", ["lemonade", "berry-juice", "milk", "iced-tea"]],
    ]);
  });

  it("a new Mug holds coffee, and a Mug with no Drink record reads as coffee", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.see(roomId, (v) => member(v, bob.uid)?.mug.drink === "coffee");
    await bob.store.set(`rooms/${roomId}/mugs/${bob.uid}`, { level: MUG_FULL, refilledAt: serverTimestamp() });
    const v = await alice.see(roomId, (v) => member(v, bob.uid).mug.drink === "coffee");
    expect(member(v, bob.uid).mug.sips).toBe(MUG_FULL);
  });

  it("each Drink is hot or cold, and an Offline Member's Mug is cooled", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await bob.client.refill(roomId, "iced-tea");
    const v = await alice.see(roomId, (v) => member(v, bob.uid).mug.drink === "iced-tea");
    expect(drinkInfo[member(v, bob.uid).mug.drink].hot).toBe(false);
    expect(member(v, bob.uid).mug.cooled).toBe(true);
    bob.client.connect(roomId, "desktop");
    await alice.see(roomId, (v) => !member(v, bob.uid).mug.cooled);
  });

  it("Fill Mug carries the sender's Drink, even onto a full Mug", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.refill(roomId, "matcha");
    await alice.client.sendPhysical(roomId, bob.uid, "fill-mug");
    const v = await bob.see(roomId, (v) => v.physical.length === 1);
    expect(member(v, bob.uid).mug).toMatchObject({ drink: "matcha", sips: MUG_FULL });
    expect(v.physical[0]).toMatchObject({ kind: "fill-mug", drink: "matcha" });
    await alice.client.sendPhysical(roomId, bob.uid, "fill-mug", "milk");
    await bob.see(roomId, (v) => member(v, bob.uid).mug.drink === "milk" && v.physical.length === 2);
  });

  it("Inbox text names the Drink", () => {
    expect(physicalSentence("Ana", "fill-mug", "cocoa")).toBe("Ana filled your Mug with hot cocoa");
    expect(physicalSentence("Ana", "fill-mug", "berry-juice")).toBe("Ana filled your Mug with berry juice");
    expect(physicalSentence("Ana", "fill-mug")).toBe("Ana filled your Mug with coffee");
  });
});
