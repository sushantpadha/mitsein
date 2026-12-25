// Football's stored state, and what each screen works out from it. Pure: the Room client writes, this reads.
// A flick stores what the flicker's screen rolled: which player, the aim, the strength, where everything ended and the
// team that scored, if one did. The score, the kick-off after a goal, whose turn it is and the winner are worked out here
// from that log alone, on every screen, never by rolling again. So all screens agree.
import { OFFLINE_GRACE_MS, otherTeam, paused, rosters, rotate, teamName, TEAMS, type Available, type Phase, type RawLobbyState, type Team } from "../team-match";
import { fromStored, kickoff, roll, teamOfId, toStored, TUNING, type Aim, type Body, type Rolled } from "./physics";

export { OFFLINE_GRACE_MS, type Available, type Phase };

/** The turn under way. `n` goes up with every write (a raced one is refused); `k` is the flick, counted from 0. */
export interface RawTurn {
  n: number;
  k: number;
  kicker: string;
  at: number;
  /** Timed out on this flick, so not asked again for it. */
  out?: Record<string, true>;
}
/**
 * A taken flick. `pid` is the player flicked (1 to 3 for Red, 4 to 6 for Blue); `pos` is where all seven bodies ended, in
 * tenths of a px, by id (0 is the ball); `goal` is the team that scored, absent when none did.
 */
export interface RawShot {
  team: Team;
  kicker: string;
  pid: number;
  ang: number;
  pw: number;
  pos: Record<string, { x: number; y: number }>;
  goal?: Team;
}
/** Everything public at `flick/$room/state`. Absent is no match. */
export interface RawFlick extends RawLobbyState {
  turn?: RawTurn;
  shots?: Record<string, RawShot> | RawShot[];
}

/** The flicks in the order taken. */
export const shotsOf = (s: RawFlick): (RawShot & { k: number })[] =>
  Object.entries(s.shots ?? {})
    .map(([k, v]) => ({ ...v, k: Number(k) }))
    .filter((x) => x.team)
    .sort((a, b) => a.k - b.k);

/** Who wins with this score after `flicks` flicks, or null while it goes on: three goals, or ahead once the soft cap has passed. */
export function winnerOf(score: Record<Team, number>, flicks: number): Team | null {
  const lead = TEAMS.find((t) => score[t] >= TUNING.firstTo);
  if (lead) return lead;
  if (flicks >= TUNING.softCap && score.red !== score.blue) return score.red > score.blue ? "red" : "blue";
  return null;
}

/** What a flick came to, worked out from the log. */
export interface Outcome {
  k: number;
  team: Team;
  kicker: string;
  pid: number;
  /** The table it was taken on, where it left everything, and the table after (the kick-off layout after a goal). */
  before: Body[];
  ended: Body[];
  after: Body[];
  /** The team that scored, if one did. */
  goal: Team | null;
  /** Each team's goals once the flick is done, and how many flicks have been taken. */
  score: Record<Team, number>;
  flicks: number;
  winner: Team | null;
  /** The team to flick next: the other one, or the team that conceded. */
  next: Team;
  /** What happened, in a sentence, or empty when nothing much did. */
  note: string;
}

/** Every flick's outcome, in order. */
export function outcomesOf(s: RawFlick): Outcome[] {
  let table = kickoff();
  const score = { red: 0, blue: 0 };
  const out: Outcome[] = [];
  for (const x of shotsOf(s)) {
    const team = x.team;
    const ended = fromStored(x.pos);
    const goal = x.goal ?? null;
    if (goal) score[goal]++;
    const flicks = out.length + 1;
    const winner = winnerOf(score, flicks);
    const after = goal ? kickoff() : ended;
    const next = goal ? otherTeam(goal) : otherTeam(team);
    let note = "";
    const tally = `${teamName("red")} ${score.red}, ${teamName("blue")} ${score.blue}`;
    if (goal) {
      const own = goal !== team ? ` ${teamName(team)} put it in their own net.` : "";
      note = winner ? `${teamName(goal)} scores.${own} ${teamName(winner)} wins, ${tally}.` : `Goal for ${teamName(goal)}.${own} ${tally}. ${teamName(next)} flicks to restart.`;
    } else if (winner) note = `${teamName(winner)} wins on flick ${flicks}, ${tally}.`;
    else if (flicks === TUNING.softCap) note = `Level after ${flicks} flicks: the next goal wins.`;
    out.push({ k: x.k, team, kicker: x.kicker, pid: x.pid, before: table, ended, after, goal, score: { ...score }, flicks, winner, next, note });
    table = after;
  }
  return out;
}

/** Where the match stands: the table to flick at, who is up and the score. */
export interface Standing {
  outcomes: Outcome[];
  table: Body[];
  /** The team up next; Red to start. Null once someone has won. */
  up: Team | null;
  score: Record<Team, number>;
  flicks: number;
  winner: Team | null;
  /** Past the soft cap with the score level: the next goal wins. */
  sudden: boolean;
}
export function standingOf(s: RawFlick): Standing {
  const outcomes = outcomesOf(s);
  const last = outcomes[outcomes.length - 1];
  const winner = last?.winner ?? null;
  const score = last?.score ?? { red: 0, blue: 0 };
  const flicks = outcomes.length;
  return { outcomes, table: last?.after ?? kickoff(), up: winner ? null : (last?.next ?? "red"), score, flicks, winner, sudden: !winner && flicks >= TUNING.softCap };
}
/** The table the next flick is taken on. */
export const tableNow = (s: RawFlick): Body[] => standingOf(s).table;

/**
 * The flick a player takes now: rolled on the table as it stands, as it is stored. The roll comes with it, for those who
 * want to see the bodies move.
 */
export function makeShot(s: RawFlick, kicker: string, pid: number, aim: Aim): { shot: RawShot; rolled: Rolled } {
  const rolled = roll(standingOf(s).table, { ...aim, pid });
  const shot: RawShot = {
    team: s.teams![kicker],
    kicker,
    pid,
    ang: aim.ang,
    pw: aim.pw,
    pos: toStored(rolled.bodies),
    ...(rolled.goal ? { goal: rolled.goal } : {}),
  };
  return { shot, rolled };
}
/** The match with one more flick on the end, to see what it would come to. */
export const withShot = (s: RawFlick, shot: RawShot): RawFlick => ({ ...s, shots: [...shotsOf(s).map(({ k, ...x }) => x), shot] });

/** Whether the turn is stuck on its flicker: gone from the table, or the wait ran out. The wait is counted from `since`, when the match last stopped waiting for someone, so nobody is timed out for time they or the other team were away. */
export const stalled = (t: RawTurn, available: Available, now: number, since = 0) => !available(t.kicker) || now > Math.max(t.at, since) + TUNING.turnMs;

/** Whether `pid` is one of `team`'s players. */
export const isMine = (pid: number, team: Team | null) => !!team && teamOfId(pid) === team;

/** Who flicks after the last flick: the team up, and its Member who has had the fewest turns, rotating. Null when it is over or a team is empty. `skip` are those timed out on this flick. */
export function turnAfter(s: RawFlick, available: Available, skip: Record<string, true> = {}): { team: Team; kicker: string } | null {
  const st = standingOf(s);
  const roster = rosters(s.teams ?? {});
  if (!st.up || TEAMS.some((t) => !roster[t].some(available))) return null;
  const ok = (u: string) => available(u) && !skip[u];
  const history = st.outcomes.filter((o) => o.team === st.up).map((o) => o.kicker);
  const kicker = rotate(roster[st.up], ok, history);
  return kicker ? { team: st.up, kicker } : null;
}

/** What `me` should do about the state now, if anything. Every player's screen runs this, and the rules let one write land. A match with a whole team away just waits. */
export type Step = "skip" | "end" | null;
export function nextStep(s: RawFlick, me: string, available: Available, now: number, since = 0): Step {
  if (s.phase !== "play" || !s.turn) return null;
  if (standingOf(s).winner) return !!s.teams?.[me] || now > s.turn.at + TUNING.turnMs ? "end" : null;
  if (!s.teams?.[me] || paused(s.teams, available)) return null;
  return stalled(s.turn, available, now, since) ? "skip" : null;
}

export interface FlickView {
  phase: Phase | "none";
  /** My team, if I'm in one. */
  mine: Team | null;
  teams: Record<Team, string[]>;
  turn: RawTurn | null;
  /** Which team flicks now. */
  up: Team | null;
  /** The table to flick at now. */
  table: Body[];
  score: Record<Team, number>;
  flicks: number;
  sudden: boolean;
  /** It is my flick. */
  myShot: boolean;
  /** Who is waited for, if not me. */
  waitingFor: string | null;
  /** The last flick taken, and what came of it. */
  last: (RawShot & { k: number }) | null;
  lastOutcome: Outcome | null;
  /** The table before it, for playing it out. */
  lastBefore: Body[] | null;
  abandoned: boolean;
  /** Called off at the flick cap. */
  capped: boolean;
  /** The winning team; none for a match called off. */
  winner: Team | null;
}

export function flickView(s: RawFlick | null, me: string): FlickView {
  const raw = s ?? {};
  const st = standingOf(raw);
  const turn = raw.phase === "play" && raw.turn ? raw.turn : null;
  const shots = shotsOf(raw);
  const lastOutcome = st.outcomes[st.outcomes.length - 1] ?? null;
  return {
    phase: raw.phase ?? "none",
    mine: raw.teams?.[me] ?? null,
    teams: rosters(raw.teams ?? {}),
    turn,
    up: turn ? (raw.teams?.[turn.kicker] ?? null) : null,
    table: st.table,
    score: st.score,
    flicks: st.flicks,
    sudden: st.sudden,
    myShot: !!turn && turn.kicker === me,
    waitingFor: turn && turn.kicker !== me ? turn.kicker : null,
    last: shots[shots.length - 1] ?? null,
    lastOutcome,
    lastBefore: lastOutcome?.before ?? null,
    abandoned: !!raw.abandoned,
    capped: !!raw.abandoned && st.flicks >= TUNING.maxFlicks,
    winner: raw.abandoned ? null : st.winner,
  };
}
