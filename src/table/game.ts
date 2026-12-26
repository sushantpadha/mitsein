// The Games table: two-player board games a move at a time, played over hours or days. Pure. The stored state is who sat
// down and one character per move; the board, the turn's outcome and the winner are all replayed from that log. A game
// is a size, its opening pieces, which cells can be played and what a move does (`games`); everything else is shared.

export type GameKind = "othello" | "four";
/** A side: 0 moved first. */
export type Side = 0 | 1;

/** A finished game, kept on the next one: its result is still to be seen, and it says who moves first after it. */
export interface PastGame {
  game: GameKind;
  first: string;
  other: string;
  log: string;
}

/** Stored at `rooms/$room/gamesTable`. `database.rules.json` holds each write to one of: set out, sit, move, again, clear. */
export interface RawTable {
  game: GameKind;
  /** Who set the game out, and who sat down after: the game starts with them. */
  host: string;
  guest?: string;
  /** Who moved first, and whose move it is. Set when the guest sits. */
  first?: string;
  turn?: string;
  /** One character of `CELLS` per move: the cell played. */
  log?: string;
  over?: true;
  /** Which game on this table this is, counting up: what each device has seen the end of. */
  n: number;
  at: number;
  last?: PastGame;
}

/** A waiting or unfinished game left this long may be cleared by anyone in the Room. The rules repeat it. */
export const STALE = 7 * 86_400_000;
/** Cell `i` is written `CELLS[i]`. */
export const CELLS = "0123456789abcdefghijklmnopqrstuvwxyzABCDEF";

interface Game {
  name: string;
  cols: number;
  rows: number;
  /** The opening pieces, by cell. */
  start(): [number, Side][];
  /** The cells a move at `cell` would turn over; null if `side` can't play there. */
  move(board: Board, cell: number, side: Side): number[] | null;
  /** Ends the game early at a move just made: the cells that win it. */
  wins?(board: Board, cell: number, side: Side): number[] | null;
}
export type Board = (Side | undefined)[];

const AROUND = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]] as const;
const inside = (g: Game, c: number, r: number) => c >= 0 && c < g.cols && r >= 0 && r < g.rows;

/** The other side's pieces trapped by `side` playing at `cell`. */
function trapped(board: Board, cell: number, side: Side): number[] {
  const g = games.othello, x = cell % g.cols, y = (cell / g.cols) | 0;
  return AROUND.flatMap(([dx, dy]) => {
    const line: number[] = [];
    for (let c = x + dx, r = y + dy; inside(g, c, r); c += dx, r += dy) {
      const i = r * g.cols + c;
      if (board[i] === undefined) break;
      if (board[i] === side) return line;
      line.push(i);
    }
    return [];
  });
}

/** Four or more of `side` in a line through `cell`, or null. */
function four(board: Board, cell: number, side: Side): number[] | null {
  const g = games.four, x = cell % g.cols, y = (cell / g.cols) | 0;
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]] as const) {
    const line = [cell];
    for (const way of [1, -1])
      for (let c = x + dx * way, r = y + dy * way; inside(g, c, r) && board[r * g.cols + c] === side; c += dx * way, r += dy * way) line.push(r * g.cols + c);
    if (line.length >= 4) return line;
  }
  return null;
}

export const games: Record<GameKind, Game> = {
  othello: {
    name: "Othello",
    cols: 6,
    rows: 6,
    start: () => [[14, 1], [15, 0], [20, 0], [21, 1]],
    move(board, cell, side) {
      if (board[cell] !== undefined) return null;
      const turned = trapped(board, cell, side);
      return turned.length ? turned : null;
    },
  },
  four: {
    name: "Drop four",
    cols: 7,
    rows: 6,
    start: () => [],
    // A piece rests on the floor or on another.
    move: (board, cell) => (board[cell] === undefined && (cell + 7 >= 42 || board[cell + 7] !== undefined) ? [] : null),
    wins: four,
  },
};

export interface Position {
  board: Board;
  /** Whose move it is, while it isn't over. */
  next: Side;
  over: boolean;
  /** Unset while it runs, and for a draw. */
  winner?: Side;
  /** The last move's cell, and what it turned over. */
  last?: number;
  turned: number[];
  /** The side after the last mover had no move, so the same one goes again. */
  passed: boolean;
  /** The four in a row. */
  line: number[];
  /** Where `next` may play. */
  legal: number[];
  /** Each side's pieces. */
  count: [number, number];
  moves: number;
}

const movesFor = (g: Game, board: Board, side: Side) => [...Array(g.cols * g.rows).keys()].filter((i) => g.move(board, i, side));

/** The position after `log`. A move the game doesn't allow (only a forged one) ends the replay there. */
export function replay(kind: GameKind, log = ""): Position {
  const g = games[kind];
  const board: Board = Array(g.cols * g.rows).fill(undefined);
  for (const [i, side] of g.start()) board[i] = side;
  let next: Side = 0, last: number | undefined, winner: Side | undefined;
  let turned: number[] = [], line: number[] = [], passed = false, over = false, moves = 0;
  for (const ch of log) {
    const cell = CELLS.indexOf(ch);
    const flips = over || cell < 0 || cell >= board.length ? null : g.move(board, cell, next);
    if (!flips) break;
    const side: Side = next, other = (1 - side) as Side;
    for (const i of [cell, ...flips]) board[i] = side;
    [last, turned, passed, moves] = [cell, flips, false, moves + 1];
    const won = g.wins?.(board, cell, side);
    if (won) [over, winner, line] = [true, side, won];
    else if (movesFor(g, board, other).length) next = other;
    else if (movesFor(g, board, side).length) passed = true;
    else over = true;
  }
  const count: [number, number] = [board.filter((s) => s === 0).length, board.filter((s) => s === 1).length];
  // With no four in a row, a full Drop four is a draw; Othello goes to the most pieces.
  if (over && winner === undefined && !g.wins && count[0] !== count[1]) winner = count[0] > count[1] ? 0 : 1;
  return { board, next, over, winner, last, turned, passed, line, legal: over ? [] : movesFor(g, board, next), count, moves };
}

/** Whether the table is anyone's to set a new game out on: nothing there, a finished game, a player gone, or one long left. */
export function free(t: RawTable | undefined, members: ReadonlySet<string>, now: number) {
  return !t || !!t.over || gone(t, members) !== undefined || now - t.at > STALE;
}

/** A player of this game who is no longer in the Room. */
export const gone = (t: RawTable, members: ReadonlySet<string>) => [t.host, t.guest].find((u) => u !== undefined && !members.has(u));

export const plays = (t: RawTable, uid: string) => t.host === uid || t.guest === uid;
export const otherPlayer = (t: { host: string; guest?: string }, uid: string) => (t.host === uid ? t.guest : t.host);

/** Who moves first when `guest` sits down: whoever didn't last time, or the newcomer to the table. */
export function firstMover(host: string, guest: string, last?: PastGame) {
  return last?.first === host ? guest : last?.first === guest ? host : guest;
}

/** Which finished game this was, for a device to remember having shown it. */
export const gameSig = (p: PastGame) => `${p.game} ${p.first} ${p.log}`;
/** Whether `me` played the last game and this device, which last showed `seen`, has yet to show them how it ended. */
export const resultDue = (p: PastGame | undefined, me: string, seen: string) => !!p && (p.first === me || p.other === me) && seen !== gameSig(p);

/** Why the table wants `me`: my move, a friend waiting for someone, or a game of mine that ended while I was out. */
export type Call = "turn" | "waiting" | "over";
export function tableCall(t: RawTable | undefined, me: string, members: ReadonlySet<string>, seen: number): Call | undefined {
  if (!t || gone(t, members) !== undefined) return;
  if (!t.guest) return t.host === me ? undefined : "waiting";
  if (!plays(t, me)) return;
  if (t.over) return seen !== t.at ? "over" : undefined;
  return t.turn === me ? "turn" : undefined;
}
