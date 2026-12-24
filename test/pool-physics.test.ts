import { describe, expect, it } from "vitest";
import { aimFromPull, cleared, dirOf, firstContact, fromStored, OBJECTS, POCKETS, pullLength, rack, respot, roll, speedOf, toStored, TUNING, type Aim, type Ball } from "../src/pool/physics";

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
  it("has the cue ball and six more, all on the table and none touching", () => {
    const balls = rack();
    expect(balls.map((b) => b.id)).toEqual([0, ...OBJECTS]);
    for (const b of balls) expect(inside(b)).toBe(true);
    for (const a of balls) for (const b of balls) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(2 * R);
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
      expect([...objectsLeft, ...objectsPotted].sort()).toEqual(OBJECTS);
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
    const table: Ball[] = [{ id: 0, x: 80, y: 60 }, { id: 1, x: 80, y: 30 }];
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

  it("is on the easy side: the pockets are bigger than a ball", () => {
    for (const p of POCKETS) expect(p.r).toBeGreaterThan(2 * R);
    expect(POCKETS).toHaveLength(6);
  });
});

describe("the aim guide", () => {
  const table: Ball[] = [{ id: 0, x: 20, y: 40 }, { id: 1, x: 70, y: 40 }, { id: 2, x: 20, y: 70 }];
  it("finds the first ball on the line, where the cue ball would touch it", () => {
    const hit = firstContact(table, 0);
    expect(hit).toMatchObject({ hit: "ball", id: 1 });
    expect(hit.dist).toBeCloseTo(50 - 2 * R, 5);
  });
  it("misses a ball off to the side, and finds the cushion instead", () => {
    const hit = firstContact(table, 3600 - 450);
    expect(hit.hit).toBe("cushion");
    expect(firstContact(table, 1800)).toMatchObject({ hit: "cushion" });
    expect(firstContact(table, 1800).dist).toBeCloseTo(20 - R, 5);
  });
  it("ignores a ball behind", () => {
    expect(firstContact(table, 1800).hit).toBe("cushion");
  });
  it("points where the aim says: 0 is right, 900 is down", () => {
    expect(dirOf(0).x).toBeCloseTo(1);
    expect(dirOf(900).y).toBeCloseTo(1);
  });
});

describe("dragging from the cue ball", () => {
  const from = { x: 40, y: 40 };
  it("aims at the pointer, and the further the pull the harder", () => {
    expect(aimFromPull(from, { x: 90, y: 40 })).toMatchObject({ ang: 0 });
    expect(aimFromPull(from, { x: 40, y: 90 })).toMatchObject({ ang: 900 });
    expect(aimFromPull(from, { x: 40, y: 0 })).toMatchObject({ ang: 2700 });
    const soft = aimFromPull(from, { x: 40 + TUNING.pull.min + 5, y: 40 })!;
    const hard = aimFromPull(from, { x: 40 + TUNING.pull.max + 50, y: 40 })!;
    expect(hard.pw).toBe(100);
    expect(soft.pw).toBeLessThan(hard.pw);
    expect(pullLength(100)).toBe(TUNING.pull.max);
  });
  it("is no shot under the least pull, and its angle stays in 0..3599", () => {
    expect(aimFromPull(from, { x: 42, y: 41 })).toBeNull();
    for (let a = 0; a < 360; a += 7) {
      const t = aimFromPull(from, { x: 40 + 30 * Math.cos((a * Math.PI) / 180), y: 40 + 30 * Math.sin((a * Math.PI) / 180) })!;
      expect(t.ang).toBeGreaterThanOrEqual(0);
      expect(t.ang).toBeLessThan(3600);
      expect(Number.isInteger(t.ang) && Number.isInteger(t.pw)).toBe(true);
    }
  });
});
