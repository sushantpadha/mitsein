// Two teams taking turns: the lobby, who shoots next, rounds, tie-breaks and the winner. Pure, and it knows
// nothing of the game played: a game says how many points a shot scored. The penalty shootout uses it, and the
// pool minigame will (5 shots a team a round: pass `perRound: 5`).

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
  /** Who shot, and who defended. */
  kicker: string;
  keeper: string;
  points: number;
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
  /** Both teams have had their `perRound` shots and are level: one more shot each decides it. */
  suddenDeath: boolean;
}

const freshRound = (index: number): Round => ({ index, starter: TEAMS[index % 2], shots: { red: [], blue: [] }, score: { red: 0, blue: 0 }, suddenDeath: false });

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

/** Everything the log of shots says about the match. */
export function standing(m: Match): Standing {
  const rounds: Round[] = [];
  const wins = { red: 0, blue: 0 };
  let cur = freshRound(0);
  let winner: Team | null = null;
  for (const shot of m.shots) {
    if (winner) break;
    cur.shots[shot.team].push(shot);
    cur.score[shot.team] += shot.points;
    const [r, b] = [cur.shots.red.length, cur.shots.blue.length];
    if (r === b && r >= m.config.perRound) {
      if (cur.score.red !== cur.score.blue) {
        cur.winner = cur.score.red > cur.score.blue ? "red" : "blue";
        wins[cur.winner]++;
        rounds.push(cur);
        winner = TEAMS.find((t) => wins[t] >= m.config.roundsToWin) ?? null;
        cur = freshRound(rounds.length);
      } else cur.suddenDeath = true;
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

export interface Turn {
  team: Team;
  kicker: string;
  keeper: string;
}

/**
 * Who has the next turn: a kicker from the team up, and a keeper from the other. Each rotates within its team: the
 * available Member who has had the fewest turns, and of those the next after the last to have one. Someone not
 * `available` (away on a Focus, Offline, timed out) is passed over. Null when the match is over or a team is empty.
 */
export function pickTurn(m: Match, available: (uid: string) => boolean): Turn | null {
  const team = nextTeam(m);
  if (!team || emptyTeams(m, available).length) return null;
  const keepers = otherTeam(team);
  const kicker = rotate(m.roster[team], available, m.shots.filter((s) => s.team === team).map((s) => s.kicker));
  const keeper = rotate(m.roster[keepers], available, m.shots.filter((s) => s.team === team).map((s) => s.keeper));
  return kicker && keeper ? { team, kicker, keeper } : null;
}

function rotate(roster: string[], available: (uid: string) => boolean, history: string[]): string | undefined {
  const count = (u: string) => history.filter((h) => h === u).length;
  const open = roster.filter(available);
  const fewest = Math.min(...open.map(count));
  const last = roster.indexOf(history[history.length - 1] ?? "");
  const away = (u: string) => (roster.indexOf(u) - last - 1 + roster.length) % roster.length;
  return open.filter((u) => count(u) === fewest).sort((a, b) => away(a) - away(b))[0];
}
