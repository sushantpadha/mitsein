// The shootout's stored state, and what each screen works out from it. Pure: the Room client writes, this reads.
import { emptyTeams, pickTurn, rosters, standing, type Lobby, type Match, type MatchConfig, type Standing, type Team, type Turn } from "../team-match";
import { TUNING, type Cell, type Outcome } from "./kick";

/** Three kicks a team a round, best of 3 rounds. */
export const SHOOTOUT: MatchConfig = { perRound: 3, roundsToWin: 2 };

export type Phase = "lobby" | "play" | "over";

/** The turn under way. `n` goes up with every write (a raced one is refused); `k` is the shot, counted from 0. */
export interface RawTurn {
  n: number;
  k: number;
  kicker: string;
  keeper: string;
  at: number;
  /** Timed out on this shot, so not asked again for it. */
  out?: Record<string, true>;
  /** Set when that Member's pick is in. The pick itself (`picks/kick`, `picks/dive`) is for its author until both are. */
  kicked?: true;
  dived?: true;
}
/** A taken shot, public: both picks and what they came to. */
export interface RawShot {
  team: Team;
  kicker: string;
  keeper: string;
  col: number;
  row: number;
  power: number;
  dcol: number;
  drow: number;
  outcome: Outcome;
}
/** Everything public at `shootout/$room/state`. Absent is no shootout. */
export interface RawShootout {
  phase?: Phase;
  teams?: Lobby;
  turn?: RawTurn;
  shots?: Record<string, RawShot> | RawShot[];
  /** Ended with no winner because a team was left empty. */
  abandoned?: true;
}
/** The two picks, each readable only by its author until both are in. */
export interface RawPicks {
  kick?: { k: number; col: number; row: number; power: number };
  dive?: { k: number; col: number; row: number };
}

/** The shots in the order taken. */
export const shotsOf = (s: RawShootout): (RawShot & { k: number })[] =>
  Object.entries(s.shots ?? {})
    .map(([k, v]) => ({ ...v, k: Number(k) }))
    .filter((x) => x.team)
    .sort((a, b) => a.k - b.k);

/** The match the team module scores. */
export function matchOf(s: RawShootout): Match {
  return {
    config: SHOOTOUT,
    roster: rosters(s.teams ?? {}),
    shots: shotsOf(s).map((x) => ({ team: x.team, kicker: x.kicker, keeper: x.keeper, points: x.outcome === "goal" ? 1 : 0 })),
  };
}

/** Who can take a turn right now: not Offline, not on a Focus. */
export type Available = (uid: string) => boolean;

/** Whether the turn is stuck on someone: a pick still owed by a Member who isn't available, or the wait ran out. */
export function stalled(t: RawTurn, available: Available, now: number): boolean {
  return (!t.kicked && !available(t.kicker)) || (!t.dived && !available(t.keeper)) || now > t.at + TUNING.turnMs;
}

/** The turn after `s`'s, or null when the match is over or a team is empty. `skip` are those timed out on this shot. */
export function turnAfter(s: RawShootout, available: Available, skip: Record<string, true> = {}): Turn | null {
  return pickTurn(matchOf(s), (u) => available(u) && !skip[u]);
}

/** What `me` should do about the state now, if anything. Every player's screen runs this, and the rules let one write land. */
export type Step = "settle" | "skip" | "end" | "abandon" | null;
export function nextStep(s: RawShootout, me: string, available: Available, now: number): Step {
  if (s.phase !== "play" || !s.turn) return null;
  const m = matchOf(s);
  const player = !!s.teams?.[me];
  // A Member only watching may end it once the turn has waited too long, so a match nobody plays on can't stick.
  const mayEnd = player || now > s.turn.at + TUNING.turnMs;
  if (standing(m).over) return mayEnd ? "end" : null;
  // A team with nobody left ends it.
  if (emptyTeams(m, available).length) return mayEnd ? "abandon" : null;
  if (!player) return null;
  if (s.turn.kicked && s.turn.dived) return "settle";
  return stalled(s.turn, available, now) ? "skip" : null;
}

/** How long a Member who has gone Offline still counts as here, so a dropped connection doesn't cost them their turn. */
export const OFFLINE_GRACE_MS = 20_000;
/** Whether a Member can take a turn: not on a Focus (that counts at once), and not Offline for longer than the grace. */
export function isAvailable(m: { presence: string; lastSeen?: number; timer: { phase: string } } | undefined, now: number): boolean {
  if (!m || m.timer.phase === "focus") return false;
  return m.presence !== "offline" || (m.lastSeen !== undefined && now - m.lastSeen <= OFFLINE_GRACE_MS);
}

export interface ShootoutView {
  phase: Phase | "none";
  /** My team, if I'm in one. */
  mine: Team | null;
  teams: Record<Team, string[]>;
  standing: Standing;
  /** The turn, while play is on. */
  turn: RawTurn | null;
  /** Which team's kick it is. */
  up: Team | null;
  /** What I owe: a kick, a dive, or nothing. */
  owe: "kick" | "dive" | null;
  /** Who is waited for (a name's uid), if not me. */
  waitingFor: string | null;
  /** The last settled shot. */
  last: (RawShot & { k: number }) | null;
  abandoned: boolean;
  /** The winning team, and a match that ended with none. */
  winner: Team | null;
}

export function shootoutView(s: RawShootout | null, me: string): ShootoutView {
  const raw = s ?? {};
  const m = matchOf(raw);
  const st = standing(m);
  const turn = raw.phase === "play" && raw.turn ? raw.turn : null;
  const shots = shotsOf(raw);
  const owe: ShootoutView["owe"] = turn ? (turn.kicker === me && !turn.kicked ? "kick" : turn.keeper === me && !turn.dived ? "dive" : null) : null;
  const waitingFor = turn && !owe ? (!turn.kicked ? turn.kicker : !turn.dived ? turn.keeper : null) : null;
  return {
    phase: raw.phase ?? "none",
    mine: raw.teams?.[me] ?? null,
    teams: m.roster,
    standing: st,
    turn,
    up: turn ? (raw.teams?.[turn.kicker] ?? null) : null,
    owe,
    waitingFor: waitingFor === me ? null : waitingFor,
    last: shots[shots.length - 1] ?? null,
    abandoned: !!raw.abandoned,
    winner: raw.abandoned ? null : st.winner,
  };
}

/** The cell a shot was aimed at, and where the keeper dived. */
export const aimOf = (x: RawShot): Cell => ({ col: x.col, row: x.row });
export const diveOf = (x: RawShot): Cell => ({ col: x.dcol, row: x.drow });
