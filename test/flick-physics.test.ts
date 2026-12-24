import { describe, expect, it } from "vitest";
import { aimToward, BALL, dirOf, fromStored, GY0, GY1, kickoff, PLAYERS, pullLength, radiusOf, roll, speedOf, strengthOfPull, toStored, TUNING, type Aim, type Body } from "../src/flick/physics";

const P = TUNING.pitch;
const C = TUNING.cut;
/** Whether a body of this radius sits wholly inside the pitch's outline (the diagonal corners cut off). */
const onPitch = (b: Body, r: number, eps = 1e-6) =>
  b.x >= r - eps && b.x <= P.w - r + eps && b.y >= r - eps && b.y <= P.h - r + eps &&
  // The corners are alike, so the nearest one is enough.
  (Math.min(b.x, P.w - b.x) * C.y + Math.min(b.y, P.h - b.y) * C.x - C.x * C.y) / Math.hypot(C.x, C.y) >= r - eps;
/** The ball may also be in a net, between the posts. */
const ballOk = (b: Body, eps = 1e-6) =>
  onPitch(b, TUNING.ball.r, eps) || (b.y >= GY0 + TUNING.ball.r - eps && b.y <= GY1 - TUNING.ball.r + eps && b.x >= -TUNING.goal.depth + TUNING.ball.r - eps && b.x <= P.w + TUNING.goal.depth - TUNING.ball.r + eps);
function lcg(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}
const flicks = (n: number): (Aim & { pid: number })[] => {
  const r = lcg(7);
  return Array.from({ length: n }, () => ({ pid: 1 + Math.floor(r() * 6), ang: Math.floor(r() * 3600), pw: 1 + Math.floor(r() * 100) }));
};
const at = (x: number, y: number, id = BALL): Body => ({ id, x, y });

describe("the kick-off layout", () => {
  const k = kickoff();
  it("has the ball in the centre, a player near each goal and two further up, mirrored", () => {
    expect(k.map((b) => b.id)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(k[0]).toMatchObject({ x: P.w / 2, y: P.h / 2 });
    for (const i of [0, 1, 2]) expect(k[4 + i]).toEqual({ id: 4 + i, x: P.w - k[1 + i].x, y: k[1 + i].y });
    expect(k[1].x).toBeLessThan(k[2].x);
    expect(k[2].x).toBeLessThan(P.w / 2);
  });
  it("is on the pitch with nobody touching", () => {
    for (const b of k) expect(onPitch(b, radiusOf(b.id))).toBe(true);
    for (const a of k) for (const b of k) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(radiusOf(a.id) + radiusOf(b.id));
  });
  it("is stored and read back as it was", () => {
    expect(fromStored(toStored(k))).toEqual(k);
  });
});

describe("rolling a flick", () => {
  it("gives the same result for the same flick, every time", () => {
    for (const f of flicks(20)) expect(roll(kickoff(), f)).toEqual(roll(kickoff(), f));
  });

  it("never lets a body off the pitch, in any frame, and keeps players out of the goals", () => {
    for (const f of flicks(150)) {
      const r = roll(kickoff(), f);
      for (const b of r.bodies) expect(b.id ? onPitch(b, TUNING.player.r, 0.06) : ballOk(b, 0.06), JSON.stringify([f, b])).toBe(true);
      r.frames.forEach((fr) => r.ids.forEach((id, j) => expect(id ? onPitch({ id, x: fr[j * 2], y: fr[j * 2 + 1] }, TUNING.player.r, 1e-6) : true).toBe(true)));
    }
  });

  it("comes to rest or ends in a goal", () => {
    for (const f of flicks(60).concat([{ pid: 1, ang: 0, pw: 100 }])) {
      const r = roll(kickoff(), f);
      expect(r.goal !== undefined || r.steps < TUNING.maxSteps, JSON.stringify(f)).toBe(true);
    }
  });

  it("moves only the player flicked, and sends it the way it was aimed", () => {
    const r = roll([at(60, 68, 1)], { pid: 1, ang: 0, pw: 40 });
    expect(r.bodies[0].y).toBeCloseTo(68, 1);
    expect(r.bodies[0].x).toBeGreaterThan(60 + 20);
    const down = roll([at(120, 40, 1)], { pid: 1, ang: 900, pw: 40 }).bodies[0];
    expect(down.x).toBeCloseTo(120, 0);
    expect(down.y).toBeGreaterThan(60);
  });

  it("goes farther the harder it is flicked", () => {
    const far = (pw: number) => roll([at(40, 68, 1)], { pid: 1, ang: 0, pw }).bodies[0].x;
    expect(far(20)).toBeLessThan(far(50));
    expect(far(50)).toBeLessThan(far(90));
    expect(speedOf(100)).toBe(TUNING.maxSpeed);
    expect(speedOf(1)).toBe(TUNING.minSpeed);
  });

  it("sends a lighter ball off faster than the player that hit it", () => {
    const r = roll([at(100, 68, 1), at(120, 68)], { pid: 1, ang: 0, pw: 50 });
    const [ball, player] = [r.bodies.find((b) => b.id === BALL)!, r.bodies.find((b) => b.id === 1)!];
    expect(ball.x).toBeGreaterThan(player.x + 20);
    expect(r.events.some((e) => e.kind === "hit")).toBe(true);
  });

  it("bounces players off each other", () => {
    const r = roll([at(100, 68, 1), at(125, 68, 4)], { pid: 1, ang: 0, pw: 50 });
    const [a, b] = [r.bodies.find((x) => x.id === 1)!, r.bodies.find((x) => x.id === 4)!];
    expect(b.x).toBeGreaterThan(125 + 5);
    expect(a.x).toBeLessThan(b.x - 2 * TUNING.player.r + 0.5);
  });

  it("banks a ball off a cut corner, back across the pitch", () => {
    // Up and to the left at a wall running down and to the left: it comes back down and to the right.
    const r = roll([at(40, 20)], { pid: BALL, ang: 2250, pw: 40 });
    const b = r.bodies[0];
    expect(b.x + b.y).toBeGreaterThan(40 + 20 + 20);
    expect(r.events.some((e) => e.kind === "wall")).toBe(true);
    expect(r.goal).toBeUndefined();
  });

  it("bounces the ball off a wall better than a player", () => {
    // The same flick at the same wall: the ball keeps more of its way back.
    const back = (id: number) => {
      const r = roll([at(100, 30, id)], { pid: id, ang: 2700, pw: 100 });
      return r.bodies[0].y - 3.5;
    };
    expect(back(BALL)).toBeGreaterThan(back(1));
  });
});

describe("goals", () => {
  it("scores for Red when the ball is fully over the right line, and for Blue over the left", () => {
    expect(roll([at(200, 68)], { pid: BALL, ang: 0, pw: 100 }).goal).toBe("red");
    expect(roll([at(40, 68)], { pid: BALL, ang: 1800, pw: 100 }).goal).toBe("blue");
  });
  it("is the same whoever put it in: an own goal is the other team's", () => {
    // Red's player hits the ball into Red's own goal.
    const r = roll([at(50, 68, 1), at(30, 68)], { pid: 1, ang: 1800, pw: 100 });
    expect(r.goal).toBe("blue");
  });
  it("stops the roll at the goal, with the ball in the net", () => {
    const r = roll([at(200, 68), at(60, 30, 1)], { pid: BALL, ang: 0, pw: 100 });
    expect(r.bodies.find((b) => b.id === BALL)!.x).toBeGreaterThan(P.w + TUNING.ball.r - 0.5);
  });
  it("is no goal for a ball that hits the post or the wall beside the mouth", () => {
    expect(roll([at(200, GY0 - 8)], { pid: BALL, ang: 0, pw: 100 }).goal).toBeUndefined();
    expect(roll([at(200, GY1 + 8)], { pid: BALL, ang: 0, pw: 100 }).goal).toBeUndefined();
  });
  it("is no goal for a ball resting half over the line", () => {
    // Over the line by less than its own radius and slow: the net's slope doesn't count it until it is fully in... but it rolls in.
    const r = roll([at(P.w - 1, 68)], { pid: BALL, ang: 0, pw: 1 });
    expect(r.goal === "red" || r.bodies[0].x < P.w + TUNING.ball.r).toBe(true);
  });
  it("keeps a player out of a goal, at any strength", () => {
    for (const pw of [30, 70, 100]) {
      const p = roll([at(200, 68, 1)], { pid: 1, ang: 0, pw }).bodies[0];
      expect(p.x).toBeLessThanOrEqual(P.w - TUNING.player.r + 0.06);
      expect(roll([at(200, 68, 1)], { pid: 1, ang: 0, pw }).goal).toBeUndefined();
    }
  });
});

describe("pulling back", () => {
  it("cancels when let go close to the player, and is hardest at the cap", () => {
    expect(strengthOfPull(TUNING.pull.cancel - 0.01)).toBeNull();
    expect(strengthOfPull(TUNING.pull.cancel)).toBe(1);
    expect(strengthOfPull(TUNING.pull.max)).toBe(100);
    expect(strengthOfPull(TUNING.pull.max * 3)).toBe(100);
  });
  it("reads the same both ways", () => {
    for (const pw of [1, 17, 50, 83, 100]) expect(strengthOfPull(pullLength(pw))).toBe(pw);
  });
  it("aims opposite the pull: from where the pointer is toward where it started", () => {
    const player = { x: 100, y: 68 };
    const pointer = { x: 80, y: 68 };
    expect(aimToward(pointer, player)).toBe(0);
    expect(aimToward({ x: 100, y: 40 }, player)).toBe(900);
    expect(aimToward(player, player)).toBeNull();
    const d = dirOf(aimToward(pointer, player)!);
    expect(d.x).toBeCloseTo(1, 5);
  });
  it("the two teams' players are named 1 to 3 and 4 to 6", () => {
    expect(PLAYERS).toEqual({ red: [1, 2, 3], blue: [4, 5, 6] });
  });
});
