import { ref, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs } from "./people";

const denied = /permission/i;

describe("time zone rules", () => {
  it("accept a new Room's zone, which other Members see; let a Member change it; and refuse a bad zone, a deletion and a non-Member", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await bob.see(roomId, (v) => v.members.length === 2);
    const meta = `rooms/${roomId}/meta`;
    await set(ref(bob.db, `${meta}/tz`), "Etc/GMT+12");
    expect((await alice.see(roomId, (v) => v.tz === "Etc/GMT+12")).tz).toBe("Etc/GMT+12");
    await alice.client.setTimeZone(roomId, "Europe/Paris");
    expect((await bob.see(roomId, (v) => v.tz === "Europe/Paris")).tz).toBe("Europe/Paris");
    for (const who of [alice, bob]) {
      for (const bad of ["", "x".repeat(65), "has space", "<script>", "Europe/Paris/", 5, true, { a: "b" }]) await expect(set(ref(who.db, `${meta}/tz`), bad)).rejects.toThrow(denied);
      await expect(set(ref(who.db, `${meta}/tz`), null)).rejects.toThrow(denied);
      await expect(update(ref(who.db, meta), { tz: null, name: "x" })).rejects.toThrow(denied);
    }
    const all = (await alice.store.get(meta)) as Record<string, unknown>;
    const { tz: _, ...without } = all;
    await expect(set(ref(bob.db, meta), without)).rejects.toThrow(denied);
    const eve = await signInAs("eve");
    await expect(set(ref(eve.db, `${meta}/tz`), "Asia/Tokyo")).rejects.toThrow(denied);
    // The rest of meta can still change.
    await set(ref(bob.db, `${meta}/name`), "Still ours");
    expect((await alice.see(roomId, (v) => v.name === "Still ours")).tz).toBe("Europe/Paris");
  });

  it("let a Member, and nobody else, give an old Room its zone, if it is plausible", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice] = people;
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
    for (const bad of ["", "x".repeat(65), "has space", "<script>", "Europe/Paris/", 5, true, { a: "b" }]) await expect(set(zone, bad)).rejects.toThrow(denied);
    await set(zone, "America/Argentina/Buenos_Aires");
  });
});
