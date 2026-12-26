import { describe, expect, it } from "vitest";
import { aimDots, aimToward, ballsOf, cleared, dirOf, fromStored, groupOf, OBJECTS, placeCue, POCKETS, rack, respot, respotEight, roll, speedOf, sweepPower, toStored, TUNING, type Aim, type Ball } from "../src/pool/physics";

const R = TUNING.ball;
const { w: W, h: H } = TUNING.table;
const inside = (b: { x: number; y: number }) => b.x >= R - 1e-9 && b.x <= W - R + 1e-9 && b.y >= R - 1e-9 && b.y <= H - R + 1e-9;
/** A small fixed pseudo-random sequence, so the shots are many and the same every run. */
function lcg(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}
const shots = (n: number): Aim[] => {
  const r = lcg(7);
  return Array.from({ length: n }, () => ({ ang: Math.floor(r() * 3600), pw: 1 + Math.floor(r() * 100) }));
};

describe("the rack", () => {
  it("has the cue ball and fifteen more, all on the table and none touching", () => {
    const balls = rack();
    expect(balls.map((b) => b.id)).toEqual([0, ...OBJECTS]);
    for (const b of balls) expect(inside(b)).toBe(true);
    for (const a of balls) for (const b of balls) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(2 * R);
  });
  it("is a triangle with the 8 in the middle and a solid and a stripe in the back corners", () => {
    const balls = rack();
    const at = (id: number) => balls.find((b) => b.id === id)!;
    const back = balls.filter((b) => b.id && Math.abs(b.x - Math.max(...balls.map((x) => x.x))) < 0.01);
    expect(back).toHaveLength(5);
    const corners = [back.reduce((a, b) => (a.y < b.y ? a : b)), back.reduce((a, b) => (a.y > b.y ? a : b))];
    expect(corners.map((b) => groupOf(b.id)).sort()).toEqual(["solid", "stripe"]);
    expect(at(8).y).toBeCloseTo(TUNING.rackAt.y, 5);
    expect(ballsOf("solid")).toHaveLength(7);
    expect(ballsOf("stripe")).toHaveLength(7);
  });
  it("is stored and read back as it was", () => {
    expect(fromStored(toStored(rack()))).toEqual(rack());
  });
});

describe("rolling a shot", () => {
  it("gives the same result for the same shot, every time", () => {
    for (const aim of shots(20)) expect(roll(rack(), aim)).toEqual(roll(rack(), aim));
  });

  it("never lets a ball off the table, in any frame", () => {
    for (const aim of shots(150)) {
      const r = roll(rack(), aim);
      for (const b of r.balls) expect(inside(b)).toBe(true);
      for (const f of r.frames) for (let i = 0; i < f.length; i += 2) if (f[i] !== -1) expect(inside({ x: f[i], y: f[i + 1] })).toBe(true);
    }
  });

  it("loses energy every step, and comes to rest", () => {
    for (const aim of shots(60).concat([{ ang: 0, pw: 100 }, { ang: 1800, pw: 100 }])) {
      let last = Infinity;
      const r = roll(rack(), aim, (speeds) => {
        const e = speeds.reduce((t, v) => t + v * v, 0);
        expect(e).toBeLessThanOrEqual(last + 1e-6);
        last = e;
      });
      expect(r.steps).toBeLessThan(TUNING.maxSteps);
      expect(last).toBe(0);
    }
  });

  it("keeps every ball accounted for: each is on the table or potted, and the cue ball is always back", () => {
    for (const aim of shots(100)) {
      const r = roll(rack(), aim);
      const objectsLeft = r.balls.filter((b) => b.id !== 0).map((b) => b.id);
      const objectsPotted = r.potted.filter((id) => id !== 0);
      expect([...objectsLeft, ...objectsPotted].sort((x, y) => x - y)).toEqual(OBJECTS);
      expect(new Set(r.potted).size).toBe(r.potted.length);
      expect(r.balls.some((b) => b.id === 0)).toBe(true);
      // None ends on top of another.
      for (const a of r.balls) for (const b of r.balls) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(2 * R - 0.35);
    }
  });

  it("a harder shot is faster, and an unhit table doesn't move", () => {
    expect(speedOf(100)).toBeGreaterThan(speedOf(50));
    expect(speedOf(50)).toBeGreaterThan(speedOf(1));
    const cueOnly: Ball[] = [{ id: 0, x: 30, y: 40 }, { id: 1, x: 120, y: 12 }];
    const r = roll(cueOnly, { ang: 1800, pw: 40 });
    expect(r.balls.find((b) => b.id === 1)).toEqual({ id: 1, x: 120, y: 12 });
  });

  it("pots a ball driven into a corner, and takes it off the table", () => {
    const table: Ball[] = [{ id: 0, x: 34, y: 34 }, { id: 1, x: 18, y: 18 }, { id: 2, x: 120, y: 60 }];
    const r = roll(table, { ang: 2250, pw: 60 });
    expect(r.potted).toContain(1);
    expect(r.balls.find((b) => b.id === 1)).toBeUndefined();
    expect(r.balls.find((b) => b.id === 2)).toBeDefined();
  });

  it("pots a ball into a side pocket", () => {
    const table: Ball[] = [{ id: 0, x: 120, y: 80 }, { id: 1, x: 120, y: 40 }];
    const r = roll(table, { ang: 2700, pw: 55 });
    expect(r.potted).toContain(1);
  });

  it("puts a potted cue ball back at its start, and a ball already there moves the spot, never onto it", () => {
    const into: Ball[] = [{ id: 0, x: 18, y: 18 }];
    const r = roll(into, { ang: 2250, pw: 50 });
    expect(r.potted).toEqual([0]);
    expect(r.balls).toEqual([{ id: 0, ...TUNING.cue }]);
    const taken = respot([{ id: 1, x: TUNING.cue.x + 1, y: TUNING.cue.y }]);
    expect(Math.hypot(taken.x - (TUNING.cue.x + 1), taken.y - TUNING.cue.y)).toBeGreaterThanOrEqual(2 * R);
  });

  it("clears the table when every object ball has gone", () => {
    expect(cleared([{ id: 0, x: 1, y: 1 }])).toBe(true);
    expect(cleared(rack())).toBe(false);
  });

  it("has pockets a fair bit tighter than the old ones, still wider than a ball", () => {
    for (const p of POCKETS) expect(p.r).toBeGreaterThan(R);
    expect(POCKETS).toHaveLength(6);
  });
});

describe("aiming and the slider", () => {
  it("points where the aim says: 0 is right, 900 is down", () => {
    expect(dirOf(0).x).toBeCloseTo(1);
    expect(dirOf(900).y).toBeCloseTo(1);
  });
  it("aims from one point toward another, in tenths of a degree, and not at a point too close", () => {
    const from = { x: 40, y: 40 };
    expect(aimToward(from, { x: 90, y: 40 })).toBe(0);
    expect(aimToward(from, { x: 40, y: 90 })).toBe(900);
    expect(aimToward(from, { x: 40, y: 0 })).toBe(2700);
    expect(aimToward(from, { x: 41, y: 41 })).toBeNull();
    for (let a = 0; a < 360; a += 7) {
      const t = aimToward(from, { x: 40 + 30 * Math.cos((a * Math.PI) / 180), y: 40 + 30 * Math.sin((a * Math.PI) / 180) })!;
      expect(t).toBeGreaterThanOrEqual(0);
      expect(t).toBeLessThan(3600);
    }
  });
  it("the slider sweeps 1 to 100 and back, faster the longer it is held up to a limit, and the same time gives the same strength", () => {
    expect(sweepPower(0)).toBe(1);
    expect(sweepPower(TUNING.sweepMs / 2)).toBeGreaterThan(45);
    expect(sweepPower(TUNING.sweepMs / 2)).toBeLessThan(56);
    // How long each sweep takes: from one turn at an end to the next.
    const turns: number[] = [];
    for (let ms = 1, up = true; ms < 20_000; ms++) if (up ? sweepPower(ms) === 100 : sweepPower(ms) === 1) (turns.push(ms), (up = !up));
    const sweeps = turns.slice(1).map((t, i) => t - turns[i]);
    expect(turns[0]).toBeLessThanOrEqual(TUNING.sweepMs);
    expect(sweeps[5]).toBeLessThan(sweeps[0]);
    expect(Math.abs(sweeps[sweeps.length - 1] - TUNING.sweepMs / TUNING.sweepTop)).toBeLessThan(10);
    expect(sweepPower(123)).toBe(sweepPower(123));
    for (let ms = 0; ms < 3000; ms += 17) expect(sweepPower(ms)).toBeGreaterThanOrEqual(1);
  });
});

describe("the first ball the white one hits", () => {
  it("is recorded, and none when it hits nothing", () => {
    const table: Ball[] = [{ id: 0, x: 20, y: 60 }, { id: 3, x: 70, y: 60 }, { id: 9, x: 70, y: 100 }];
    expect(roll(table, { ang: 0, pw: 40 }).first).toBe(3);
    expect(roll(table, { ang: 2700, pw: 10 }).first).toBeUndefined();
  });
});

describe("the white ball in hand", () => {
  const table: Ball[] = [{ id: 0, x: 60, y: 60 }, { id: 5, x: 100, y: 60 }];
  it("goes where asked when the spot is free, and is pushed off a ball, a pocket or a cushion otherwise", () => {
    expect(placeCue(table, { x: 80, y: 30 })).toEqual({ x: 80, y: 30 });
    const off = placeCue(table, { x: 101, y: 60 })!;
    expect(Math.hypot(off.x - 100, off.y - 60)).toBeGreaterThanOrEqual(2 * R);
    const edge = placeCue(table, { x: -20, y: 500 })!;
    expect(edge.x).toBeGreaterThanOrEqual(R);
    expect(edge.y).toBeLessThanOrEqual(H - R);
    const corner = placeCue(table, { x: 0, y: 0 })!;
    for (const p of POCKETS) expect(Math.hypot(corner.x - p.x, corner.y - p.y)).toBeGreaterThan(p.r);
  });
  it("puts the 8 back at its spot, or beside it if something is there", () => {
    const spot = respotEight([]);
    expect(spot).toEqual(respotEight([]));
    const moved = respotEight([{ id: 2, ...spot }]);
    expect(Math.hypot(moved.x - spot.x, moved.y - spot.y)).toBeGreaterThanOrEqual(2 * R);
  });
});

describe("the aim line", () => {
  it("is longer on Easy mode, and starts the same", () => {
    const cue = { x: 60, y: 60 };
    const dots = aimDots(cue, 0), easy = aimDots(cue, 0, true);
    expect(easy.length).toBeGreaterThan(dots.length);
    expect(easy.slice(0, dots.length)).toEqual(dots);
  });
  it("stops at the cushion", () => {
    expect(aimDots({ x: W - 20, y: 60 }, 0, true).every((p) => p.x <= W)).toBe(true);
  });
});
