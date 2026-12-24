import { describe, expect, it } from "vitest";
import { ARCADE, arcadeSpot, bodyAt, couchSpot, deskLayout, REFILL_SPOT, RADIO, solidCounter, standSpot, WATER_SPOT, XMAS_TREE } from "../src/desk-layout";
import { furniture, spriteSize, xmasTree } from "../src/assets";
import { FOOTBALL_HOME } from "../src/view-model";
import { findPath, nearest } from "../src/paths";
import { overlaps, roomFloor, spotAt } from "../src/places";
import { timerChangedAt, type RawTimer } from "../src/timers";

const themes = ["lofi", "christmas"] as const;
const usualSpots = [...[0, 1, 2, 3].map(standSpot), ...[0, 1, 2, 3].map(arcadeSpot), REFILL_SPOT, WATER_SPOT];
/** How far off a spot the nearest floor may be: 4 Desks squeeze the machines, and the far end of the Arcade queue leans 9 px onto the Couch. */
const slack = (s: { x: number }) => (s.x === REFILL_SPOT.x || s.x === WATER_SPOT.x ? 13 : s.x === arcadeSpot(2).x ? 10 : 4);

describe("Pathfinding", () => {
  it("every standing spot can be reached, with one to four Desks", () => {
    for (const theme of themes)
      for (const n of [1, 2, 3, 4]) {
        const f = roomFloor(n, theme);
        for (const s of usualSpots) {
          const q = nearest(f, s);
          expect(Math.hypot(q.x - s.x, q.y - s.y), `${theme}, ${n} desks, ${s.x},${s.y} -> ${q.x},${q.y}`).toBeLessThanOrEqual(slack(s));
        }
      }
  });

  it("a walk goes round the Desks and furniture, from any seat to any spot", () => {
    for (const n of [1, 2, 3, 4]) {
      const f = roomFloor(n, "lofi"), desks = deskLayout(n);
      const hits = solidCounter(desks, []);
      const seats = [...desks.map((d) => d.atDesk), couchSpot(0, 2)];
      const ends = [...usualSpots, { x: 0, y: 28 }, { x: 160, y: 128 }, { x: 80, y: 128 }].map((p) => nearest(f, p));
      for (const from of [...seats, ...ends])
        for (const to of ends) {
          const route = findPath(f, from, to);
          expect(route[0]).toEqual(from);
          expect(route[route.length - 1]).toEqual(to);
          // Only the first leg, off a seat, may cross anything.
          const skip = seats.includes(from) ? 1 : 0;
          for (let i = skip + 1; i < route.length; i++) {
            const a = route[i - 1], b = route[i], steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
            for (let k = 0; k <= steps; k++) {
              const p = { x: Math.round(a.x + ((b.x - a.x) * k) / steps), y: Math.round(a.y + ((b.y - a.y) * k) / steps) };
              expect(hits(bodyAt(p)), `${n} desks, ${JSON.stringify(route)}`).toBe(0);
            }
          }
        }
    }
  });

  it("is straightened, not a staircase, and the same every time", () => {
    const f = roomFloor(1, "lofi");
    const route = findPath(f, { x: 20, y: 60 }, { x: 40, y: 90 });
    expect(route).toHaveLength(2);
    const long = findPath(f, { x: 2, y: 60 }, { x: 150, y: 70 });
    expect(long.length).toBeLessThan(7);
    expect(findPath(f, { x: 2, y: 60 }, { x: 150, y: 70 })).toEqual(long);
  });

  it("snaps a tap on a Desk, the wall or the corner to the nearest reachable spot", () => {
    for (const n of [1, 2, 3, 4]) {
      const f = roomFloor(n, "lofi"), desk = deskLayout(n)[0].desk;
      for (const tap of [{ x: desk.x + 28, y: desk.y + 18 }, { x: 88, y: 0 }, { x: -20, y: 200 }]) {
        const p = spotAt(f, tap, []);
        expect(f.main[(p.y - 28) * 161 + p.x]).toBe(1);
        expect(nearest(f, p)).toEqual(p);
      }
    }
    // On open floor the Character's feet land on the tap.
    expect(spotAt(roomFloor(1, "lofi"), { x: 40, y: 100 }, [])).toEqual({ x: 32, y: 85 });
  });

  it("puts a second Character beside one already there", () => {
    const f = roomFloor(1, "lofi"), first = spotAt(f, { x: 40, y: 100 }, []);
    const second = spotAt(f, { x: 40, y: 100 }, [first]);
    expect(overlaps(first, second)).toBe(false);
    expect(second.y).toBe(first.y);
    expect(Math.abs(second.x - first.x)).toBe(14);
  });
});

describe("Cold Christmas", () => {
  const box = (art: string, feet: { x: number; y: number }) => {
    const { w, h } = spriteSize(art), x = Math.round(feet.x - w / 2);
    return { x, y: feet.y - h, r: x + w, b: feet.y };
  };
  it("keeps the tree clear of the Arcade, the radio and the Football", () => {
    const tree = box(xmasTree, XMAS_TREE);
    for (const o of [box(furniture.arcade, ARCADE), box(furniture.radio, RADIO)])
      expect(tree.x >= o.r || o.x >= tree.r || tree.y >= o.b || o.y >= tree.b).toBe(true);
    // The Football rests beside the tree's upper boughs, which are narrower than its box.
    expect(FOOTBALL_HOME.x).toBeLessThan(XMAS_TREE.x - 10);
  });
});

describe("When a timer last changed", () => {
  const MIN = 60_000;
  const t = 1_000_000_000;
  const focus: RawTimer = { phase: "focus", startedAt: t, changedAt: t + 1, endsAt: t + 25 * MIN, focusMin: 25, breakMin: 5 };

  it("is the start, then the Focus running out, then its Break running out", () => {
    expect(timerChangedAt(focus, t + MIN)).toBe(t + 1);
    expect(timerChangedAt(focus, t + 25 * MIN)).toBe(t + 25 * MIN);
    expect(timerChangedAt(focus, t + 40 * MIN)).toBe(t + 30 * MIN);
  });

  it("is a Break's start, then its end", () => {
    const rest: RawTimer = { ...focus, phase: "break", endsAt: t + 5 * MIN };
    expect(timerChangedAt(rest, t + MIN)).toBe(t + 1);
    expect(timerChangedAt(rest, t + 6 * MIN)).toBe(t + 5 * MIN);
  });

  it("is a stop, and falls back to the start on a timer without it", () => {
    expect(timerChangedAt({ phase: "none", changedAt: t, focusMin: 25, breakMin: 5 }, t + MIN)).toBe(t);
    expect(timerChangedAt({ ...focus, changedAt: undefined }, t + MIN)).toBe(t);
    expect(timerChangedAt(undefined, t)).toBe(0);
  });
});
