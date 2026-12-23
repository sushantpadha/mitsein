import { ref, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs } from "./people";

const denied = /permission/i;

describe("time zone rules", () => {
  it("accept a new Room's zone, which other Members see, and never let it change or go", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const tz = (await bob.see(roomId, (v) => v.members.length === 2)).tz;
    const meta = `rooms/${roomId}/meta`;
    for (const who of [alice, bob]) {
      await expect(set(ref(who.db, `${meta}/tz`), "Etc/GMT+12")).rejects.toThrow(denied);
      await expect(set(ref(who.db, `${meta}/tz`), null)).rejects.toThrow(denied);
      await expect(update(ref(who.db, meta), { tz: null, name: "x" })).rejects.toThrow(denied);
    }
    const all = (await alice.store.get(meta)) as Record<string, unknown>;
    const { tz: _, ...without } = all;
    await expect(set(ref(bob.db, meta), without)).rejects.toThrow(denied);
    // The rest of meta can still change.
    await set(ref(bob.db, `${meta}/name`), "Still ours");
    expect((await alice.see(roomId, (v) => v.name === "Still ours")).tz).toBe(tz);
  });

  it("let a Member, and nobody else, give an old Room its zone, if it is plausible", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice] = people;
    const path = `rooms/${roomId}/meta/tz`;
    // Only the emulator's admin could make a Room without one, so make one as a client from before zones would.
    const old = await signInAs("olga");
    const oldRoom = `old-${roomId}`;
    await update(ref(old.db), {
      [`rooms/${oldRoom}`]: {
        meta: { name: "old", createdAt: Date.now(), joinKey: `key-${roomId}` },
        desks: { 0: old.uid },
        members: { [old.uid]: { desk: "0", joinedAt: Date.now(), joinKey: `key-${roomId}` } },
      },
    });
    const zone = ref(old.db, `rooms/${oldRoom}/meta/tz`);
    await expect(set(ref(alice.db, `rooms/${oldRoom}/meta/tz`), "Europe/Paris")).rejects.toThrow(denied);
    for (const bad of ["", "x".repeat(65), "has space", "<script>", 5, true, { a: "b" }]) await expect(set(zone, bad)).rejects.toThrow(denied);
    await set(zone, "America/Argentina/Buenos_Aires");
    await expect(set(zone, "Europe/Paris")).rejects.toThrow(denied);
    await expect(set(ref(alice.db, path), "Europe/Paris/")).rejects.toThrow(denied);
  });
});
