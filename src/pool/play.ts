// Pool's stored state, and what each screen works out from it. Pure: the Room client writes, this reads.
// A shot stores what the shooter's screen rolled: the aim, the power, the first ball the white ball hit, the order the
// balls fell in, where every ball ended and, when the white ball was in hand, where it was placed. Fouls, groups, turns
// and the winner are worked out here from that log alone, on every screen, never by rolling again. So all screens agree.
import { OFFLINE_GRACE_MS, otherTeam, paused, rosters, rotate, teamName, TEAMS, type Available, type Phase, type RawLobbyState, type Team } from "../team-match";
import { ballsOf, fromStored, groupOf, rack, respotEight, roll, toStored, TUNING, type Aim, type Ball, type Group, type Rolled } from "./physics";

export { OFFLINE_GRACE_MS, type Available, type Phase };

/** The turn under way. `n` goes up with every write (a raced one is refused); `k` is the shot, counted from 0. */
export interface RawTurn {
  n: number;
  k: number;
  kicker: string;
  at: number;
  /** Timed out on this shot, so not asked again for it. */
  out?: Record<string, true>;
}
/**
 * A taken shot. `pos` is every ball still on the table in tenths of a px, by id (0 is the cue ball); `potted` is the ids
 * that fell, each with the order it fell in (1 is first); `first` is the first ball the cue ball hit, absent if none;
 * `cue` is where the white ball was placed, only for a shot with it in hand.
 */
export interface RawShot {
  team: Team;
  kicker: string;
  ang: number;
  pw: number;
  pos: Record<string, { x: number; y: number }>;
  potted?: Record<string, number>;
  first?: number;
  cue?: { x: number; y: number };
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

/** The ids potted, in the order they fell. */
export const pottedOf = (x: RawShot): number[] =>
  Object.entries(x.potted ?? {})
    .filter(([, n]) => typeof n === "number")
    .sort((a, b) => a[1] - b[1])
    .map(([id]) => Number(id));

const noun = (g: Group) => (g === "solid" ? "solids" : "stripes");
const the = (id: number) => (id === 8 ? "the 8 ball" : `a ${groupOf(id)}`);

/** What a shot came to, worked out from the log. */
export interface Outcome {
  k: number;
  team: Team;
  kicker: string;
  /** The table it was taken on (the white ball where it was placed), and what it left (the 8 back on its spot after a break). */
  before: Ball[];
  after: Ball[];
  /** Everything that fell, in order. */
  potted: number[];
  /** Why it was a foul, such as "hit a stripe first", or null. */
  foul: string | null;
  /** The group this shot gave the shooter's team, if it did. */
  assigned: Group | null;
  /** The same player shoots again. */
  again: boolean;
  winner: Team | null;
  /** What happened and who is up, in a sentence or two. */
  note: string;
  /** Each team's group once the shot is done. */
  groups: Partial<Record<Team, Group>>;
  /** The team up next, and whether it has the white ball in hand. */
  next: Team;
  inHand: boolean;
}

/** Every shot's outcome, in order. The first shot is the break. */
export function outcomesOf(s: RawPool): Outcome[] {
  let table = rack();
  let groups: Partial<Record<Team, Group>> = {};
  let inHand = false;
  const out: Outcome[] = [];
  for (const x of shotsOf(s)) {
    const team = x.team, other = otherTeam(team);
    const isBreak = out.length === 0;
    const before: Ball[] = inHand && x.cue ? table.map((b) => (b.id === 0 ? { id: 0, x: x.cue!.x / 10, y: x.cue!.y / 10 } : b)) : table;
    const mine = groups[team];
    const left = (g?: Group): number => before.filter((b) => (g ? groupOf(b.id) === g : b.id !== 0 && b.id !== 8)).length;
    const handled: boolean = mine ? left(mine) === 0 : left() === 0;
    const potted = pottedOf(x);
    const first = x.first;
    const wrong: boolean = first === undefined ? false : first === 8 ? !handled : mine ? groupOf(first) !== mine : false;
    const foul: string | null = potted.includes(0) ? "the white ball went in" : first === undefined ? "no ball was hit" : wrong ? `hit ${the(first)} first` : null;
    let winner: Team | null = null;
    let note = "";
    let assigned: Group | null = null;
    let again = false;
    if (potted.includes(8) && !isBreak) {
      winner = handled && !foul ? team : other;
      note = handled && !foul ? `${teamName(team)} potted the 8 ball and wins.` : foul ? `${teamName(team)} potted the 8 ball with a foul, so ${teamName(other)} wins.` : `${teamName(team)} potted the 8 ball too soon, so ${teamName(other)} wins.`;
    } else {
      const lucky = !foul && !isBreak && !mine ? potted.find((id) => groupOf(id)) : undefined;
      if (lucky !== undefined) {
        assigned = groupOf(lucky);
        groups = { [team]: assigned!, [other]: assigned === "solid" ? "stripe" : "solid" };
      }
      const own = groups[team];
      again = !foul && potted.some((id) => groupOf(id) && (!own || groupOf(id) === own));
      const eight = isBreak && potted.includes(8) ? " The 8 ball went in, so it goes back to its spot." : "";
      if (foul) note = `Foul: ${foul}. ${teamName(other)} has the white ball in hand.${eight}`;
      else if (assigned) note = `${teamName(team)} potted ${the(lucky!)}, so ${teamName(team)} has the ${noun(assigned)} and ${teamName(other)} has the ${noun(assigned === "solid" ? "stripe" : "solid")}. ${teamName(team)} shoots again.`;
      else if (again) note = `${teamName(team)} potted a ball${isBreak ? " on the break, and the table stays open" : ""}. ${teamName(team)} shoots again.${eight}`;
      else note = `${isBreak ? "Nothing went in on the break." : `${teamName(team)} didn't pot one of their own.`} ${teamName(other)} shoots.${eight}`;
    }
    const after = fromStored(x.pos);
    if (isBreak && potted.includes(8)) after.push({ id: 8, ...respotEight(after) });
    after.sort((a, b) => a.id - b.id);
    inHand = !!foul && !winner;
    table = after;
    const next = again ? team : other;
    out.push({ k: x.k, team, kicker: x.kicker, before, after, potted, foul, assigned, again, winner, note, groups, next, inHand });
  }
  return out;
}

/** Where the match stands: the table to shoot at, who is up, and the groups. */
export interface Standing {
  outcomes: Outcome[];
  table: Ball[];
  /** The team up next; red to start. Null once someone has won. */
  up: Team | null;
  /** The last shooter shoots again. */
  again: boolean;
  /** The next shot has the white ball in hand. */
  inHand: boolean;
  groups: Partial<Record<Team, Group>>;
  /** No group has been given out yet. */
  open: boolean;
  winner: Team | null;
}
export function standingOf(s: RawPool): Standing {
  const outcomes = outcomesOf(s);
  const last = outcomes[outcomes.length - 1];
  const winner = last?.winner ?? null;
  return { outcomes, table: last?.after ?? rack(), up: winner ? null : (last?.next ?? "red"), again: !!last?.again, inHand: !!last?.inHand, groups: last?.groups ?? {}, open: !last?.groups.red, winner };
}
/** The table the next shot is taken on. */
export const tableNow = (s: RawPool): Ball[] => standingOf(s).table;

/**
 * The shot a shooter takes now: rolled on the table as it stands (with the white ball where `cue` puts it, if the shooter
 * has it in hand), as it is stored. The roll comes with it, for those who want to see the balls move.
 */
export function makeShot(s: RawPool, kicker: string, aim: Aim, cue?: { x: number; y: number }): { shot: RawShot; rolled: Rolled } {
  const st = standingOf(s);
  const placed = st.inHand && cue ? { x: Math.round(cue.x * 10), y: Math.round(cue.y * 10) } : undefined;
  const table = placed ? st.table.map((b) => (b.id === 0 ? { id: 0, x: placed.x / 10, y: placed.y / 10 } : b)) : st.table;
  const rolled = roll(table, aim);
  const shot: RawShot = {
    team: s.teams![kicker],
    kicker,
    ang: aim.ang,
    pw: aim.pw,
    pos: toStored(rolled.balls),
    ...(rolled.potted.length ? { potted: Object.fromEntries(rolled.potted.map((id, i) => [id, i + 1])) } : {}),
    ...(rolled.first === undefined ? {} : { first: rolled.first }),
    ...(placed ? { cue: placed } : {}),
  };
  return { shot, rolled };
}
/** The match with one more shot on the end, to see what it would come to. */
export const withShot = (s: RawPool, shot: RawShot): RawPool => ({ ...s, shots: [...shotsOf(s).map(({ k, ...x }) => x), shot] });

/** Balls of a team's group still on the table, or null while the table is open. */
export const groupLeft = (st: Standing, team: Team): number[] | null => {
  const g = st.groups[team];
  return g ? ballsOf(g).filter((id) => st.table.some((b) => b.id === id)) : null;
};

/** Whether the turn is stuck on its shooter: gone from the table, or the wait ran out. The wait is counted from `since`, when the match last stopped waiting for someone, so nobody is timed out for time they or the other team were away. */
export const stalled = (t: RawTurn, available: Available, now: number, since = 0) => !available(t.kicker) || now > Math.max(t.at, since) + TUNING.turnMs;

/** Who shoots after the last shot: the same player after a good pot, otherwise a player of the team up, rotating by visit. Null when it is over or a team is empty. `skip` are those timed out on this shot. */
export function turnAfter(s: RawPool, available: Available, skip: Record<string, true> = {}): { team: Team; kicker: string } | null {
  const st = standingOf(s);
  const roster = rosters(s.teams ?? {});
  if (!st.up || TEAMS.some((t) => !roster[t].some(available))) return null;
  const ok = (u: string) => available(u) && !skip[u];
  const last = st.outcomes[st.outcomes.length - 1];
  if (st.again && last && ok(last.kicker)) return { team: st.up, kicker: last.kicker };
  const visits = st.outcomes.filter((o, i) => i === 0 || !st.outcomes[i - 1].again).filter((o) => o.team === st.up).map((o) => o.kicker);
  const kicker = rotate(roster[st.up], ok, visits);
  return kicker ? { team: st.up, kicker } : null;
}

/** What `me` should do about the state now, if anything. Every player's screen runs this, and the rules let one write land. A match with a whole team away just waits. */
export type Step = "skip" | "end" | null;
export function nextStep(s: RawPool, me: string, available: Available, now: number, since = 0): Step {
  if (s.phase !== "play" || !s.turn) return null;
  if (standingOf(s).winner) return !!s.teams?.[me] || now > s.turn.at + TUNING.turnMs ? "end" : null;
  if (!s.teams?.[me] || paused(s.teams, available)) return null;
  return stalled(s.turn, available, now, since) ? "skip" : null;
}

export interface PoolView {
  phase: Phase | "none";
  /** My team, if I'm in one. */
  mine: Team | null;
  teams: Record<Team, string[]>;
  turn: RawTurn | null;
  /** Which team shoots now. */
  up: Team | null;
  /** The table to shoot at now (the white ball where it lies; with `inHand` it is the shooter's to move). */
  table: Ball[];
  /** The shooter has the white ball in hand. */
  inHand: boolean;
  groups: Partial<Record<Team, Group>>;
  open: boolean;
  /** Each team's balls still on the table, by id, once it has a group. */
  left: Record<Team, number[] | null>;
  /** It is my shot. */
  myShot: boolean;
  /** Who is waited for, if not me. */
  waitingFor: string | null;
  /** The last shot taken, and what came of it. */
  last: (RawShot & { k: number }) | null;
  lastOutcome: Outcome | null;
  /** The table before it, for playing it out. */
  lastBefore: Ball[] | null;
  abandoned: boolean;
  /** The winning team; none for a match called off. */
  winner: Team | null;
}

export function poolView(s: RawPool | null, me: string): PoolView {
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
    inHand: st.inHand,
    groups: st.groups,
    open: st.open,
    left: { red: groupLeft(st, "red"), blue: groupLeft(st, "blue") },
    myShot: !!turn && turn.kicker === me,
    waitingFor: turn && turn.kicker !== me ? turn.kicker : null,
    last: shots[shots.length - 1] ?? null,
    lastOutcome,
    lastBefore: lastOutcome?.before ?? null,
    abandoned: !!raw.abandoned,
    winner: raw.abandoned ? null : st.winner,
  };
}
