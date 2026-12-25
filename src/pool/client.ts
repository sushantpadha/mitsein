// Pool's writes, spread into the Room client. It lives at top-level `pool/$roomId`, as Football does, so it
// doesn't stream with the whole Room. Only the Member whose turn it is writes a shot, and the same write moves the turn
// on (`database.rules.json`); everyone's screen shows what that Member's screen rolled.
import { serverTimestamp, type Store } from "../store";
import { canStart, paused, type Team } from "../team-match";
import { teamMatchWrites } from "../team-match-client";
import { TUNING, type Aim } from "./physics";
import { makeShot, shotsOf, standingOf, turnAfter, type Available, type RawPool, type RawShot, type RawTurn } from "./play";

const state = (roomId: string) => `pool/${roomId}/state`;

export function poolClient(store: Store, uid: () => string) {
  const turnOf = (kicker: string, n: number, k: number, extra: Partial<RawTurn> = {}) => ({ n, k, kicker, at: serverTimestamp(), ...extra });
  const lobby = teamMatchWrites(store, uid, "pool", { clear: ["shots", "turn", "abandoned"] });
  const read = (roomId: string) => lobby.read<RawPool>(roomId);

  const client = {
    /** Streams pool's public state (empty when there is none). Returns unsubscribe. */
    watchPool: (roomId: string, on: (s: RawPool) => void, onError?: (e: Error) => void) => lobby.watch(roomId, on, onError),
    /** Opens a lobby if there is none or the last match is over (its teams are kept); does nothing if one is open. */
    openPoolLobby: (roomId: string) => lobby.openLobby(roomId, "pool match"),
    /** Puts me on a team, or off with null, opening the lobby if need be. Only before the match starts. */
    choosePoolTeam: (roomId: string, team: Team | null) => lobby.chooseTeam(roomId, "pool match", team),
    /** Ends the match: `abandoned` with no winner, which only "End the match" asks for. */
    endPool: (roomId: string, abandoned = false) => lobby.end(roomId, abandoned),

    /** Starts the match from the lobby: red breaks. `available` is who may play now. */
    async startPool(roomId: string, available: Available): Promise<void> {
      const s = await read(roomId);
      if (s.phase !== "lobby" || !canStart(s.teams ?? {}, available)) throw new Error("not ready to start");
      const up = turnAfter(s, available);
      if (!up) throw new Error("not ready to start");
      await store.update({ [`${state(roomId)}/phase`]: "play", [`${state(roomId)}/turn`]: turnOf(up.kicker, 0, 0) }, { [`${state(roomId)}/phase`]: "lobby" });
    },

    /**
     * My shot: rolls it on the table as it stands (with the white ball where I placed it, if I had it in hand), stores the
     * aim, the power, the first ball hit, the order balls fell in and where every ball ended, and moves the turn on (or
     * ends the match) in the same write. Refused when the turn has moved on.
     */
    async poolShoot(roomId: string, s: RawPool, aim: Aim, available: Available, cue?: { x: number; y: number }): Promise<void> {
      const t = s.turn;
      if (!t || t.kicker !== uid() || s.phase !== "play") throw new Error("not my turn");
      const { shot } = makeShot(s, t.kicker, aim, cue);
      const after: RawPool = { ...s, shots: Object.fromEntries([...shotsOf(s), { ...shot, k: t.k }].map((x) => [x.k, x])) };
      const changes: Record<string, unknown> = { [`${state(roomId)}/shots/${t.k}`]: shot };
      if (standingOf(after).winner) changes[`${state(roomId)}/phase`] = "over";
      else {
        // A team that is away still gets its turn, and the match waits for it.
        const next = t.k + 1 < TUNING.maxShots ? (turnAfter(after, available) ?? turnAfter(after, () => true)) : null;
        if (next) changes[`${state(roomId)}/turn`] = turnOf(next.kicker, t.n + 1, t.k + 1);
        else Object.assign(changes, { [`${state(roomId)}/phase`]: "over", [`${state(roomId)}/abandoned`]: true });
      }
      await store.update(changes, { [`${state(roomId)}/turn/n`]: t.n, [`${state(roomId)}/phase`]: "play" });
    },

    /**
     * Hands a stuck turn on: a shooter who has left the table, or has waited past the limit since `since`, is replaced by
     * the next in their team. With nobody to take over, the match waits.
     */
    async skipPoolTurn(roomId: string, s: RawPool, available: Available, now: number, since = 0): Promise<void> {
      const t = s.turn;
      if (!t || paused(s.teams ?? {}, available)) return;
      const out: Record<string, true> = { ...t.out, ...(now > Math.max(t.at, since) + TUNING.turnMs ? { [t.kicker]: true as const } : {}) };
      const next = turnAfter(s, available, out);
      if (!next) return;
      await store.update({ [`${state(roomId)}/turn`]: turnOf(next.kicker, t.n + 1, t.k, Object.keys(out).length ? { out } : {}) }, { [`${state(roomId)}/turn/n`]: t.n });
    },
  };
  return client;
}
