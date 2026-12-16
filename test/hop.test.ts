import { get, ref, serverTimestamp, set } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs, type Person } from "./people";
import type { RawHop } from "../src/room-client";

const denied = /permission/i;

/** Resolves with the first `hop/$roomId` that satisfies `pred`, as `p` sees it. */
const seeHop = (p: Person, roomId: string, pred: (h: RawHop) => boolean) =>
  new Promise<RawHop>((resolve, reject) => {
    const t = setTimeout(() => (stop(), reject(new Error("timed out"))), 5000);
    const stop = p.client.watchHop(
      roomId,
      (h) => {
        if (!pred(h)) return;
        clearTimeout(t);
        queueMicrotask(stop);
        resolve(h);
      },
      reject,
    );
  });

const onHopBreak = async (p: Person, roomId: string) => {
  await p.client.startBreak(roomId);
  await p.client.setBreakActivity(roomId, "hop");
};
const player = { seed: 7, row: 0, col: 5, state: "play" as const, score: 0 };

describe("Desk Hop runs", () => {
  it("a run started on a Break is seen by the other Member, who can then join it", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await onHopBreak(alice, roomId);
    const before = Date.now();
    const run = await alice.client.startHop(roomId, 1234, 3000);
    expect(run.seed).toBe(1234);
    expect(run.startsAt - before).toBeGreaterThan(2000);
    const h = await seeHop(bob, roomId, (h) => h.run?.seed === 1234);
    expect(h.run).toMatchObject({ seed: 1234, by: alice.uid });
    await alice.client.hopMove(roomId, { seed: 1234, row: 3, col: 5, state: "play", score: 3 });
    await bob.client.hopMove(roomId, { seed: 1234, row: 0, col: 4, state: "play", score: 0 });
    const both = await seeHop(alice, roomId, (h) => Object.keys(h.players ?? {}).length === 2);
    expect(both.players![alice.uid]).toMatchObject({ row: 3, score: 3 });
    expect(both.players![bob.uid]).toMatchObject({ col: 4 });
  });

  it("starting a run off a Break is denied", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice] = people;
    await expect(alice.client.startHop(roomId, 5)).rejects.toThrow();
    const run = { seed: 5, startsAt: Date.now() + 3000, by: alice.uid };
    await expect(set(ref(alice.db, `hop/${roomId}/run`), run)).rejects.toThrow(denied);
    await onHopBreak(alice, roomId);
    await set(ref(alice.db, `hop/${roomId}/run`), run);
  });

  it("nobody writes another Member's player or best", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await expect(set(ref(bob.db, `hop/${roomId}/players/${alice.uid}`), { ...player, at: serverTimestamp() })).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `hop/${roomId}/best/${alice.uid}`), 99)).rejects.toThrow(denied);
    await set(ref(bob.db, `hop/${roomId}/players/${bob.uid}`), { ...player, at: serverTimestamp() });
  });

  it("a player's fields are checked", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice] = people;
    const at = serverTimestamp();
    await expect(set(ref(alice.db, `hop/${roomId}/players/${alice.uid}`), { ...player, state: "flying", at })).rejects.toThrow(denied);
    await expect(set(ref(alice.db, `hop/${roomId}/players/${alice.uid}`), { ...player, score: -1, at })).rejects.toThrow(denied);
    await expect(set(ref(alice.db, `hop/${roomId}/players/${alice.uid}`), { ...player, extra: 1, at })).rejects.toThrow(denied);
  });

  it("an opened Gate is recorded on my own record only, as a number", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    const at = serverTimestamp();
    await set(ref(alice.db, `hop/${roomId}/players/${alice.uid}`), { ...player, gates: 2, at });
    const h = await seeHop(bob, roomId, (h) => h.players?.[alice.uid]?.gates === 2);
    expect(h.players![alice.uid].gates).toBe(2);
    await expect(set(ref(alice.db, `hop/${roomId}/players/${alice.uid}`), { ...player, gates: "all", at })).rejects.toThrow(denied);
    await expect(set(ref(alice.db, `hop/${roomId}/players/${alice.uid}`), { ...player, gates: -1, at })).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `hop/${roomId}/players/${alice.uid}`), { ...player, gates: 5, at })).rejects.toThrow(denied);
  });

  it("a best only goes up", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.hopBest(roomId, 10);
    await alice.client.hopBest(roomId, 4);
    let h = await seeHop(bob, roomId, (h) => h.best?.[alice.uid] !== undefined);
    expect(h.best![alice.uid]).toBe(10);
    await expect(set(ref(alice.db, `hop/${roomId}/best/${alice.uid}`), 5)).rejects.toThrow(denied);
    await alice.client.hopBest(roomId, 25);
    h = await seeHop(bob, roomId, (h) => h.best?.[alice.uid] === 25);
    expect(h.best![alice.uid]).toBe(25);
  });

  it("a non-member can't read the run", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    await onHopBreak(people[0], roomId);
    await people[0].client.startHop(roomId, 77);
    const carol = await signInAs("carol");
    await expect(get(ref(carol.db, `hop/${roomId}`))).rejects.toThrow(denied);
    await expect(set(ref(carol.db, `hop/${roomId}/best/${carol.uid}`), 3)).rejects.toThrow(denied);
  });

  it("the run goes when the last Member leaves", async () => {
    const { roomId, people } = await roomWith("alice");
    const [alice] = people;
    await onHopBreak(alice, roomId);
    await alice.client.startHop(roomId, 9);
    await alice.client.hopBest(roomId, 2);
    await alice.client.leaveRoom(roomId);
    // Read as the emulator's admin: the Room is gone, so nobody is a Member any more.
    const res = await fetch(`http://127.0.0.1:9000/hop/${roomId}.json?ns=demo-mitsein-default-rtdb`, { headers: { Authorization: "Bearer owner" } });
    expect(await res.json()).toBeNull();
  });
});
