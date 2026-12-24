// The writes every team match shares, whatever the game: opening the lobby, picking a team, ending the match. A game's
// own client spreads them under its names. Each match keeps its public state at `<root>/$roomId/state` with `phase`,
// `teams/$uid` and `abandoned` (`database.rules.json` has the same three for each game).
import type { Store } from "./store";
import type { RawLobbyState, Team } from "./team-match";

export function teamMatchWrites(store: Store, uid: () => string, root: string, o: { clear: string[]; extra?: (roomId: string) => string[] }) {
  const state = (roomId: string) => `${root}/${roomId}/state`;
  const writes = {
    /** The state now, from the database. */
    async read<S extends RawLobbyState>(roomId: string): Promise<S> {
      return ((await store.get(state(roomId))) ?? {}) as S;
    },
    /** Streams the match's public state (empty when there is none). Returns unsubscribe. */
    watch<S>(roomId: string, on: (s: S) => void, onError: (e: Error) => void = () => {}) {
      return store.watch(state(roomId), (s) => on((s ?? {}) as S), onError);
    },
    /** Opens a lobby if there is none or the last match is over (its teams are kept); does nothing if one is open. */
    async openLobby(roomId: string, noun: string): Promise<void> {
      const s = await writes.read(roomId);
      if (s.phase === "lobby") return;
      if (s.phase === "play") throw new Error(`a ${noun} is on`);
      // The teams stay, as each Member's own entry; what the last match left is cleared.
      const clear = s.phase === "over" ? Object.fromEntries(o.clear.map((k) => [`${state(roomId)}/${k}`, null])) : {};
      await store.update({ [`${state(roomId)}/phase`]: "lobby", ...clear, ...Object.fromEntries((o.extra?.(roomId) ?? []).map((p) => [p, null])) });
    },
    /** Puts me on a team, or off with null, opening the lobby if need be. Only before the match starts. */
    async chooseTeam(roomId: string, noun: string, team: Team | null): Promise<void> {
      await writes.openLobby(roomId, noun);
      await store.set(`${state(roomId)}/teams/${uid()}`, team);
    },
    /** Ends the match: `abandoned` when a team was left empty (no winner). Any team Member may. */
    async end(roomId: string, abandoned = false): Promise<void> {
      await store.update({ [`${state(roomId)}/phase`]: "over", ...(abandoned ? { [`${state(roomId)}/abandoned`]: true } : {}) }, { [`${state(roomId)}/phase`]: "play" });
    },
  };
  return writes;
}
