import { describe, expect, it } from "vitest";
import { animals } from "../src/content/animals";
import { deskLayout } from "../src/desk-layout";
import { nearest } from "../src/paths";
import { roomFloor } from "../src/places";
import { canUse, goTo, pickThing, REACH, roomThings, type When } from "../src/things";
import { FOOTBALL_HOME } from "../src/view-model";

/** A 360px phone draws the 176px Room at about this size. */
const K = 360 / 176;
const centre = (b: { x0: number; y0: number; x1: number; y1: number }) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });
const layouts = [1, 2, 3, 4].flatMap((n) => deskLayout(n).map((desk, i) => ({ n, i, ctx: { desk, ball: FOOTBALL_HOME } })));

describe("Picking a thing", () => {
  it("a tap on the centre of every thing picks it, in every Desk layout", () => {
    for (const { n, i, ctx } of layouts)
      for (const t of roomThings) expect(pickThing(roomThings, ctx, "break", centre(t.box(ctx)), REACH / K)?.id, `${n} desks, desk ${i}`).toBe(t.id);
  });

  it("takes the nearest within 22 CSS px, else the floor", () => {
    const { ctx } = layouts[0], reach = REACH / K;
    const radio = roomThings.find((t) => t.id === "radio")!.box(ctx);
    const at = (dx: number) => pickThing(roomThings, ctx, "break", { x: radio.x1 + dx, y: radio.y1 }, reach)?.id;
    expect(at(reach - 0.5)).toBe("radio");
    expect(at(reach + 0.5)).toBeUndefined();
    expect(pickThing(roomThings, ctx, "none", { x: 60, y: 90 }, reach)).toBeUndefined();
  });

  it("of two it is inside, takes the smaller: the Football on the Couch's drawing", () => {
    const ctx = { desk: deskLayout(1)[0], ball: { x: 60, y: 112 } };
    expect(pickThing(roomThings, ctx, "break", { x: 60, y: 109 }, 11)?.id).toBe("football");
  });

  it("on a Focus only the Refill Machine, Water Station and Radio are there to pick", () => {
    for (const { ctx } of layouts)
      for (const t of roomThings) {
        const got = pickThing(roomThings, ctx, "focus", centre(t.box(ctx)), REACH / K)?.id;
        expect(got === t.id, t.id).toBe(t.id === "refill" || t.id === "water" || t.id === "radio");
      }
  });

  it("every standing spot is on the floor or a step off it", () => {
    for (const theme of ["lofi", "christmas"] as const)
      for (const { n, ctx } of layouts)
        for (const t of roomThings)
          for (const s of t.spots(ctx)) {
            const q = nearest(roomFloor(n, theme), s);
            expect(Math.hypot(q.x - s.x, q.y - s.y), `${theme}, ${n} desks, ${t.id}`).toBeLessThanOrEqual(25);
          }
  });
});

describe("What is allowed when", () => {
  const table: Record<When, [focus: string, none: string, onBreak: string]> = {
    always: ["yes", "yes", "yes"],
    walk: ["no", "yes", "yes"],
    break: ["no", "offer", "yes"],
  };
  it("follows the table for every row", () => {
    for (const [when, want] of Object.entries(table)) expect((["focus", "none", "break"] as const).map((p) => canUse(when as When, p)), when).toEqual(want);
  });

  it("puts each thing in its row", () => {
    expect(Object.fromEntries(goTo.map((g) => [g.id, g.when]))).toEqual({
      couch: "break", football: "break", shootout: "break", radio: "always", arcade: "break", refill: "always", water: "always", desk: "walk", book: "walk", stand: "walk", door: "walk", gate: "walk",
      ...Object.fromEntries(animals.map((a) => [`animal-${a.id}`, "walk"])),
      decorate: "walk",
      // The Garden's: listed only out there, but for the Pond.
      pantry: "walk", mailbox: "walk", merchant: "walk", festival: "walk", pond: "break", campfire: "break", "plot-1": "walk", "plot-2": "walk", "plot-3": "walk", "plot-4": "walk", "plot-5": "walk", "plot-6": "walk",
    });
  });
});
