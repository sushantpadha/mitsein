// Two teams taking turns: the lobby, who shoots next, rounds, tie-breaks and the winner. Pure, and it knows
// nothing of the game played: a game says how many points a shot scored. The penalty shootout (3 shots a team a
// round) and pool (5 shots, and a shot that clears the table can end the round early) both use it.

export const TEAMS = ["red", "blue"] as const;
export type Team = (typeof TEAMS)[number];
export const otherTeam = (t: Team): Team => (t === "red" ? "blue" : "red");
export const teamName = (t: Team) => (t === "red" ? "Red" : "Blue");

export interface MatchConfig {
  /** Shots each team takes in a round before the round can be decided. */
  perRound: number;
  /** Rounds a team must win to win the match: 2 is best of 3. */
  roundsToWin: number;
}

/** The lobby: each Member's team. */
export type Lobby = Record<string, Team>;
export type Phase = "lobby" | "play" | "over";
/** What every team match stores in common at its `state`. */
export interface RawLobbyState {
  phase?: Phase;
  teams?: Lobby;
  /** Ended with no winner because a team was left empty. */
  abandoned?: true;
}
/** The teams as ordered lists, which is the order players take turns in (uid order, so every screen agrees). */
export type Rosters = Record<Team, string[]>;

export const rosters = (lobby: Lobby): Rosters => ({
  red: Object.keys(lobby).filter((u) => lobby[u] === "red").sort(),
  blue: Object.keys(lobby).filter((u) => lobby[u] === "blue").sort(),
});

/** A match can start with at least one available Member on each team; uneven teams are fine. */
export const canStart = (lobby: Lobby, available: (uid: string) => boolean = () => true) => {
  const r = rosters(lobby);
  return TEAMS.every((t) => r[t].some(available));
};

/** One taken shot. `points` is what it scored for `team`. */
export interface Shot {
  team: Team;
  /** Who shot, and who defended (a game with nobody defending leaves it out). */
  kicker: string;
  keeper?: string;
  points: number;
  /** The shot cleared the table: the round may end early (see `standing`). */
  clears?: true;
}

export interface Match {
  config: MatchConfig;
  roster: Rosters;
  /** In the order they were taken. */
  shots: Shot[];
}

export interface Round {
  /** 0-based. */
  index: number;
  /** The team that shoots first. Rounds alternate. */
  starter: Team;
  shots: Record<Team, Shot[]>;
  score: Record<Team, number>;
  /** Set once the round is decided. */
  winner?: Team;
  /** The round is level after equal shots: one more shot each decides it. */
  suddenDeath: boolean;
  /** A shot cleared the table, so equal shots now decide the round, before `perRound` if need be. */
  cleared: boolean;
}

const freshRound = (index: number): Round => ({ index, starter: TEAMS[index % 2], shots: { red: [], blue: [] }, score: { red: 0, blue: 0 }, suddenDeath: false, cleared: false });

export interface Standing {
  /** Decided rounds, then the one under way (if the match isn't over). */
  rounds: Round[];
  /** The round under way; null once the match is over. */
  current: Round | null;
  wins: Record<Team, number>;
  /** The team that won the match, if one did. */
  winner: Team | null;
  over: boolean;
}

/**
 * Everything the log of shots says about the match.
 *
 * A round is decided only after equal shots, once each team has had `perRound`, or sooner once a shot has cleared the
 * table (`Shot.clears`): the team shot first is never left a shot short, so a team that clears the table still lets the
 * other take its shot (on a fresh table: that is the game's to set up). If the round is level then, cleared or not, it
 * is a tied round: one more shot each, repeated until a team is ahead after equal shots. A later clear in those extra
 * shots changes nothing, since each pair already decides.
 */
export function standing(m: Match): Standing {
  const rounds: Round[] = [];
  const wins = { red: 0, blue: 0 };
  let cur = freshRound(0);
  let winner: Team | null = null;
  for (const shot of m.shots) {
    if (winner) break;
    cur.shots[shot.team].push(shot);
    cur.score[shot.team] += shot.points;
    if (shot.clears) cur.cleared = true;
    const [r, b] = [cur.shots.red.length, cur.shots.blue.length];
    if (r === b && (r >= m.config.perRound || cur.cleared || cur.suddenDeath)) {
      if (cur.score.red !== cur.score.blue) {
        cur.winner = cur.score.red > cur.score.blue ? "red" : "blue";
        wins[cur.winner]++;
        rounds.push(cur);
        winner = TEAMS.find((t) => wins[t] >= m.config.roundsToWin) ?? null;
        cur = freshRound(rounds.length);
      } else {
        cur.suddenDeath = true;
        cur.cleared = false;
      }
    }
  }
  if (!winner) rounds.push(cur);
  return { rounds, current: winner ? null : cur, wins, winner, over: !!winner };
}

/** The team that shoots next: the round's first team, then the other, and so on. Null when the match is over. */
export function nextTeam(m: Match): Team | null {
  const { current } = standing(m);
  if (!current) return null;
  const other = otherTeam(current.starter);
  return current.shots[current.starter].length === current.shots[other].length ? current.starter : other;
}

/** Teams with nobody available to play. */
export const emptyTeams = (m: Match, available: (uid: string) => boolean): Team[] => TEAMS.filter((t) => !m.roster[t].some(available));

/** Who can take a turn right now: not Offline, not on a Focus. */
export type Available = (uid: string) => boolean;

export interface Turn {
  team: Team;
  kicker: string;
  keeper: string;
}

/**
 * Who shoots next: the team up and its shooter, who rotates within the team: the available Member who has had the
 * fewest turns, and of those the next after the last to have one. Someone not `available` (away on a Focus, Offline,
 * timed out) is passed over. Null when the match is over or a team is empty.
 */
export function pickShooter(m: Match, available: (uid: string) => boolean): { team: Team; kicker: string } | null {
  const team = nextTeam(m);
  if (!team || emptyTeams(m, available).length) return null;
  const kicker = rotate(m.roster[team], available, m.shots.filter((s) => s.team === team).map((s) => s.kicker));
  return kicker ? { team, kicker } : null;
}

/** Who has the next turn: the shooter (`pickShooter`), and a keeper from the other team who rotates the same way. */
export function pickTurn(m: Match, available: (uid: string) => boolean): Turn | null {
  const up = pickShooter(m, available);
  if (!up) return null;
  const keeper = rotate(m.roster[otherTeam(up.team)], available, m.shots.filter((s) => s.team === up.team).flatMap((s) => (s.keeper ? [s.keeper] : [])));
  return keeper ? { ...up, keeper } : null;
}

/** How long a Member who has gone Offline still counts as here, so a dropped connection doesn't cost them their turn. */
export const OFFLINE_GRACE_MS = 20_000;
/** Whether a Member can take a turn: not on a Focus (that counts at once), and not Offline for longer than the grace. */
export function isAvailable(m: { presence: string; lastSeen?: number; timer: { phase: string } } | undefined, now: number): boolean {
  if (!m || m.timer.phase === "focus") return false;
  return m.presence !== "offline" || (m.lastSeen !== undefined && now - m.lastSeen <= OFFLINE_GRACE_MS);
}

/**
 * What any screen does about a running match whatever the game: end it when decided, or call it off when a team has
 * nobody left. A Member only watching may end it once the turn has waited too long (`staleMs`), so a match nobody plays
 * on can't stick. "go" means the game itself has something to do (the match runs on).
 */
export function matchStep(m: Match, o: { player: boolean; turnAt: number; staleMs: number; available: (uid: string) => boolean; now: number }): "end" | "abandon" | "go" | null {
  const mayEnd = o.player || o.now > o.turnAt + o.staleMs;
  if (standing(m).over) return mayEnd ? "end" : null;
  if (emptyTeams(m, o.available).length) return mayEnd ? "abandon" : null;
  return o.player ? "go" : null;
}

export function rotate(roster: string[], available: (uid: string) => boolean, history: string[]): string | undefined {
  const count = (u: string) => history.filter((h) => h === u).length;
  const open = roster.filter(available);
  const fewest = Math.min(...open.map(count));
  const last = roster.indexOf(history[history.length - 1] ?? "");
  const away = (u: string) => (roster.indexOf(u) - last - 1 + roster.length) % roster.length;
  return open.filter((u) => count(u) === fewest).sort((a, b) => away(a) - away(b))[0];
}
