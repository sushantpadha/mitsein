import { describe, expect, it } from "vitest";
import { art, artSize } from "../src/hop/art";
import { DOWN_S, hopBlocker, newSim, revive, step, tryLeap, tryMove, LEAP_COOLDOWN_S, type Sim } from "../src/hop/sim";
import { liveRun } from "../src/hop/live";
import {
  COLS, chainsOf, runChains, gateIndexOf, gateOpens, gateRowOf, isGateRow, platesOf, ropeLimit, ROPE_MAX, GATE_BONUS, hitAt, isBlocked, itemUnder, kindOf, laneAt, makeLane, objectsAt, pickupAt, planeWarn, roombaFront, scoreOf, SAFE_ROWS, PLANE_WARN_S, type LaneKind,
} from "../src/hop/world";

const SEEDS = [1, 42, 977, 123456789, 4294967295];
const findRow = (seed: number, kind: LaneKind, from = SAFE_ROWS) => {
  for (let r = from; r < 2000; r++) if (kindOf(seed, r) === kind) return r;
  throw new Error(`no ${kind} row`);
};
const dims = (svg: string) => [Number(/viewBox="0 0 (\d+) (\d+)"/.exec(svg)![1]), Number(/viewBox="0 0 (\d+) (\d+)"/.exec(svg)![2])];

describe("the world is a function of the seed", () => {
  it("gives every client the same lanes and the same things at the same time", () => {
    for (const seed of SEEDS)
      for (let row = 0; row < 120; row++) {
        const a = laneAt(seed, row);
        expect(a).toEqual(makeLane(seed, row));
        expect(objectsAt(a, 12.34)).toEqual(objectsAt(makeLane(seed, row), 12.34));
      }
  });
  it("differs between seeds", () => {
    const sig = (seed: number) => Array.from({ length: 60 }, (_, r) => kindOf(seed, r)).join();
    expect(new Set(SEEDS.map(sig)).size).toBe(SEEDS.length);
  });
  it("starts with three safe carpet rows, with nothing that can knock you", () => {
    for (const seed of SEEDS)
      for (let row = -2; row < SAFE_ROWS; row++) {
        const lane = laneAt(seed, row);
        expect(lane.kind).toBe("carpet");
        for (let t = 0; t < 20; t += 0.7) expect(hitAt(lane, t, 5.5)).toBeNull();
      }
    for (const seed of SEEDS) expect(laneAt(seed, 0).blocked).toEqual([]);
  });
  it("is easy at first: no planes or spills before their rows, and never a long run of hazards", () => {
    for (const seed of SEEDS) {
      for (let r = 0; r < 10; r++) expect(["carpet", "chairs"]).toContain(kindOf(seed, r));
      for (let r = 0; r < 14; r++) expect(kindOf(seed, r)).not.toBe("planes");
      let run = 0;
      for (let r = 0; r < 500; r++) {
        run = kindOf(seed, r) === "carpet" ? 0 : run + 1;
        expect(run).toBeLessThanOrEqual(3);
      }
    }
  });
  it("leaves a way round every plant: 3 columns apart, never on an edge, none after a spill", () => {
    for (const seed of SEEDS)
      for (let r = 0; r < 400; r++) {
        const lane = laneAt(seed, r);
        const cols = lane.blocked.map((b) => b.col).sort((a, b) => a - b);
        for (const c of cols) expect(c >= 1 && c <= COLS - 2).toBe(true);
        cols.slice(1).forEach((c, i) => expect(c - cols[i]).toBeGreaterThanOrEqual(3));
        if (r > 0 && kindOf(seed, r - 1) === "spill") expect(cols).toEqual([]);
        for (const p of lane.pickups) expect(isBlocked(seed, r, p.col)).toBe(false);
      }
  });
});

describe("hazards", () => {
  it("a chair knocks you where it is and not where it isn't", () => {
    const seed = 7;
    const lane = laneAt(seed, findRow(seed, "chairs"));
    const c = objectsAt(lane, 3)[0];
    expect(hitAt(lane, 3, c.x + 0.5)).toBe("chair");
    // A column with no chair anywhere near it is safe.
    const free = Array.from({ length: COLS }, (_, i) => i + 0.5).find((cx) => objectsAt(lane, 3).every((o) => Math.abs(o.x + 0.5 - cx) > 1.2));
    expect(free).toBeDefined();
    expect(hitAt(lane, 3, free!)).toBeNull();
    // Hitboxes are forgiving: a chair a little over half a tile away misses.
    expect(hitAt(lane, 3, c.x + 0.5 + 0.7)).toBeNull();
  });
  it("chairs move at the lane's speed, in its direction", () => {
    const lane = laneAt(7, findRow(7, "chairs"));
    const a = objectsAt(lane, 5)[0].x;
    const b = objectsAt(lane, 5.5)[0].x;
    expect(b - a).toBeCloseTo(lane.dir * lane.speed * 0.5, 5);
  });
  it("a paper plane blinks its lane for 0.8 s before it passes", () => {
    const seed = 11;
    const lane = laneAt(seed, findRow(seed, "planes", 14));
    const enter = lane.phase + 4 * lane.period;
    expect(planeWarn(lane, enter - PLANE_WARN_S - 0.1)).toBe(false);
    expect(planeWarn(lane, enter - 0.5)).toBe(true);
    expect(objectsAt(lane, enter - 0.5)).toEqual([]);
    const plane = objectsAt(lane, enter + 0.3)[0];
    expect(plane).toBeDefined();
    expect(planeWarn(lane, enter + 0.3)).toBe(false);
    expect(hitAt(lane, enter + 0.3, plane.x + 0.8)).toBe("plane");
    expect(hitAt(lane, enter + 0.3, plane.x + 0.8 + 3)).toBeNull();
    expect(objectsAt(lane, enter + lane.period - 0.9)).toEqual([]);
  });
  it("only a float under you holds you up on a spill", () => {
    const seed = 5;
    const lane = laneAt(seed, findRow(seed, "spill", 10));
    const item = objectsAt(lane, 2)[0];
    expect(itemUnder(lane, 2, item.x + item.w / 2)?.id).toBe(item.id);
    const gap = Array.from({ length: 220 }, (_, i) => i / 20).find((cx) => !itemUnder(lane, 2, cx));
    expect(gap).toBeDefined();
    // There is always something to land on within a few tiles.
    for (let t = 0; t < 30; t += 0.5) expect(objectsAt(lane, t).filter((o) => o.x > -1 && o.x < COLS).length).toBeGreaterThan(0);
  });
});

describe("pickups, score and the Roomba", () => {
  it("pickups are the same for everyone and sit on free carpet", () => {
    let found = 0;
    for (let r = 1; r < 200; r++)
      for (let c = 0; c < COLS; c++) {
        const p = pickupAt(3, r, c);
        if (p) {
          found++;
          expect(laneAt(3, r).kind).toBe("carpet");
        }
      }
    expect(found).toBeGreaterThan(10);
    expect([...Array(200).keys()].some((r) => laneAt(3, r).pickups.some((p) => p.kind === "bubble"))).toBe(true);
  });
  it("scores the furthest row plus 3 a Marshmallow", () => {
    expect(scoreOf(12, 0)).toBe(12);
    expect(scoreOf(12, 4)).toBe(24);
  });
  it("the Roomba starts below the first row, speeds up, and tops out", () => {
    expect(roombaFront(0)).toBeLessThan(0);
    const speed = (t: number) => roombaFront(t + 1) - roombaFront(t);
    expect(speed(60)).toBeGreaterThan(speed(0));
    expect(speed(400)).toBeCloseTo(speed(500), 5);
    expect(speed(400)).toBeLessThanOrEqual(1.1 + 1e-9);
  });
});

/** A fresh Sim at row 0 on the first seed where the tiles it needs are free. */
const calm = (): { seed: number; s: Sim } => {
  for (let seed = 1; seed < 500; seed++) if (!isBlocked(seed, 1, 5) && !isBlocked(seed, 2, 5) && !isBlocked(seed, 1, 4) && !isBlocked(seed, 1, 6)) return { seed, s: newSim(seed, 0, 5) };
  throw new Error("no calm seed");
};
/** Puts `s` on `row` as if it hopped there. */
const standOn = (s: Sim, row: number, cx: number) => ((s.row = s.furthest = row), (s.cx = cx), s);

describe("playing", () => {
  it("a hop takes 120 ms, one tile at a time; Leap goes two rows and needs 4 s to recharge", () => {
    const { s } = calm();
    expect(tryMove(s, 1, "up")).toBeTruthy();
    step(s, 1.05, false);
    expect(s.row).toBe(0);
    step(s, 1.13, false);
    expect([s.row, s.furthest]).toEqual([1, 1]);
    const { s: s2 } = calm();
    expect(tryLeap(s2, 1)).toBeTruthy();
    step(s2, 1.3, false);
    expect(s2.row).toBe(2);
    expect(tryLeap(s2, 2)).toBe(false);
    expect(tryLeap(s2, 1 + LEAP_COOLDOWN_S + 0.01)).toBeTruthy();
  });
  it("buffers one input during a hop", () => {
    const { s } = calm();
    tryMove(s, 1, "up");
    tryMove(s, 1.05, "up");
    step(s, 1.13, false);
    step(s, 1.3, false);
    expect(s.row).toBe(2);
  });
  it("can't hop into a plant or back past the camera", () => {
    const seed = [...Array(500).keys()].find((sd) => sd > 0 && laneAt(sd, 4).blocked.length > 0 && kindOf(sd, 4) === "carpet")!;
    const col = laneAt(seed, 4).blocked[0].col;
    const s = standOn(newSim(seed, 0), 3, col + 0.5);
    expect(tryMove(s, 1, "up")).toBe(false);
    const flat = [...Array(2000).keys()].find((sd) => sd > 0 && [3, 4, 5, 6].every((r) => kindOf(sd, r) === "carpet" && !isBlocked(sd, r, 5)))!;
    const t = standOn(newSim(flat, 0), 6, 5.5);
    expect(tryMove(t, 1, "down")).toBeTruthy();
    step(t, 1.2, false);
    expect(t.row).toBe(5);
    step(t, 1.3, false);
    tryMove(t, 1.3, "down");
    step(t, 1.5, false);
    tryMove(t, 1.5, "down");
    step(t, 1.7, false);
    expect(t.row).toBe(4); // two rows behind the furthest is as far back as you can go
  });
  it("a chair knocks a lone player straight out", () => {
    const seed = 7;
    const row = findRow(seed, "chairs");
    const t = 2;
    const s = standOn(newSim(seed, 0), row, objectsAt(laneAt(seed, row), t)[0].x + 0.5);
    const ev = step(s, t, false);
    expect(ev.map((e) => e.type)).toContain("out");
    expect(s.state).toBe("out");
    expect(s.cause).toBe("chair");
  });
  it("with a teammate still playing, a knock puts you down; a teammate on your tile revives you; time runs out", () => {
    const seed = 7;
    const row = findRow(seed, "chairs");
    const t = 2;
    const s = standOn(newSim(seed, 0), row, objectsAt(laneAt(seed, row), t)[0].x + 0.5);
    step(s, t, true);
    expect(s.state).toBe("down");
    step(s, t + 1, true);
    expect(s.state).toBe("down");
    expect(revive(s, t + 1).map((e) => e.type)).toEqual(["revive"]);
    expect(s.state).toBe("play");
    expect(s.invulnUntil).toBeGreaterThan(t + 1);
    // Knocked again once the invulnerable second is over, and left alone for DOWN_S seconds.
    const u = standOn(newSim(seed, 0), row, objectsAt(laneAt(seed, row), t)[0].x + 0.5);
    step(u, t, true);
    step(u, t + DOWN_S + 0.1, true);
    expect(u.state).toBe("out");
    // A teammate who is gone ends the wait at once.
    const v = standOn(newSim(seed, 0), row, objectsAt(laneAt(seed, row), t)[0].x + 0.5);
    step(v, t, true);
    step(v, t + 0.5, false);
    expect(v.state).toBe("out");
  });
  it("revived on a spill with no float under you, you stay up while invulnerable", () => {
    const seed = 7;
    const row = findRow(seed, "spill");
    const s = standOn(newSim(seed, 0), row, 5.5);
    s.state = "down";
    s.ride = null;
    revive(s, 2);
    step(s, 2.5, true);
    expect(s.state).toBe("play");
  });
  it("a Bubble absorbs one hit", () => {
    const seed = 7;
    const row = findRow(seed, "chairs");
    const s = standOn(newSim(seed, 0), row, objectsAt(laneAt(seed, row), 2)[0].x + 0.5);
    s.bubble = true;
    const ev = step(s, 2, false);
    expect(ev.map((e) => e.type)).toEqual(["bubble"]);
    expect([s.state, s.bubble]).toEqual(["play", false]);
    expect(step(s, 2.5, false)).toEqual([]); // and a second of safety
  });
  it("Easy mode shrinks my hitbox: a near miss that knocks others passes me by", () => {
    const seed = 7;
    const row = findRow(seed, "chairs");
    // Just clipping the chair's left side.
    const cx = objectsAt(laneAt(seed, row), 2)[0].x + 0.15 - 0.25;
    expect(step(standOn(newSim(seed, 0), row, cx), 2, false).map((e) => e.type)).toContain("knock");
    expect(step(standOn(newSim(seed, 0, 5, true), row, cx), 2, false)).toEqual([]);
  });
  it("the water takes anyone with no float under them, and a float carries you until the edge", () => {
    const seed = 5;
    const row = findRow(seed, "spill", 10);
    const lane = laneAt(seed, row);
    const s = standOn(newSim(seed, 0), row, 5.5);
    expect(step(s, 3, false).map((e) => e.type)).toContain("knock");
    // On a float: carried along, then off the edge.
    const r = standOn(newSim(seed, 0), row, 0);
    const it = objectsAt(lane, 3).find((o) => o.x >= 1 && o.x + o.w <= COLS - 1)!;
    r.cx = it.x + 0.5;
    r.ride = { id: it.id, off: 0.5 };
    expect(step(r, 3, false)).toEqual([]);
    expect(r.state).toBe("play");
    let t = 3;
    while (r.state === "play" && t < 200) step(r, (t += 0.25), false);
    expect(r.state).toBe("out");
    expect(r.cause).toBe("edge");
  });
  it("the Roomba catches whoever stands still", () => {
    const { s } = calm();
    expect(step(s, 5, true)).toEqual([]);
    const ev = step(s, 40, true);
    expect(ev.map((e) => e.type)).toContain("out");
    expect(s.cause).toBe("roomba");
  });
  it("a late joiner's Roomba starts from when they joined", () => {
    const { s } = calm();
    s.t0 = 100;
    expect(step(s, 105, false)).toEqual([]);
    expect(s.state).toBe("play");
  });
});

describe("live runs", () => {
  const run = { seed: 9, startsAt: 100_000, by: "a" };
  const player = (state: "play" | "down" | "out", at: number, seed = 9) => ({ seed, row: 0, col: 5, state, score: 0, at });
  it("is live while a player in it wrote in the last 20 s, or right after it was made", () => {
    expect(liveRun({ run, players: { a: player("play", 110_000) } }, 120_000)?.by).toBe("a");
    expect(liveRun({ run, players: { a: player("play", 110_000) } }, 131_000)).toBeNull();
    expect(liveRun({ run, players: { a: player("out", 110_000) } }, 112_000)).toBeNull();
    expect(liveRun({ run, players: { a: player("play", 110_000, 8) } }, 112_000)).toBeNull();
    expect(liveRun({ run }, 99_000)).not.toBeNull();
    expect(liveRun({ run }, 110_000)).toBeNull();
    expect(liveRun({}, 1)).toBeNull();
  });
});

describe("art", () => {
  it("every sprite has the size it should", () => {
    for (const [name, size] of Object.entries(artSize)) expect(dims((art as Record<string, string>)[name]), name).toEqual(size);
  });
});

describe("Chains", () => {
  it("group the run's players sorted by uid", () => {
    expect(chainsOf([])).toEqual([]);
    expect(chainsOf(["a"])).toEqual([["a"]]);
    expect(chainsOf(["b", "a"])).toEqual([["a", "b"]]);
    expect(chainsOf(["c", "a", "b"])).toEqual([["a", "b", "c"]]);
    expect(chainsOf(["d", "b", "c", "a"])).toEqual([["a", "b"], ["c", "d"]]);
    expect(chainsOf(["a", "b", "c", "d", "e"])).toEqual([["a", "b", "c"], ["d", "e"]]);
    expect(chainsOf(["a", "a", "b"])).toEqual([["a", "b"]]);
  });
  it("put plates in Chain order, one per member, on distinct columns", () => {
    expect(platesOf([1])).toEqual([[5]]);
    const p = platesOf([2, 2]);
    expect(p.map((c) => c.length)).toEqual([2, 2]);
    const all = p.flat();
    expect(new Set(all).size).toBe(4);
    expect(Math.max(...p[0])).toBeLessThan(Math.min(...p[1]));
    for (const c of all) expect(c).toBeGreaterThanOrEqual(0), expect(c).toBeLessThan(COLS);
  });
  it("limit the rope to 4 rows past the rearmost standing mate", () => {
    expect(ropeLimit([])).toBe(Infinity);
    expect(ropeLimit([7, 3, 9])).toBe(3 + ROPE_MAX);
  });
});

describe("Gates", () => {
  it("are every 12 rows from row 10, on carpet, with a bare plate row before", () => {
    expect([10, 22, 34].map(isGateRow)).toEqual([true, true, true]);
    expect([0, 9, 11, 21, 23].some(isGateRow)).toBe(false);
    expect(gateIndexOf(34)).toBe(2);
    expect(gateRowOf(2)).toBe(34);
    for (const seed of SEEDS)
      for (let i = 0; i < 12; i++) {
        const g = gateRowOf(i);
        for (const r of [g - 1, g]) {
          const lane = laneAt(seed, r);
          expect(lane.kind).toBe("carpet");
          expect(lane.blocked).toEqual([]);
          expect(lane.pickups).toEqual([]);
        }
      }
  });
  it("open only when every standing member is on its own plate on the plate row", () => {
    const plates = [1, 4, 9];
    const at = (row: number, col: number) => ({ row, col });
    expect(gateOpens(plates, 9, [])).toBe(false);
    expect(gateOpens(plates, 9, [at(9, 1), at(9, 4), at(9, 9)])).toBe(true);
    expect(gateOpens(plates, 9, [at(9, 1), at(9, 4)])).toBe(true); // the third is out
    expect(gateOpens(plates, 9, [at(9, 1), at(9, 4), at(8, 9)])).toBe(false);
    expect(gateOpens(plates, 9, [at(9, 1), at(9, 4), at(9, 5)])).toBe(false);
    expect(gateOpens(plates, 9, [at(9, 4), at(9, 4)])).toBe(false);
    expect(gateOpens([5], 9, [at(9, 5)])).toBe(true);
  });
  it("shut the way for a hop onto or over them until opened, and the bonus counts", () => {
    const s = newSim(1, 0);
    s.row = 9;
    s.furthest = 9;
    expect(hopBlocker(s, "up", false)).toBe("gate");
    expect(tryMove(s, 0, "up")).toBe(false);
    s.row = 8;
    expect(hopBlocker(s, "up", true)).toBe("gate");
    expect(hopBlocker(s, "up", false)).toBeNull();
    s.row = 9;
    s.gates = 1;
    expect(hopBlocker(s, "up", false)).toBeNull();
    expect(scoreOf(10, 0, 1)).toBe(10 + GATE_BONUS);
  });
  it("hold a hop back at the rope's limit", () => {
    const s = newSim(1, 0);
    s.ropeMax = 4;
    s.row = 4;
    expect(hopBlocker(s, "up", false)).toBe("rope");
    expect(hopBlocker(s, "left", false)).toBeNull();
    expect(tryMove(s, 0, "up")).toBe(false);
    s.row = 3;
    expect(hopBlocker(s, "up", false)).toBeNull();
    expect(hopBlocker(s, "up", true)).toBe("rope");
  });
});

describe("runChains", () => {
  it("keeps the Chains and plates when someone joins late", () => {
    const before = runChains([{ uid: "a" }, { uid: "b" }, { uid: "c" }]);
    const after = runChains([{ uid: "a" }, { uid: "b" }, { uid: "c" }, { uid: "d", late: true }]);
    expect(after.chains.slice(0, 1)).toEqual(before.chains);
    expect(after.plates.slice(0, 1)).toEqual(before.plates);
    expect(after.chains[1]).toEqual(["d"]);
    expect(after.plates[1]).toEqual(platesOf([1])[0]);
  });
});
