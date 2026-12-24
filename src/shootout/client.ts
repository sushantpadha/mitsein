// The shootout's writes, spread into the Room client. It lives at top-level `shootout/$roomId`, as Desk Hop does, so
// it doesn't stream with the whole Room: `state` is public to the Room, and `picks` is each pick's author's until both
// picks of a shot are in (`database.rules.json`).
import { serverTimestamp, type Store } from "../store";
import { canStart, pickTurn, rosters, standing, type Team } from "../team-match";
import { TUNING, resolveKick, type Cell, type Kick } from "./kick";
import { matchOf, shotsOf, turnAfter, type Available, type RawPicks, type RawShootout, type RawShot, type RawTurn } from "./play";

const state = (roomId: string) => `shootout/${roomId}/state`;
const picks = (roomId: string) => `shootout/${roomId}/picks`;

export function shootoutClient(store: Store, uid: () => string) {
  const turnOf = (who: { kicker: string; keeper: string }, n: number, k: number, extra: Partial<RawTurn> = {}) => ({ n, k, kicker: who.kicker, keeper: who.keeper, at: serverTimestamp(), ...extra });
  /** The state now, from the database. */
  const read = async (roomId: string): Promise<RawShootout> => (await store.get(state(roomId))) ?? {};

  const client = {
    /** Streams the shootout's public state (empty when there is none). Returns unsubscribe. */
    watchShootout(roomId: string, on: (s: RawShootout) => void, onError: (e: Error) => void = () => {}) {
      return store.watch(state(roomId), (s) => on(s ?? {}), onError);
    },

    /** Opens a lobby if there is none or the last match is over (its teams are kept); does nothing if one is open. */
    async openShootoutLobby(roomId: string): Promise<void> {
      const s = await read(roomId);
      if (s.phase === "lobby") return;
      if (s.phase === "play") throw new Error("a shootout is on");
      // The teams stay, as each Member's own entry; what the last match left is cleared.
      const clear = s.phase === "over" ? { [`${state(roomId)}/shots`]: null, [`${state(roomId)}/turn`]: null, [`${state(roomId)}/abandoned`]: null } : {};
      await store.update({ [`${state(roomId)}/phase`]: "lobby", ...clear, [picks(roomId)]: null });
    },

    /** Puts me on a team, or off with null, opening the lobby if need be. Only before the match starts. */
    async chooseShootoutTeam(roomId: string, team: Team | null): Promise<void> {
      await client.openShootoutLobby(roomId);
      await store.set(`${state(roomId)}/teams/${uid()}`, team);
    },

    /** Starts the match from the lobby: red kicks first. `available` is who may play now. */
    async startShootout(roomId: string, available: Available): Promise<void> {
      const s = await read(roomId);
      if (s.phase !== "lobby" || !canStart(s.teams ?? {}, available)) throw new Error("not ready to start");
      const turn = pickTurn({ config: matchOf(s).config, roster: rosters(s.teams ?? {}), shots: [] }, available);
      if (!turn) throw new Error("not ready to start");
      await store.update({ [`${state(roomId)}/phase`]: "play", [`${state(roomId)}/turn`]: turnOf(turn, 0, 0) }, { [`${state(roomId)}/phase`]: "lobby" });
    },

    /** My kick: where I aimed and where I stopped the meter. Hidden from the keeper until the dive is in too. */
    async shootoutKick(roomId: string, turn: RawTurn, kick: Kick): Promise<void> {
      await store.update(
        { [`${picks(roomId)}/kick`]: { k: turn.k, col: kick.col, row: kick.row, power: Math.round(kick.power) }, [`${state(roomId)}/turn/kicked`]: true },
        { [`${state(roomId)}/turn/n`]: turn.n },
      );
    },
    /** My dive. */
    async shootoutDive(roomId: string, turn: RawTurn, dive: Cell): Promise<void> {
      await store.update(
        { [`${picks(roomId)}/dive`]: { k: turn.k, col: dive.col, row: dive.row }, [`${state(roomId)}/turn/dived`]: true },
        { [`${state(roomId)}/turn/n`]: turn.n },
      );
    },

    /**
     * With both picks in, reveals them: works the shot out, stores it for every screen and moves on to the next turn, or
     * ends the match. Every player's screen tries, and one write lands (the others are refused: the turn has moved on).
     */
    async settleShootout(roomId: string, s: RawShootout, available: Available): Promise<boolean> {
      const t = s.turn;
      if (!t?.kicked || !t.dived) return false;
      const [kick, dive] = (await Promise.all([store.get(`${picks(roomId)}/kick`), store.get(`${picks(roomId)}/dive`)])) as [RawPicks["kick"] | null, RawPicks["dive"] | null];
      if (!kick || !dive || kick.k !== t.k || dive.k !== t.k) return false;
      const shot: RawShot = { team: s.teams![t.kicker], kicker: t.kicker, keeper: t.keeper, col: kick.col, row: kick.row, power: kick.power, dcol: dive.col, drow: dive.row, outcome: resolveKick(kick, dive) };
      const after: RawShootout = { ...s, shots: Object.fromEntries([...shotsOf(s), { ...shot, k: t.k }].map((x) => [x.k, x])) };
      const changes: Record<string, unknown> = { [`${state(roomId)}/shots/${t.k}`]: shot };
      if (standing(matchOf(after)).over) changes[`${state(roomId)}/phase`] = "over";
      else {
        const next = turnAfter(after, available);
        if (next) changes[`${state(roomId)}/turn`] = turnOf(next, t.n + 1, t.k + 1);
        else Object.assign(changes, { [`${state(roomId)}/phase`]: "over", [`${state(roomId)}/abandoned`]: true });
      }
      await store.update(changes, { [`${state(roomId)}/turn/n`]: t.n });
      return true;
    },

    /**
     * Hands a stuck turn on: whoever still owes a pick and isn't available (or has waited past the limit) is replaced,
     * and a pick already in stays. With nobody left on a team it ends the match instead.
     */
    async skipShootoutTurn(roomId: string, s: RawShootout, available: Available, now: number): Promise<void> {
      const t = s.turn;
      if (!t) return;
      const out: Record<string, true> = { ...t.out };
      if (now > t.at + TUNING.turnMs) {
        if (!t.kicked) out[t.kicker] = true;
        if (!t.dived) out[t.keeper] = true;
      }
      const stays = (u: string) => !!((t.kicked && u === t.kicker) || (t.dived && u === t.keeper));
      const m = matchOf(s);
      // Replace those timed out where someone else can take over; with nobody to replace them, keep waiting for them.
      const timedOut = [out, { ...t.out, ...(!t.kicked && out[t.kicker] ? { [t.kicker]: true as const } : {}) }, { ...t.out, ...(!t.dived && out[t.keeper] ? { [t.keeper]: true as const } : {}) }];
      const options = timedOut.map((o) => ({ o, turn: pickTurn(m, (u) => (available(u) && !o[u]) || stays(u)) }));
      const chosen = options.find((x) => x.turn);
      if (!chosen) {
        // Nobody left on a team ends it; someone merely slow, with no one to take their place, holds it up.
        if (!pickTurn(m, (u) => available(u) || stays(u))) return client.endShootout(roomId, true);
        return;
      }
      const next = chosen.turn!;
      const turn = turnOf({ kicker: t.kicked ? t.kicker : next.kicker, keeper: t.dived ? t.keeper : next.keeper }, t.n + 1, t.k, {
        ...(Object.keys(chosen.o).length ? { out: chosen.o } : {}),
        ...(t.kicked ? { kicked: true as const } : {}),
        ...(t.dived ? { dived: true as const } : {}),
      });
      await store.update({ [`${state(roomId)}/turn`]: turn }, { [`${state(roomId)}/turn/n`]: t.n });
    },

    /** Ends the match: `abandoned` when a team was left empty (no winner). Any Member may. */
    async endShootout(roomId: string, abandoned = false): Promise<void> {
      await store.update({ [`${state(roomId)}/phase`]: "over", ...(abandoned ? { [`${state(roomId)}/abandoned`]: true } : {}) }, { [`${state(roomId)}/phase`]: "play" });
    },
  };
  return client;
}
