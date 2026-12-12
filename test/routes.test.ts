import { describe, expect, it } from "vitest";
import { besideSpot, bodyAt, COUCH, deskLayout, LOW_Y, lowRoute, machineSpot, REFILL_SPOT, solidCounter, sweep, WATER_SPOT, type DeskSpot } from "../src/desk-layout";


describe("Low walks", () => {
  it("never touch another Desk or another seated Character, and never go under the Couch; only the step at a Desk crosses that Desk", () => {
    for (const n of [1, 2, 3, 4]) {
      const spots = deskLayout(n);
      spots.forEach((me, i) => {
        const others = spots.filter((_, j) => j !== i);
        const bodies = others.map((o) => bodyAt(o.atDesk));
        const all = solidCounter(spots, bodies);
        const without = (d?: DeskSpot) => solidCounter(spots.filter((s) => s !== d), bodies);
        // The machines (nothing to cross there), and on the wall side of every other Member's chair (a fill's spot, at their Desk).
        const targets = [
          { at: machineSpot(REFILL_SPOT, all), desk: undefined },
          { at: machineSpot(WATER_SPOT, all), desk: undefined },
          ...others.map((o) => ({ at: besideSpot(o.atDesk, without(o)), desk: o })),
        ];
        for (const { at: t, desk } of targets) {
          expect(without(desk)(bodyAt(t)), `${n} desks: standing at ${JSON.stringify(t)}`).toBe(0);
          const out = lowRoute(me.atDesk, t, all, without(me), without(desk));
          const back = lowRoute(t, me.atDesk, all, without(desk), without(me));
          for (const [route, first, last] of [[out, without(me), without(desk)], [back, without(desk), without(me)]] as const) {
            const legs = route.slice(1).map((q, k) => [route[k], q] as const);
            legs.forEach(([a, b], k) => {
              expect(a.x === b.x || a.y === b.y, "straight legs").toBe(true);
              const hits = k === 0 ? first : k === legs.length - 1 ? last : all;
              expect(hits(sweep(a, b)), `${n} desks, seat ${i}, leg ${k} of ${JSON.stringify(route)}`).toBe(0);
            });
            // Crosses on the Couch's top line, never under the Couch; lower only where the Desks reach further down.
            const across = route.find((q, k) => k > 0 && route[k - 1].y === q.y && q.y >= LOW_Y);
            if (route.length > 4) expect(across && (n <= 2 ? across.y === LOW_Y : across.y <= COUCH.feet - 16), `${n} desks crosses at ${across?.y}`).toBe(true);
          }
        }
      });
    }
  });
});
