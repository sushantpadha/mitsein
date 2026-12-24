import { describe, expect, it } from "vitest";
import { animals, species } from "../src/content/animals";
import { at, counting, course, during, fetching, phaseAt, remember, spotFor, tripOf, TRIP, type Throw } from "../src/farm/fetch";
import { farmFloor, STANDS } from "../src/farm/layout";
import { standable } from "../src/paths";

const floor = farmFloor();
const throwAt = (uid: string, animal: Throw["animal"], when: number): Throw => ({ uid, animal, at: when });
const play = (animal: Throw["animal"], when: number) => ({ animal, kind: "play" as const, at: when });

describe("A fetch's timing", () => {
  it("is 2 s for a hen or chick, 3.5 s for a sheep or lamb and 6 s for a cow or calf", () => {
    expect(TRIP).toEqual({ hen: 2000, sheep: 3500, cow: 6000 });
    for (const a of animals) expect(tripOf(a.id), a.name).toBe(TRIP[a.species]);
    expect(Object.keys(TRIP).sort()).toEqual(Object.keys(species).sort());
  });

  it("is under way from the throw to the trip's end, and no longer", () => {
    for (const id of ["hen-1", "sheep-1", "cow-1"] as const) {
      const t = [throwAt("a", id, 10_000)], trip = tripOf(id);
      expect(fetching(t, "r", id, 10_000)).toMatchObject({ uid: "a", elapsed: 0, trip });
      expect(fetching(t, "r", id, 10_000 + trip - 1)?.elapsed).toBe(trip - 1);
      expect(fetching(t, "r", id, 10_000 + trip)).toBeUndefined();
      expect(fetching(t, "r", id, 5_000)).toBeUndefined();
      // Another animal is unaffected.
      expect(fetching(t, "r", id === "hen-1" ? "hen-2" : "hen-1", 10_500)).toBeUndefined();
    }
  });
});

describe("Where the ball lands", () => {
  it("is the same on every screen, and moves with the throw", () => {
    expect(spotFor("room", "cow-1", "a", 1000)).toEqual(spotFor("room", "cow-1", "a", 1000, farmFloor()));
    const spots = new Set(Array.from({ length: 30 }, (_, i) => JSON.stringify(spotFor("room", "cow-1", "a", 1000 + i))));
    expect(spots.size).toBeGreaterThan(10);
  });

  it("is on the open floor, 28 to 50 px from home, with nothing solid on the way, for every animal and many throws", () => {
    for (const a of animals) {
      const { home } = STANDS[a.id];
      for (let i = 0; i < 300; i++) {
        const p = spotFor(`room${i % 7}`, a.id, `uid${i % 3}`, 1_700_000_000_000 + i * 977, floor);
        const label = `${a.name} ${i}`;
        expect(standable(floor, { x: p.x - 8, y: p.y - 15 }), label).toBe(true);
        const far = Math.hypot(p.x - home.x, p.y - home.y);
        expect(far, label).toBeGreaterThanOrEqual(28);
        expect(far, label).toBeLessThanOrEqual(51);
        const n = Math.ceil(far / 2);
        for (let k = 0; k <= n; k++) expect(standable(floor, { x: Math.round(home.x + ((p.x - home.x) * k) / n) - 8, y: Math.round(home.y + ((p.y - home.y) * k) / n) - 15 }), label).toBe(true);
      }
    }
  });
});

describe("The run", () => {
  const spot = { x: 100, y: 90 }, from = { x: 70, y: 80 }, thrower = { x: 60, y: 80 };
  const c = course({ trip: 6000, spot, from, to: from, thrower, face: "right", size: 23 });

  it("sends the ball first, then the animal after it, and brings both back to the thrower", () => {
    expect([0, 100, 400, 2000, 3000, 5999, 6000].map((t) => phaseAt(6000, t))).toEqual(["ready", "ready", "out", "out", "back", "back", "done"]);
    expect(at(c.animal, 0)).toMatchObject(from);
    // The animal is still at the start as the ball has already gone far.
    expect(at(c.animal, 300)).toMatchObject(from);
    expect(at(c.ball, 300).x).toBeGreaterThan(thrower.x + 3);
    // The ball lands, and lies there till it is caught.
    expect(at(c.ball, 2500)).toMatchObject({ ...spot, lift: 0 });
    expect(at(c.animal, 3000)).toMatchObject(spot);
    expect(at(c.animal, 6000)).toMatchObject(from);
    expect(at(c.ball, 6000)).toMatchObject({ ...thrower, lift: 9 });
    // It carries it at its mouth on the way back: close to the animal, off the ground.
    const mid = at(c.animal, 4500), ball = at(c.ball, 4500);
    expect(Math.hypot(ball.x - mid.x, ball.y - mid.y)).toBeLessThan(13);
    expect(ball.lift).toBeGreaterThan(0);
  });

  it("is a moment of the trip: joining midway draws that moment, the same wherever it is asked", () => {
    const again = course({ trip: 6000, spot, from, to: from, thrower, face: "right", size: 23 });
    for (const t of [0, 1234, 3000, 4800]) expect([at(again.animal, t), at(again.ball, t)]).toEqual([at(c.animal, t), at(c.ball, t)]);
  });

  it("faces the way it runs: out to the right, back to the left", () => {
    expect([at(c.animal, 1000).face, at(c.animal, 5000).face]).toEqual(["right", "left"]);
  });
});

describe("The first throw", () => {
  const hen = tripOf("hen-1");
  const a = throwAt("a", "hen-1", 1000), b = throwAt("b", "hen-1", 1000 + hen - 1), c = throwAt("c", "hen-1", 1000 + hen);

  it("counts, of two on one animal whose trips overlap, whichever arrived first", () => {
    for (const order of [[a, b], [b, a]]) expect(counting(order)).toEqual([a]);
    // The tie goes to the smaller uid.
    const x = throwAt("x", "hen-1", 500), y = throwAt("y", "hen-1", 500);
    for (const order of [[x, y], [y, x]]) expect(counting(order)).toEqual([x]);
  });

  it("drops the other whole: it doesn't extend the first, so a third after the first's end counts", () => {
    for (const order of [[a, b, c], [c, b, a], [b, c, a]]) expect(counting(order)).toEqual([a, c]);
  });

  it("leaves other animals, and trips that don't overlap, alone", () => {
    const other = throwAt("b", "hen-2", 1000);
    expect(counting([a, other])).toEqual([a, other]);
    expect(counting([a, c])).toEqual([a, c]);
  });

  it("ignores a pet or play recorded inside the trip that counts", () => {
    expect([999, 1000, 1000 + hen - 1, 1000 + hen].map((t) => during([a, b], "hen-1", t))).toEqual([false, true, true, false]);
    expect(during([a], "hen-2", 1500)).toBe(false);
  });
});

describe("What is remembered of the throws", () => {
  const base = { now: 10_000, me: "me", unsettled: false };

  it("keeps a throw while its trip lasts, though the thrower has since petted something else or gone", () => {
    const first = remember([], { a: play("hen-1", 9_000) }, base);
    expect(first).toEqual([throwAt("a", "hen-1", 9_000)]);
    const overwritten = remember(first, { a: { animal: "cow-1", kind: "pet", at: 9_500 } }, { ...base, now: 10_000 });
    expect(overwritten).toEqual(first);
    expect(remember(overwritten, {}, base)).toEqual(first);
    expect(fetching(remember(overwritten, {}, base), "r", "hen-1", 10_000)?.uid).toBe("a");
    // Then it goes.
    expect(remember(first, {}, { ...base, now: 9_000 + tripOf("hen-1") + 2000 })).toEqual([]);
  });

  it("adds nothing that is over, or a pet", () => {
    expect(remember([], { a: play("hen-1", 1_000) }, base)).toEqual([]);
    expect(remember([], { a: { animal: "hen-1", kind: "pet", at: 9_900 } }, base)).toEqual([]);
  });

  it("doesn't count my own until the server has answered, then does, with its time", () => {
    const guess = remember([], { me: play("cow-1", 9_990), a: play("hen-1", 9_000) }, { ...base, unsettled: true });
    expect(guess).toEqual([throwAt("a", "hen-1", 9_000)]);
    const settled = remember(guess, { me: play("cow-1", 10_003), a: play("hen-1", 9_000) }, base);
    expect(settled).toEqual([throwAt("a", "hen-1", 9_000), throwAt("me", "cow-1", 10_003)]);
  });

  it("keeps the same list when nothing changed, and an unknown animal out", () => {
    const list = remember([], { a: play("hen-1", 9_000) }, base);
    expect(remember(list, { a: play("hen-1", 9_000) }, base)).toBe(list);
    expect(remember([], { a: play("dragon" as never, 9_000) }, base)).toEqual([]);
  });
});
