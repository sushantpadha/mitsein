import { ref, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { roomWith, signInAs, type Person } from "./people";
import { CELLS, replay, type RawTable } from "../src/table/game";

const denied = /permission/i;
const path = (roomId: string) => `rooms/${roomId}/gamesTable`;
const table = async (p: Person, roomId: string) => (await p.store.get(path(roomId))) as RawTable;
const write = (p: Person, roomId: string, value: object | null) => set(ref(p.db, path(roomId)), value);

/** Alice set Othello out and Bob sat down, so it is Bob's move. Cara is in the Room too. */
async function started() {
  const { roomId, people } = await roomWith("alice", "bob", "cara");
  const [alice, bob, cara] = people;
  await alice.client.setOutGame(roomId, "othello");
  await bob.client.sitAtGame(roomId);
  return { roomId, people, alice, bob, cara, t: await table(alice, roomId) };
}
const OPEN = replay("othello").legal[0];
/** The write a mover makes. */
const moved = (t: RawTable, turn: string, over: object = {}) => ({ ...t, log: (t.log ?? "") + CELLS[OPEN], turn, at: serverTimestamp(), ...over });

async function finish(roomId: string, people: Person[]) {
  for (;;) {
    const t = await table(people[0], roomId);
    if (t.over) return t;
    await people.find((p) => p.uid === t.turn)!.client.playMove(roomId, replay(t.game, t.log).legal[0]);
  }
}

describe("the Games table's rules", () => {
  it("a whole game of each is played, and the next one starts the other way round", async () => {
    const { roomId, people, alice, bob } = await started();
    const done = await finish(roomId, people);
    await alice.client.setOutGame(roomId, "four");
    expect(await table(bob, roomId)).toMatchObject({ game: "four", first: alice.uid, turn: alice.uid, n: done.n + 1, last: { first: bob.uid, log: done.log } });
    await finish(roomId, people);
    await bob.client.setOutGame(roomId, "othello");
    expect(await table(bob, roomId)).toMatchObject({ first: bob.uid, n: done.n + 2, last: { game: "four", first: alice.uid } });
    await bob.client.clearGame(roomId);
    expect(await table(bob, roomId)).toBeNull();
  });

  it("only the Member whose turn it is moves, one move added to the log", async () => {
    const { roomId, alice, bob, cara, t } = await started();
    const stranger = await signInAs("mallory");
    for (const p of [alice, cara, stranger]) await expect(write(p, roomId, moved(t, alice.uid))).rejects.toThrow(denied);
    await expect(write(bob, roomId, moved(t, alice.uid, { log: CELLS[OPEN] + CELLS[OPEN] }))).rejects.toThrow(denied);
    await expect(write(bob, roomId, moved(t, cara.uid))).rejects.toThrow(denied);
    await expect(write(bob, roomId, moved(t, alice.uid, { host: bob.uid }))).rejects.toThrow(denied);
    await expect(write(bob, roomId, moved(t, alice.uid, { game: "four" }))).rejects.toThrow(denied);
    await expect(write(bob, roomId, moved(t, alice.uid, { extra: 1 }))).rejects.toThrow(denied);
    await expect(write(bob, roomId, moved(t, alice.uid, { at: 1 }))).rejects.toThrow(denied);
    await expect(update(ref(bob.db, path(roomId)), { turn: alice.uid })).rejects.toThrow(denied);
    await write(bob, roomId, moved(t, alice.uid));
    // What is played stays played.
    const after = await table(bob, roomId);
    await expect(write(alice, roomId, { ...after, log: "00", turn: bob.uid, at: serverTimestamp() })).rejects.toThrow(denied);
  });

  it("a waiting seat is taken once, by another Member, with the first move where it belongs", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "cara");
    const [alice, bob, cara] = people;
    await expect(write(bob, roomId, { game: "othello", host: alice.uid, n: 1, at: serverTimestamp() })).rejects.toThrow(denied);
    await expect(write(bob, roomId, { game: "chess", host: bob.uid, n: 1, at: serverTimestamp() })).rejects.toThrow(denied);
    await alice.client.setOutGame(roomId, "othello");
    const t = await table(alice, roomId);
    const sit = (p: Person, over: object = {}) => ({ ...t, guest: p.uid, first: p.uid, turn: p.uid, at: serverTimestamp(), ...over });
    await expect(write(alice, roomId, sit(alice))).rejects.toThrow(denied);
    await expect(write(bob, roomId, sit(cara))).rejects.toThrow(denied);
    await expect(write(bob, roomId, sit(bob, { first: alice.uid, turn: alice.uid }))).rejects.toThrow(denied);
    await expect(write(bob, roomId, sit(bob, { log: CELLS[OPEN] }))).rejects.toThrow(denied);
    // Someone else can't take it over or put it away while it waits.
    await expect(write(bob, roomId, { game: "four", host: bob.uid, n: 2, at: serverTimestamp() })).rejects.toThrow(denied);
    await expect(write(bob, roomId, null)).rejects.toThrow(denied);
    await write(bob, roomId, sit(bob));
    await expect(write(cara, roomId, sit(cara))).rejects.toThrow(denied);
  });

  it("a running game is its players' alone, until one of them leaves", async () => {
    const { roomId, alice, bob, cara, t } = await started();
    await expect(write(cara, roomId, null)).rejects.toThrow(denied);
    await expect(write(cara, roomId, { game: "four", host: cara.uid, n: t.n + 1, at: serverTimestamp() })).rejects.toThrow(denied);
    // Nor is it started over by one of the two before it ends.
    await expect(write(alice, roomId, { ...t, first: alice.uid, turn: alice.uid, n: t.n + 1, at: serverTimestamp() })).rejects.toThrow(denied);
    await bob.client.leaveRoom(roomId);
    await cara.client.setOutGame(roomId, "four");
    expect(await table(cara, roomId)).toMatchObject({ host: cara.uid });
  });
});
