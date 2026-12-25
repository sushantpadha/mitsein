// The welcome basket against the real rules: the gifts are written while the Room is being created, and never after.
import { push, ref, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs, type Person } from "./people";

const denied = /permission/i;
const newId = () => "g".repeat(19) + Math.floor(Math.random() * 10);

async function two() {
  const alice = await signInAs("alice"), bob = await signInAs("bob");
  const { roomId, joinKey } = await alice.client.createRoom("Ours");
  await bob.client.joinRoom(joinKey);
  return { roomId, alice, bob };
}
const gift = (by: Person) => ({ kind: "carrot", by: by.uid, at: serverTimestamp(), gift: true });
const sunflower = (by: Person, focus: number) => ({ id: newId(), kind: "sunflower", by: by.uid, at: serverTimestamp(), focus });

describe("Welcome basket rules", () => {
  it("takes the basket with a new Room, and lets a friend finish, harvest, cook from and send it", async () => {
    const { roomId, alice, bob } = await two();
    const pantry = (await alice.store.get(`rooms/${roomId}/pantry`)) as Record<string, { gift?: true }>;
    expect(Object.values(pantry).filter((x) => x.gift)).toHaveLength(5);
    const crop = await bob.store.get(`rooms/${roomId}/plots/0`);
    expect(crop.focus).toBe(-570);
    expect(await bob.client.water(roomId, 0, crop.id)).toMatch(/watered|done/);
    await bob.client.sendLetter(roomId, alice.uid, "For you", Object.keys(pantry)[0]);
  });

  it.each(["the creator, afterwards", "a second Member"])("refuses %s any gift, loose crop or negative focus", async (who) => {
    const { roomId, alice, bob } = await two();
    const me = who === "a second Member" ? bob : alice;
    const room = (path: string) => ref(me.db, `rooms/${roomId}/${path}`);
    const key = () => push(room("pantry")).key!;
    await expect(set(room(`pantry/${key()}`), gift(me))).rejects.toThrow(denied);
    await expect(set(room(`pantry/${key()}`), { ...gift(me), size: 10 }), "a fish marked as a gift").rejects.toThrow(denied);
    await expect(set(room(`pantry/${key()}`), { kind: "carrot", by: me.uid, at: serverTimestamp() }), "a crop with no Plot").rejects.toThrow(denied);
    await expect(set(room("plots/1"), sunflower(me, -570))).rejects.toThrow(denied);
    await expect(set(room("plots/1"), sunflower(me, -1))).rejects.toThrow(denied);
    await expect(set(room("plots/0/focus"), -571)).rejects.toThrow(denied);
    await expect(set(room("plots/0"), sunflower(me, -570)), "over the gift").rejects.toThrow(denied);
    const had = Object.keys((await me.store.get(`rooms/${roomId}/pantry`)) as object)[0];
    await expect(set(room(`pantry/${had}/gift`), true)).rejects.toThrow(denied);
    await expect(update(ref(me.db, `rooms/${roomId}`), { [`pantry/${key()}`]: gift(me), "plots/2": sunflower(me, -570) })).rejects.toThrow(denied);
  });

  it("holds the Room being created to 30 minutes short, no shorter", async () => {
    const alice = await signInAs("alice");
    const make = (focus: number) => {
      const roomId = push(ref(alice.db, "rooms")).key!;
      return set(ref(alice.db, `rooms/${roomId}`), {
        meta: { name: "x", createdAt: serverTimestamp(), joinKey: "k".repeat(16) },
        desks: { 0: alice.uid },
        members: { [alice.uid]: { desk: "0", joinedAt: serverTimestamp(), joinKey: "k".repeat(16) } },
        plots: { 0: sunflower(alice, focus) },
      });
    };
    await expect(make(-571)).rejects.toThrow(denied);
    await make(-570);
  });
});
