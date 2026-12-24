// Pool's writes, spread into the Room client. It lives at top-level `pool/$roomId`, as the shootout does, so it
// doesn't stream with the whole Room. Only the Member whose turn it is writes a shot, and the same write moves the turn
// on (`database.rules.json`); everyone's screen shows what that Member's screen rolled.
import { serverTimestamp, type Store } from "../store";
import { canStart, pickShooter, standing, type Team } from "../team-match";
import { teamMatchWrites } from "../team-match-client";
import { roll, toStored, TUNING, type Aim } from "./physics";
import { matchOf, shotsOf, tableNow, turnAfter, type Available, type RawPool, type RawShot, type RawTurn } from "./play";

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
    /** Ends the match: `abandoned` when a team was left empty (no winner). Any Member may. */
    endPool: (roomId: string, abandoned = false) => lobby.end(roomId, abandoned),

    /** Starts the match from the lobby: red shoots first. `available` is who may play now. */
    async startPool(roomId: string, available: Available): Promise<void> {
      const s = await read(roomId);
      if (s.phase !== "lobby" || !canStart(s.teams ?? {}, available)) throw new Error("not ready to start");
      const up = pickShooter({ config: matchOf(s).config, roster: matchOf(s).roster, shots: [] }, available);
      if (!up) throw new Error("not ready to start");
      await store.update({ [`${state(roomId)}/phase`]: "play", [`${state(roomId)}/turn`]: turnOf(up.kicker, 0, 0) }, { [`${state(roomId)}/phase`]: "lobby" });
    },

    /**
     * My shot: rolls it on the table as it stands, stores the aim, the power, where the balls ended and what fell, and
     * moves the turn on (or ends the match) in the same write. Refused when the turn has moved on.
     */
    async poolShoot(roomId: string, s: RawPool, aim: Aim, available: Available): Promise<void> {
      const t = s.turn;
      if (!t || t.kicker !== uid() || s.phase !== "play") throw new Error("not my turn");
      const rolled = roll(tableNow(s), aim);
      const shot: RawShot = {
        team: s.teams![t.kicker],
        kicker: t.kicker,
        ang: aim.ang,
        pw: aim.pw,
        pos: toStored(rolled.balls),
        ...(rolled.potted.length ? { potted: Object.fromEntries(rolled.potted.map((id) => [id, true as const])) } : {}),
      };
      const after: RawPool = { ...s, shots: Object.fromEntries([...shotsOf(s), { ...shot, k: t.k }].map((x) => [x.k, x])) };
      const changes: Record<string, unknown> = { [`${state(roomId)}/shots/${t.k}`]: shot };
      if (standing(matchOf(after)).over) changes[`${state(roomId)}/phase`] = "over";
      else {
        const next = turnAfter(after, available);
        if (next) changes[`${state(roomId)}/turn`] = turnOf(next.kicker, t.n + 1, t.k + 1);
        else Object.assign(changes, { [`${state(roomId)}/phase`]: "over", [`${state(roomId)}/abandoned`]: true });
      }
      await store.update(changes, { [`${state(roomId)}/turn/n`]: t.n });
    },

    /**
     * Hands a stuck turn on: a shooter who isn't available, or has waited past the limit, is replaced by the next in their
     * team. With nobody to take over, a slow Online player is waited for; a team with nobody left ends the match.
     */
    async skipPoolTurn(roomId: string, s: RawPool, available: Available, now: number): Promise<void> {
      const t = s.turn;
      if (!t) return;
      const out: Record<string, true> = { ...t.out, ...(now > t.at + TUNING.turnMs ? { [t.kicker]: true as const } : {}) };
      const next = turnAfter(s, available, out);
      if (!next) {
        if (!pickShooter(matchOf(s), available)) return client.endPool(roomId, true);
        return;
      }
      await store.update({ [`${state(roomId)}/turn`]: turnOf(next.kicker, t.n + 1, t.k, Object.keys(out).length ? { out } : {}) }, { [`${state(roomId)}/turn/n`]: t.n });
    },
  };
  return client;
}
