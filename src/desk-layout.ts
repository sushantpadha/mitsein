// Member count + Desk order -> where each Desk, chair and Character sits.
// The Room is an 11x9 grid of 16px tiles; x/y below are in tiles.
export type DeskShape = "backslash" | "slash" | "bar";
export type Facing = "left" | "right" | "down";
export interface DeskSpot {
  desk: { x: number; y: number; w: number; h: number };
  shape: DeskShape;
  seat: { x: number; y: number };
  facing: Facing;
}

const upperLeft: DeskSpot = { desk: { x: 3, y: 2, w: 2, h: 2 }, shape: "backslash", seat: { x: 2, y: 2 }, facing: "right" };
const upperRight: DeskSpot = { desk: { x: 6, y: 2, w: 2, h: 2 }, shape: "slash", seat: { x: 8, y: 2 }, facing: "left" };
const lowerLeft: DeskSpot = { desk: { x: 3, y: 4, w: 2, h: 2 }, shape: "slash", seat: { x: 2, y: 5 }, facing: "right" };
const lowerRight: DeskSpot = { desk: { x: 6, y: 4, w: 2, h: 2 }, shape: "backslash", seat: { x: 8, y: 5 }, facing: "left" };
const down = (s: DeskSpot, dy: number): DeskSpot => ({
  ...s,
  desk: { ...s.desk, y: s.desk.y + dy },
  seat: { ...s.seat, y: s.seat.y + dy },
});
const topBar: DeskSpot = { desk: { x: 4, y: 2, w: 3, h: 1 }, shape: "bar", seat: { x: 5, y: 1 }, facing: "down" };

const layouts: Record<number, DeskSpot[]> = {
  1: [down(upperLeft, 1)],
  // A V: two diagonal Desks meeting towards the bottom centre.
  2: [down(upperLeft, 1), down(upperRight, 1)],
  // The V plus a bar across its top.
  3: [down(upperLeft, 2), down(upperRight, 2), topBar],
  // An X: the V with an inverted V below it.
  4: [upperLeft, upperRight, lowerLeft, lowerRight],
};

/** Spots for `count` Members, in Desk order. */
export const deskLayout = (count: number): DeskSpot[] => layouts[Math.min(Math.max(count, 1), 4)];

type Tile = { x: number; y: number };
const BREAK_ROW = 7;
const breakSpots: Tile[] = [
  { x: 4, y: BREAK_ROW },
  { x: 6, y: BREAK_ROW },
  { x: 5, y: BREAK_ROW },
  { x: 3, y: BREAK_ROW },
];
export const breakSpot = (i: number) => breakSpots[i % breakSpots.length];

/**
 * The tiles a Character steps through from its seat to its Break spot:
 * out to the side aisle, down to the Break row, then along it.
 */
export function breakRoute(seat: Tile, spot: Tile): Tile[] {
  const aisle = seat.x <= 5 ? 2 : 8;
  const corners = [seat, { x: aisle, y: seat.y }, { x: aisle, y: spot.y }, spot];
  const route: Tile[] = [seat];
  for (let i = 1; i < corners.length; i++) {
    const to = corners[i];
    let at = route[route.length - 1];
    while (at.x !== to.x || at.y !== to.y) {
      at = { x: at.x + Math.sign(to.x - at.x), y: at.x === to.x ? at.y + Math.sign(to.y - at.y) : at.y };
      route.push(at);
    }
  }
  return route;
}
