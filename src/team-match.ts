// Two teams taking turns: the lobby, the teams in order and who is available. Pure, and it knows nothing of the game
// played. Pool and Football both use it.

export const TEAMS = ["red", "blue"] as const;
export type Team = (typeof TEAMS)[number];
export const otherTeam = (t: Team): Team => (t === "red" ? "blue" : "red");
export const teamName = (t: Team) => (t === "red" ? "Red" : "Blue");

/** The lobby: each Member's team. */
export type Lobby = Record<string, Team>;
export type Phase = "lobby" | "play" | "over";
/** What every team match stores in common at its `state`. */
export interface RawLobbyState {
  phase?: Phase;
  teams?: Lobby;
  /** Ended with no winner because a team was left empty, or the match was called off. */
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

/** Who can take a turn right now: not Offline, not on a Focus. */
export type Available = (uid: string) => boolean;

/** How long a Member who has gone Offline still counts as here, so a dropped connection doesn't cost them their turn. */
export const OFFLINE_GRACE_MS = 20_000;
/** Whether a Member can take a turn: not on a Focus (that counts at once), and not Offline for longer than the grace. */
export function isAvailable(m: { presence: string; lastSeen?: number; timer: { phase: string } } | undefined, now: number): boolean {
  if (!m || m.timer.phase === "focus") return false;
  return m.presence !== "offline" || (m.lastSeen !== undefined && now - m.lastSeen <= OFFLINE_GRACE_MS);
}

/**
 * Who takes the next turn on a team: the available Member who has had the fewest, and of those the next after the last
 * to have one. Someone not `available` (away on a Focus, Offline, timed out) is passed over.
 */
export function rotate(roster: string[], available: (uid: string) => boolean, history: string[]): string | undefined {
  const count = (u: string) => history.filter((h) => h === u).length;
  const open = roster.filter(available);
  const fewest = Math.min(...open.map(count));
  const last = roster.indexOf(history[history.length - 1] ?? "");
  const away = (u: string) => (roster.indexOf(u) - last - 1 + roster.length) % roster.length;
  return open.filter((u) => count(u) === fewest).sort((a, b) => away(a) - away(b))[0];
}

/**
 * What a screen does when the shot log goes from the `shown` shots it has played out to `count`: "play" the newest one,
 * or "drop" the replay under way because the log got shorter (a rematch clears it, and so does a refused shot). The
 * screen must then take `count` as shown: keeping the old match's count made every shot of a rematch jump to its end.
 */
export const shotNews = (shown: number | undefined, count: number): "play" | "drop" | null =>
  shown === undefined || count === shown ? null : count > shown ? "play" : "drop";
