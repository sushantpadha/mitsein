// One penalty kick: the goal's six cells, the power meter and what a kick and a dive come to. Pure.
// Every number the human tunes by playing is in `TUNING`. It starts on the easy side, in the kicker's favour.

export const TUNING = {
  /** The power meter: how long the marker takes to sweep from 0 to 100 and back, in ms. Longer is easier. */
  meterMs: 2400,
  /** The sweet spot, as power from..to out of 100: the ball goes where it was aimed. A wider band is easier. */
  sweet: { from: 45, to: 85 },
  /** Over `sweet.to` the ball sails over the bar and never scores. Under `sweet.from` the kick is soft, and the keeper's reach grows by this many cells. */
  softReach: 1,
  /** How many cells to each side of the dive a keeper's gloves reach along the row. 0 is only the cell dived to. */
  keeperReach: 0,
  /** How long a turn waits for a pick before the Member is skipped, in ms. `database.rules.json` has the same 45000. */
  turnMs: 45_000,
  /** How long the shot plays out on every screen before the next turn can be taken, in ms. */
  revealMs: 1800,
};

/** A cell of the goal: `col` 0..2 left to right, `row` 0 low and 1 high. */
export interface Cell {
  col: number;
  row: number;
}
export const COLS = 3;
export const ROWS = 2;
export interface Kick extends Cell {
  /** 0..100, where the marker was stopped. */
  power: number;
}
export type Dive = Cell;
export type Outcome = "goal" | "saved" | "over";

export const cellName = (c: Cell) => `${c.row ? "high" : "low"} ${["left", "middle", "right"][c.col]}`;

/** The marker's place, 0..100, `ms` after the meter started: it sweeps up and back down again. */
export function meterAt(ms: number, period = TUNING.meterMs): number {
  const p = (((ms % (2 * period)) + 2 * period) % (2 * period)) / period;
  return Math.round((p <= 1 ? p : 2 - p) * 100);
}

export const inSweetSpot = (power: number) => power >= TUNING.sweet.from && power <= TUNING.sweet.to;

/** What a kick comes to against a dive. Power over the sweet spot goes over the bar; under it the keeper reaches further. */
export function resolveKick(kick: Kick, dive: Dive): Outcome {
  if (kick.power > TUNING.sweet.to) return "over";
  const reach = TUNING.keeperReach + (kick.power < TUNING.sweet.from ? TUNING.softReach : 0);
  return dive.row === kick.row && Math.abs(dive.col - kick.col) <= reach ? "saved" : "goal";
}

/** The cell an arrow key moves to from `c`, staying on the goal. */
export function moveCell(c: Cell, key: string): Cell {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[key];
  return d ? { col: Math.min(COLS - 1, Math.max(0, c.col + d[0])), row: Math.min(ROWS - 1, Math.max(0, c.row + d[1])) } : c;
}
