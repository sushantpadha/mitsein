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
  /** Ended with no winner: someone ended the match, or it hit the game's cap. */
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

/**
 * The games a Member sits down to. Who is at which is stored at `rooms/$room/atTable/$game/$uid`. Desk Hop's seat is
 * only held while its screen waits for a partner, before a run.
 */
export const TABLE_GAMES = ["pool", "flick", "hop"] as const;
export type TableGame = (typeof TABLE_GAMES)[number];

/** The team a saved seat is on: the empty one, else the smaller; Blue on a tie. */
export function savedTeam(lobby: Lobby): Team {
  const r = rosters(lobby);
  return r.red.length < r.blue.length ? "red" : "blue";
}

/** Who can take a turn right now: at the table and not on a Focus. */
export type Available = (uid: string) => boolean;

/** A dropped connection's seat stays theirs this long, so a short drop doesn't pause the match. */
export const OFFLINE_GRACE_MS = 20_000;
/** A seat that has just emptied is kept this long: the server may clear it before it shows the connection gone. */
export const SETTLE_MS = 2_000;
/** What the table needs to know of a Member (`MemberView`). */
export interface Seated {
  uid: string;
  tables: TableGame[];
  presence: string;
  lastSeen?: number;
  timer: { phase: string };
}
/**
 * One screen's look at `game`'s table, asked again with every view: who is at it now. Someone who stands up is gone
 * after `SETTLE_MS`. Someone whose connection dropped (they're Offline, and were at it at the last look) keeps the seat
 * for the grace.
 */
export function tableWatch(game: TableGame) {
  let sat = new Set<string>();
  /** When each seat was first seen empty. */
  const emptied = new Map<string, number>();
  return (members: Seated[], now: number): Set<string> => {
    const keeps = (m: Seated) => {
      if (m.tables.includes(game)) return emptied.delete(m.uid), true;
      if (!sat.has(m.uid)) return emptied.delete(m.uid), false;
      const at = emptied.get(m.uid) ?? now;
      emptied.set(m.uid, at);
      return now - at <= SETTLE_MS || (m.presence === "offline" && m.lastSeen !== undefined && now - m.lastSeen <= OFFLINE_GRACE_MS);
    };
    return (sat = new Set(members.filter((m) => m.timer.phase !== "focus" && keeps(m)).map((m) => m.uid)));
  };
}

/** A match waits while a whole team is away from the table. */
export const paused = (lobby: Lobby, available: Available) => !canStart(lobby, available);

/** The Break's last minute, when the strip warns of its end. */
export const WARN_MS = 60_000;
export type Strip = "warn" | "left" | "over" | null;
/**
 * Which strip a game screen shows above the board, one at a time. `running` is a match under way (or the Tower), `playing`
 * that I'm in it, and `playOn` the end of the Break I've already answered "Play on" to.
 */
export function stripOf(o: { running: boolean; playing: boolean; paused: boolean; timer: { phase: string; leftMs: number; endsAt?: number }; playOn?: number }): Strip {
  if (!o.running) return null;
  if (o.playing && o.timer.phase === "break" && o.timer.leftMs <= WARN_MS && o.playOn !== o.timer.endsAt) return "warn";
  if (o.paused) return "left";
  return o.playing && o.timer.phase === "none" ? "over" : null;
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
