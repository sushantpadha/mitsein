// Pool's stored state, and what each screen works out from it. Pure: the Room client writes, this reads.
// A shot stores what the shooter's screen rolled: the aim, the power, where every ball ended and which fell. Nobody
// else's screen decides anything, so all of them show the same table. The table before a shot is never stored: it is
// the last shot's balls, or a fresh rack at the start of a round and after the table is cleared.
import { isAvailable, matchStep, OFFLINE_GRACE_MS, pickShooter, rosters, standing, type Available, type Match, type MatchConfig, type Phase, type RawLobbyState, type Standing, type Team } from "../team-match";
import { cleared, fromStored, rack, TUNING, type Ball } from "./physics";

export { isAvailable, OFFLINE_GRACE_MS, type Available, type Phase };

/** Five shots a team a round, best of 3 rounds. */
export const POOL: MatchConfig = { perRound: TUNING.shotsPerRound, roundsToWin: 2 };

/** The turn under way. `n` goes up with every write (a raced one is refused); `k` is the shot, counted from 0. */
export interface RawTurn {
  n: number;
  k: number;
  kicker: string;
  at: number;
  /** Timed out on this shot, so not asked again for it. */
  out?: Record<string, true>;
}
/** A taken shot. `pos` is every ball still on the table in tenths of a px, by id (0 is the cue ball); `potted` is the ids that fell. */
export interface RawShot {
  team: Team;
  kicker: string;
  ang: number;
  pw: number;
  pos: Record<string, { x: number; y: number }>;
  potted?: Record<string, true>;
}
/** Everything public at `pool/$room/state`. Absent is no match. */
export interface RawPool extends RawLobbyState {
  turn?: RawTurn;
  shots?: Record<string, RawShot> | RawShot[];
}

/** The shots in the order taken. */
export const shotsOf = (s: RawPool): (RawShot & { k: number })[] =>
  Object.entries(s.shots ?? {})
    .map(([k, v]) => ({ ...v, k: Number(k) }))
    .filter((x) => x.team)
    .sort((a, b) => a.k - b.k);

export const pottedOf = (x: RawShot): number[] => Object.keys(x.potted ?? {}).map(Number).sort((a, b) => a - b);
/** What a shot scored: the balls it potted, not the cue ball (which only goes back to its start). */
export const pointsOf = (x: RawShot) => pottedOf(x).filter((id) => id !== 0).length;
/** Whether the shot left the table with no ball but the cue ball. */
export const clearsTable = (x: RawShot) => cleared(fromStored(x.pos));

/** The match the team module scores. */
export function matchOf(s: RawPool): Match {
  return {
    config: POOL,
    roster: rosters(s.teams ?? {}),
    shots: shotsOf(s).map((x) => ({ team: x.team, kicker: x.kicker, points: pointsOf(x), ...(clearsTable(x) ? { clears: true as const } : {}) })),
  };
}

/**
 * The table before each shot, and the one for the shot to come (so one more than there are shots). It is the last shot's
 * balls, except that a fresh rack is set when the last shot ended a round or cleared the table. A team that has not yet
 * had its equal shot after a clear shoots at the fresh rack too.
 */
export function tablesOf(s: RawPool): Ball[][] {
  const shots = shotsOf(s);
  const m = matchOf(s);
  const decided = (n: number) => standing({ ...m, shots: m.shots.slice(0, n) }).rounds.filter((r) => r.winner).length;
  const out: Ball[][] = [rack()];
  for (let i = 0; i < shots.length; i++) {
    const left = fromStored(shots[i].pos);
    out.push(cleared(left) || decided(i + 1) > decided(i) ? rack() : left);
  }
  return out;
}
/** The table the next shot is taken on. */
export const tableNow = (s: RawPool): Ball[] => tablesOf(s).at(-1)!;

/** Whether the turn is stuck on its shooter: not available any more, or the wait ran out. */
export const stalled = (t: RawTurn, available: Available, now: number) => !available(t.kicker) || now > t.at + TUNING.turnMs;

/** The shooter after `s`'s last shot, or null when the match is over or a team is empty. `skip` are those timed out on this shot. */
export const turnAfter = (s: RawPool, available: Available, skip: Record<string, true> = {}) => pickShooter(matchOf(s), (u) => available(u) && !skip[u]);

/** What `me` should do about the state now, if anything. Every player's screen runs this, and the rules let one write land. */
export type Step = "skip" | "end" | "abandon" | null;
export function nextStep(s: RawPool, me: string, available: Available, now: number): Step {
  if (s.phase !== "play" || !s.turn) return null;
  const go = matchStep(matchOf(s), { player: !!s.teams?.[me], turnAt: s.turn.at, staleMs: TUNING.turnMs, available, now });
  if (go !== "go") return go;
  return stalled(s.turn, available, now) ? "skip" : null;
}

export interface PoolView {
  phase: Phase | "none";
  /** My team, if I'm in one. */
  mine: Team | null;
  teams: Record<Team, string[]>;
  standing: Standing;
  turn: RawTurn | null;
  /** Which team shoots now. */
  up: Team | null;
  /** The table to shoot at now. */
  table: Ball[];
  /** It is my shot. */
  myShot: boolean;
  /** Who is waited for, if not me. */
  waitingFor: string | null;
  /** The last shot taken. */
  last: (RawShot & { k: number }) | null;
  /** The table before it, for playing it out. */
  lastBefore: Ball[] | null;
  abandoned: boolean;
  /** The winning team; none for a match called off. */
  winner: Team | null;
}

export function poolView(s: RawPool | null, me: string): PoolView {
  const raw = s ?? {};
  const st = standing(matchOf(raw));
  const turn = raw.phase === "play" && raw.turn ? raw.turn : null;
  const shots = shotsOf(raw);
  const tables = tablesOf(raw);
  return {
    phase: raw.phase ?? "none",
    mine: raw.teams?.[me] ?? null,
    teams: rosters(raw.teams ?? {}),
    standing: st,
    turn,
    up: turn ? (raw.teams?.[turn.kicker] ?? null) : null,
    table: tables[tables.length - 1],
    myShot: !!turn && turn.kicker === me,
    waitingFor: turn && turn.kicker !== me ? turn.kicker : null,
    last: shots[shots.length - 1] ?? null,
    lastBefore: shots.length ? tables[shots.length - 1] : null,
    abandoned: !!raw.abandoned,
    winner: raw.abandoned ? null : st.winner,
  };
}
