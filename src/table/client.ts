// The Games table's writes, spread into the Room client. One node, `rooms/$room/gamesTable`, written whole each time, so
// the rules can hold each write to one kind of change. Two racing writes: one lands.
import { serverTimestamp, type Store } from "../store";
import { CELLS, firstMover, free, games, otherPlayer, plays, replay, type GameKind, type PastGame, type RawTable } from "./game";

export function gamesTableClient(store: Store, uid: () => string) {
  const path = (roomId: string) => `rooms/${roomId}/gamesTable`;
  const read = async (roomId: string): Promise<RawTable | undefined> => (await store.get(path(roomId))) ?? undefined;
  /** Writes `next` over `old`; refused if the table has changed since `old` was read. */
  const write = (roomId: string, old: RawTable | undefined, next: object | null) => store.update({ [path(roomId)]: next }, { [`${path(roomId)}/at`]: old?.at ?? null });
  const membersOf = async (roomId: string) => new Set(Object.keys((await store.get(`rooms/${roomId}/members`)) ?? {}));
  const past = (t: RawTable): PastGame | undefined =>
    t.over && t.first && t.guest ? { game: t.game, first: t.first, other: otherPlayer(t, t.first)!, log: t.log ?? "" } : t.last;

  return {
    /**
     * Sets `game` out on a free table and sits me down to wait for someone. After a game of mine whose other player is
     * still here, it starts at once with the same two, and whoever didn't move first last time does now.
     */
    async setOutGame(roomId: string, game: GameKind): Promise<void> {
      const t = await read(roomId), me = uid(), members = await membersOf(roomId);
      if (!free(t, members, store.now())) throw new Error("a game is on the table");
      const n = (t?.n ?? 0) + 1, last = t && past(t), at = serverTimestamp();
      const them = t?.over && plays(t, me) ? otherPlayer(t, me) : undefined;
      if (t && them && members.has(them)) {
        const first = otherPlayer(t, t.first!)!;
        return write(roomId, t, { game, host: t.host, guest: t.guest, first, turn: first, n, at, ...(last && { last }) });
      }
      await write(roomId, t, { game, host: me, n, at, ...(last && { last }) });
    },

    /** Sits down across from whoever set a game out, which starts it. */
    async sitAtGame(roomId: string, at?: number): Promise<void> {
      const t = await read(roomId), me = uid();
      // `at` is the game I was shown: another one set out meanwhile isn't what I agreed to.
      if (!t || t.guest || t.host === me || (at !== undefined && t.at !== at)) throw new Error("no seat to take");
      const first = firstMover(t.host, me, t.last);
      await write(roomId, t, { ...t, guest: me, first, turn: first, at: serverTimestamp() });
    },

    /** Plays `cell` on my turn. The turn passes to whoever can move next. */
    async playMove(roomId: string, cell: number): Promise<void> {
      const t = await read(roomId), me = uid();
      if (!t?.guest || t.over || t.turn !== me) throw new Error("not my turn");
      const before = replay(t.game, t.log);
      if (!before.legal.includes(cell) || cell >= games[t.game].cols * games[t.game].rows) throw new Error("not a move");
      const log = (t.log ?? "") + CELLS[cell];
      const after = replay(t.game, log);
      const turn = after.next === before.next ? me : otherPlayer(t, me)!;
      await write(roomId, t, { ...t, log, turn, at: serverTimestamp(), ...(after.over && { over: true }) });
    },

    /** Puts the game away: a player any time, anyone once the table is free. */
    async clearGame(roomId: string, at?: number): Promise<void> {
      const shown = at ?? (await read(roomId))?.at;
      // A transaction, so a slow press can't take away a game set out since.
      await store.transaction(path(roomId), (t: RawTable | null) => (t === null || t.at === shown ? null : undefined));
    },
  };
}
