import { get, goOffline, ref, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs, type Person } from "./people";

const denied = /permission/i;
const entry = (roomId: string, p: Person, game = "pool") => `rooms/${roomId}/atTable/${game}/${p.uid}/tab`;
const seated = async (p: Person, roomId: string) => (await get(ref(p.db, `rooms/${roomId}/atTable`))).val();

describe("the record of who is at the table", () => {
  it("is each Member's own to write and clear, and every Member reads it", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const stranger = await signInAs("mallory");
    await set(ref(alice.db, entry(roomId, alice)), true);
    expect(await seated(bob, roomId)).toEqual({ pool: { [alice.uid]: { tab: true } } });
    await expect(set(ref(bob.db, entry(roomId, alice)), null)).rejects.toThrow(denied);
    await expect(set(ref(bob.db, entry(roomId, alice, "flick")), true)).rejects.toThrow(denied);
    await expect(set(ref(stranger.db, entry(roomId, stranger)), true)).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `rooms/${roomId}/atTable`), null)).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `rooms/${roomId}/atTable/pool`), null)).rejects.toThrow(denied);
    await set(ref(alice.db, entry(roomId, alice)), null);
    expect(await seated(bob, roomId)).toBeNull();
  });

  it("takes nothing but a seat at a game that has a table", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    const mine = `rooms/${roomId}/atTable/pool/${alice.uid}`;
    for (const junk of [false, 1, "pool", { deep: true }]) await expect(set(ref(alice.db, `${mine}/tab`), junk)).rejects.toThrow(denied);
    for (const junk of [true, "x", 5]) await expect(set(ref(alice.db, mine), junk)).rejects.toThrow(denied);
    await expect(set(ref(alice.db, entry(roomId, alice, "tower")), true)).rejects.toThrow(denied);
    await expect(set(ref(alice.db, entry(roomId, alice, "chess")), true)).rejects.toThrow(denied);
  });

  // Desk Hop's seat, held while its screen waits for a partner (#117).
  it("takes my own seat at Desk Hop, and nobody else's or anything else there", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await set(ref(alice.db, entry(roomId, alice, "hop")), true);
    for (const by of [null, true, false]) await expect(set(ref(bob.db, entry(roomId, alice, "hop")), by)).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `rooms/${roomId}/atTable/hop`), null)).rejects.toThrow(denied);
    for (const junk of [false, 1, "hop", { deep: true }]) await expect(set(ref(bob.db, entry(roomId, bob, "hop")), junk)).rejects.toThrow(denied);
    await set(ref(alice.db, entry(roomId, alice, "hop")), null);
  });

  it("is written by the client, and the server clears it when the connection drops", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const bobsGame = `rooms/${roomId}/atTable/flick/${bob.uid}`;
    bob.client.sitAtTable(roomId, "flick");
    const until = async (pred: (v: unknown) => boolean) => {
      for (let i = 0; i < 100; i++) {
        if (pred((await get(ref(alice.db, bobsGame))).val())) return;
        await new Promise((r) => setTimeout(r, 30));
      }
      throw new Error("never");
    };
    await until((v) => v !== null);
    goOffline(bob.db);
    await until((v) => v === null);
  });

  it("goes when its Member leaves the Room", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await set(ref(bob.db, entry(roomId, bob)), true);
    await bob.client.leaveRoom(roomId);
    expect(await seated(alice, roomId)).toBeNull();
  });
});

for (const game of ["pool", "flick"] as const)
  describe(`${game}: handing the turn on from someone who left the table`, () => {
    it("is refused while they sit there, and allowed once they've stood up", async () => {
      const { roomId, people } = await roomWith("alice", "bob", "cara");
      const [alice, bob, cara] = people;
      const state = `${game}/${roomId}/state`;
      for (const [p, team] of [[alice, "red"], [cara, "red"], [bob, "blue"]] as const)
        await (game === "pool" ? p.client.choosePoolTeam(roomId, team) : p.client.chooseFlickTeam(roomId, team));
      await update(ref(alice.db), { [`${state}/phase`]: "play", [`${state}/turn`]: { n: 0, k: 0, kicker: alice.uid, at: serverTimestamp() } });
      await alice.client.connect(roomId, "desktop").markActive();
      await set(ref(alice.db, entry(roomId, alice, game)), true);
      const next = { n: 1, k: 0, kicker: cara.uid, at: serverTimestamp() };
      for (const p of [bob, cara]) await expect(set(ref(p.db, `${state}/turn`), next)).rejects.toThrow(denied);
      // At the other game's table is not at this one.
      await set(ref(alice.db, entry(roomId, alice, game === "pool" ? "flick" : "pool")), true);
      await set(ref(alice.db, entry(roomId, alice, game)), null);
      await set(ref(cara.db, `${state}/turn`), next);
    });
  });

describe("Add 5 minutes", () => {
  it("is taken on a joined Break whose host has left the Room", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.startBreak(roomId, "pool");
    await bob.client.joinBreak(roomId, alice.uid, "pool");
    await alice.client.leaveRoom(roomId);
    const path = ref(bob.db, `rooms/${roomId}/timers/${bob.uid}`);
    const before = (await get(path)).val();
    await bob.client.addBreakTime(roomId, "pool");
    expect((await get(path)).val().endsAt).toBe(before.endsAt + 5 * 60_000);
  });
});
