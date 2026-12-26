import { describe, expect, it } from "vitest";
import { advance, roomWith, signInAs, type Person } from "./memory-people";
import { CELLS, free, replay, resultDue, gameSig, STALE, tableCall, type GameKind, type RawTable } from "../src/table/game";

const at = (col: number, row: number, cols = 6) => row * cols + col;
const log = (...cells: number[]) => cells.map((c) => CELLS[c]).join("");

/** A game played to its end, always taking the legal move `pick` of the way along. */
function playOut(kind: GameKind, pick: number) {
  let moves = "";
  for (let p = replay(kind); !p.over; p = replay(kind, moves)) moves += CELLS[p.legal[Math.floor(p.legal.length * pick) % p.legal.length]];
  return { moves, end: replay(kind, moves) };
}

describe("Othello, 6 by 6", () => {
  it("opens with four pieces and four moves for whoever starts", () => {
    const p = replay("othello");
    expect(p.count).toEqual([2, 2]);
    expect(p.legal).toEqual([at(2, 1), at(1, 2), at(4, 3), at(3, 4)]);
    expect(p.next).toBe(0);
  });

  it("turns over what a move traps and passes the turn", () => {
    const p = replay("othello", log(at(2, 1)));
    expect(p.turned).toEqual([at(2, 2)]);
    expect(p.count).toEqual([4, 1]);
    expect(p.next).toBe(1);
  });

  it("stops at a move the game doesn't allow", () => {
    expect(replay("othello", log(at(0, 0), at(2, 1))).moves).toBe(0);
  });

  it("always ends, keeps the turn when the other side has no move, and counts the winner", () => {
    let passes = 0;
    for (let i = 0; i < 20; i++) {
      const { moves, end } = playOut("othello", i / 20);
      expect(end.over).toBe(true);
      expect(moves.length).toBeLessThanOrEqual(32);
      expect(end.winner).toBe(end.count[0] === end.count[1] ? undefined : end.count[0] > end.count[1] ? 0 : 1);
      for (let n = 1; n < moves.length; n++) passes += Number(replay("othello", moves.slice(0, n)).passed);
    }
    expect(passes).toBeGreaterThan(0);
  });
});

describe("Drop four, 7 by 6", () => {
  const floor = (col: number, up = 0) => at(col, 5 - up, 7);

  it("lets a piece land only on the floor or on another", () => {
    expect(replay("four").legal).toEqual([0, 1, 2, 3, 4, 5, 6].map((c) => floor(c)));
    expect(replay("four", log(floor(3))).legal).toContain(floor(3, 1));
    expect(replay("four", log(floor(3, 2))).moves).toBe(0);
  });

  it("is won by four in a row, and takes no move after", () => {
    const moves = log(floor(0), floor(0, 1), floor(1), floor(1, 1), floor(2), floor(2, 1), floor(3));
    const p = replay("four", moves);
    expect(p).toMatchObject({ over: true, winner: 0, legal: [] });
    expect([...p.line].sort()).toEqual([floor(0), floor(1), floor(2), floor(3)].sort());
    expect(replay("four", moves + CELLS[floor(4)]).moves).toBe(7);
  });

  it("is a draw when it fills with no four", () => {
    // Columns filled two at a time, so no run reaches four.
    const order = [0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 2, 3, 2, 3, 2, 3, 3, 2, 3, 2, 3, 2, 4, 5, 4, 5, 4, 5, 5, 4, 5, 4, 5, 4, 6, 6, 6, 6, 6, 6];
    const up = Array(7).fill(0);
    const p = replay("four", log(...order.map((c) => floor(c, up[c]++))));
    expect(p.moves).toBe(42);
    expect(p.over).toBe(true);
    expect(p.winner).toBeUndefined();
  });
});

const table = async (p: Person, roomId: string) => (await p.store.get(`rooms/${roomId}/gamesTable`)) as RawTable;
/** Whoever's turn it is plays their first legal move, until the game is over. */
async function finish(roomId: string, people: Person[]) {
  for (;;) {
    const t = await table(people[0], roomId);
    if (t.over) return t;
    await people.find((p) => p.uid === t.turn)!.client.playMove(roomId, replay(t.game, t.log).legal[0]);
  }
}

describe("the Games table", () => {
  it("starts when the second person sits down, who moves first", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.setOutGame(roomId, "othello");
    const waiting = await bob.see(roomId, (v) => !!v.gamesTable);
    expect(tableCall(waiting.gamesTable, bob.uid, new Set([alice.uid, bob.uid]), 0)).toBe("waiting");
    await expect(alice.client.sitAtGame(roomId)).rejects.toThrow();
    await bob.client.sitAtGame(roomId);
    expect(await table(alice, roomId)).toMatchObject({ host: alice.uid, guest: bob.uid, first: bob.uid, turn: bob.uid, n: 1 });
    await expect(alice.client.playMove(roomId, replay("othello").legal[0])).rejects.toThrow();
    await expect(bob.client.playMove(roomId, 0)).rejects.toThrow();
    await bob.client.playMove(roomId, replay("othello").legal[0]);
    const mine = await alice.see(roomId, (v) => v.gamesTable?.turn === alice.uid);
    expect(tableCall(mine.gamesTable, alice.uid, new Set([alice.uid, bob.uid]), 0)).toBe("turn");
  });

  it("swaps who starts each game, and keeps the last result on the next one", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.setOutGame(roomId, "othello");
    await bob.client.sitAtGame(roomId);
    const done = await finish(roomId, people);
    const ids = new Set([alice.uid, bob.uid]);
    expect(tableCall(done, alice.uid, ids, 0)).toBe("over");
    expect(tableCall(done, alice.uid, ids, done.at)).toBeUndefined();

    // Played again by one of the two, it starts at once, the other way round.
    await bob.client.setOutGame(roomId, "four");
    const next = await table(alice, roomId);
    expect(next).toMatchObject({ game: "four", host: alice.uid, guest: bob.uid, first: alice.uid, turn: alice.uid, n: 2, last: { game: "othello", first: bob.uid, other: alice.uid, log: done.log } });
    expect(next.log).toBeUndefined();

    // Put away and set out afresh, whoever sits down starts.
    await bob.client.clearGame(roomId);
    await bob.client.setOutGame(roomId, "four");
    await alice.client.sitAtGame(roomId);
    expect((await table(alice, roomId)).first).toBe(alice.uid);
  });

  it("is free again once it is over, a player has left, or it is long left", async () => {
    const { roomId, people } = await roomWith("alice", "bob", "cara");
    const [alice, bob, cara] = people;
    await alice.client.setOutGame(roomId, "four");
    await bob.client.sitAtGame(roomId);
    await expect(cara.client.setOutGame(roomId, "othello")).rejects.toThrow();
    await expect(cara.client.sitAtGame(roomId)).rejects.toThrow();
    const t = await table(cara, roomId);
    const ids = new Set([alice.uid, bob.uid, cara.uid]);
    expect(free(t, ids, t.at + STALE)).toBe(false);
    advance(STALE + 1);
    expect(free(t, ids, t.at + STALE + 1)).toBe(true);
    await bob.client.leaveRoom(roomId);
    await cara.client.setOutGame(roomId, "othello");
    expect(await table(cara, roomId)).toMatchObject({ host: cara.uid, n: 2 });
  });

  it("leaves a game set out since alone, when a slow press was about the one before", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.setOutGame(roomId, "othello");
    const shown = (await table(alice, roomId)).at;
    await alice.client.clearGame(roomId, shown);
    // The test's clock moves with each write, so the next game has its own time.
    await alice.client.setOutGame(roomId, "four");
    await alice.client.clearGame(roomId, shown);
    expect(await table(alice, roomId)).toMatchObject({ game: "four" });
    await expect(bob.client.sitAtGame(roomId, shown)).rejects.toThrow();
  });

  it("does not ask a newcomer to a two-player game for anything", async () => {
    const { roomId, people } = await roomWith("alice", "bob");
    const [alice, bob] = people;
    await alice.client.setOutGame(roomId, "four");
    await bob.client.sitAtGame(roomId);
    const cara = await signInAs("cara");
    expect(tableCall(await table(alice, roomId), cara.uid, new Set([alice.uid, bob.uid, cara.uid]), 0)).toBeUndefined();
  });
});

describe("the last game's result", () => {
  const last = { game: "four" as const, first: "a", other: "b", log: "0101010" };
  it("waits for each of its players to see it, however far the rematch has got", () => {
    expect(resultDue(last, "b", "")).toBe(true);
    expect(resultDue(last, "b", gameSig(last))).toBe(false);
    expect(resultDue({ ...last, log: "1010101" }, "b", gameSig(last))).toBe(true);
    expect(resultDue(last, "c", "")).toBe(false);
    expect(resultDue(undefined, "a", "")).toBe(false);
  });
});
