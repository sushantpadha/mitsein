import { describe, expect, it } from "vitest";
import { addDays, dayOf, seasonOf, weekday, weekKey } from "../src/calendar";
import { cropOf, crops, seedsIn } from "../src/content/crops";
import { decorations, merchantKinds, woolKinds } from "../src/content/decorations";
import { goods } from "../src/content/goods";
import { asks } from "../src/content/offers";
import { fits, gives, merchantOn, picks, visitDay, yearRound } from "../src/merchant";

const tz = "Europe/London";
/** A Wednesday. */
const wed = "2026-03-04";
const kinds: { kind: string; size?: number }[] = [...Object.keys(crops).map((kind) => ({ kind })), { kind: "pike", size: 80 }, { kind: "dish-garden-soup" }, ...Object.keys(goods).map((kind) => ({ kind }))];
/** Noon on `day`, when something was got. */
const got = (day: string) => ({ at: Date.parse(`${day}T12:00:00Z`), by: "alice" });

describe("the Merchant's table", () => {
  it("asks for one to three things, none of which two different wants would both take", () => {
    for (const wants of asks) {
      expect(wants.length).toBeGreaterThanOrEqual(1);
      expect(wants.length).toBeLessThanOrEqual(3);
      const different = [...new Set(wants)];
      for (const item of kinds) expect(different.filter((w) => gives(w, item)).length, `${wants} ${item.kind}`).toBeLessThanOrEqual(1);
      for (const w of different) expect(kinds.some((item) => gives(w, item)), w).toBe(true);
    }
  });

  it("takes only what is asked: a fish is not a crop, nor is a cooked Dish", () => {
    expect(fits(["carrot", "fish"], [{ kind: "pike", size: 3 }, { kind: "carrot" }])).toBe(true);
    for (const items of [[{ kind: "carrot" }], [{ kind: "carrot" }, { kind: "tomato" }], [{ kind: "carrot" }, { kind: "pike", size: 3 }, { kind: "leek" }]])
      expect(fits(["carrot", "fish"], items)).toBe(false);
    expect(fits(["crop"], [{ kind: "dish-garden-soup" }])).toBe(false);
    expect(fits(["dish"], [{ kind: "dish-garden-soup" }])).toBe(true);
    expect(fits(["dish"], [{ kind: "carrot" }])).toBe(false);
    expect(fits(["flower"], [{ kind: "carrot" }])).toBe(false);
    expect(fits(["flower"], [{ kind: "tulip" }])).toBe(true);
    // As in the pot, the old boot is no fish.
    expect(fits(["fish"], [{ kind: "old-boot", size: 30 }])).toBe(false);
  });
});

describe("a year of visits", () => {
  const weeks = Array.from({ length: 53 }, (_, i) => addDays(wed, i * 7));

  it("has three different pieces each week, the same both days, one for year-round crops and all askable then", () => {
    const seen = new Set<string>();
    for (const room of ["room-a", "room-b"])
      for (const day of weeks) {
        const { offers, here } = merchantOn(room, day, tz);
        expect(here).toBe(true);
        expect(offers).toHaveLength(3);
        expect(new Set(offers.map((o) => o.kind)).size).toBe(3);
        expect(merchantOn(room, addDays(day, 1), tz).offers).toEqual(offers);
        expect(offers.some((o) => yearRound(o.wants)), day).toBe(true);
        for (const o of offers) {
          expect(merchantKinds()).toContain(o.kind);
          expect(decorations[o.kind].from).toBeUndefined();
          for (const w of o.wants) if (cropOf(w)) expect(seedsIn(seasonOf(day)), `${w} on ${day}`).toContain(w);
          seen.add(o.kind);
        }
      }
    // Over a year every piece it carries turns up.
    expect([...seen].sort()).toEqual(merchantKinds().sort());
  });

  it("differs between weeks and between Rooms", () => {
    const of = (room: string, day: string) => JSON.stringify(merchantOn(room, day, tz).offers);
    expect(new Set(weeks.map((d) => of("room-a", d))).size).toBeGreaterThan(40);
    expect(weeks.filter((d) => of("room-a", d) === of("room-b", d)).length).toBeLessThan(5);
  });

  it("is here on Wednesday and Thursday only, and says when it next comes", () => {
    for (let i = 0; i < 7; i++) {
      const day = addDays("2026-03-02", i);
      const m = merchantOn("r", day, tz);
      expect(m.here, weekday(day)).toBe(i === 2 || i === 3);
      expect(m.offers.length).toBe(m.here ? 3 : 0);
      expect(m.next).toBe(i < 2 ? wed : "2026-03-11");
    }
  });

  it("goes by the Room's zone", () => {
    const at = Date.parse("2026-03-03T23:30:00Z");
    expect(merchantOn("r", dayOf(at, "Europe/London"), "Europe/London").here).toBe(false);
    expect(merchantOn("r", dayOf(at, "Asia/Kolkata"), "Asia/Kolkata").here).toBe(true);
  });
});

describe("what the Room owns", () => {
  const offers = merchantOn("r", wed, tz).offers;

  it("isn't offered, if it had it before the visit", () => {
    const owned = { [offers[0].kind]: got(addDays(wed, -1)) };
    const now = merchantOn("r", wed, tz, owned).offers;
    expect(now).toHaveLength(3);
    expect(now.map((o) => o.kind)).not.toContain(offers[0].kind);
    expect(now.every((o) => !o.owner)).toBe(true);
  });

  it("keeps its offer if traded for during the visit, and the others stay", () => {
    for (const bought of [wed, addDays(wed, 1)]) {
      const now = merchantOn("r", addDays(wed, 1), tz, { [offers[1].kind]: got(bought) }).offers;
      expect(now).toEqual([offers[0], { ...offers[1], owner: "alice" }, offers[2]]);
    }
    // The week after, it is gone from the list.
    expect(merchantOn("r", addDays(wed, 7), tz, { [offers[1].kind]: got(wed) }).offers.map((o) => o.kind)).not.toContain(offers[1].kind);
  });

  it("leaves fewer offers once fewer than three pieces are left, and none at the end", () => {
    const all = merchantKinds();
    const owning = (left: number) => Object.fromEntries(all.slice(left).map((k) => [k, got("2026-01-01")]));
    for (const left of [2, 1, 0]) {
      const m = merchantOn("r", wed, tz, owning(left));
      expect(m.here).toBe(true);
      expect(m.offers.map((o) => o.kind).sort()).toEqual(all.slice(0, left).sort());
      if (left) expect(yearRound(m.offers[0].wants)).toBe(true);
    }
  });

  it("a forced visit on another day keeps what is traded for then", () => {
    const monday = addDays(wed, -2);
    const before = merchantOn("r", monday, tz, {}, true).offers;
    expect(before).toEqual(offers);
    expect(merchantOn("r", monday, tz, { [before[0].kind]: got(monday) }, true).offers[0]).toMatchObject({ kind: before[0].kind, owner: "alice" });
    expect(weekKey(monday)).toBe(weekKey(wed));
  });
});

describe("what it makes of wool", () => {
  it("is one piece a visit beside the three offers, for wool only, until the Room has them all", () => {
    const owned: Record<string, { at: number; by: string }> = {};
    const seen: string[] = [];
    let day = wed;
    for (; seen.length < woolKinds().length; day = addDays(day, 7)) {
      const m = merchantOn("r", day, tz, owned);
      expect(m.offers).toEqual(merchantOn("r", day, tz).offers);
      const { kind, wants } = m.wool!;
      expect(seen).not.toContain(kind);
      expect(new Set(wants)).toEqual(new Set(["wool"]));
      expect(fits(wants, wants.map(() => ({ kind: "wool" })))).toBe(true);
      expect(fits(wants, wants.map(() => ({ kind: "egg" })))).toBe(false);
      seen.push(kind);
      // Traded for, it stays the visit's piece.
      owned[kind] = got(day);
      expect(merchantOn("r", addDays(day, 1), tz, owned).wool).toEqual({ kind, wants, owner: "alice" });
    }
    expect(seen.sort()).toEqual(woolKinds().sort());
    expect(merchantOn("r", day, tz, owned).wool).toBeUndefined();
    expect(merchantOn("r", addDays(wed, 2), tz).wool).toBeUndefined();
  });

  it("no other want takes an egg, milk or wool", () => {
    for (const want of ["crop", "flower", "fish", "dish"] as const) for (const kind of Object.keys(goods)) expect(gives(want, { kind }), `${want} ${kind}`).toBe(false);
  });
});

describe("what would be given", () => {
  const three = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const given = (fitting: { id: string }[], picked: string[] | undefined, n = 2) => [...picks(fitting, picked && new Set(picked), n)].sort();

  it("is the default until something is picked, and then what was picked", () => {
    expect(given(three, undefined)).toEqual(["a", "b"]);
    expect(given(three, ["b", "c"])).toEqual(["b", "c"]);
    // Let go of on purpose, it stays let go of while there is a choice.
    expect(given(three, ["c"])).toEqual(["c"]);
  });

  it("fills up again once a pick is used by someone, so the trade can't dead-end", () => {
    expect(given(three.filter((x) => x.id !== "b"), ["a", "b"])).toEqual(["a", "c"]);
    expect(given(three.slice(0, 2), ["c", "b"])).toEqual(["a", "b"]);
    expect(given(three.slice(0, 2), ["a"])).toEqual(["a", "b"]);
    expect(given([{ id: "a" }], ["b", "c"])).toEqual(["a"]);
  });
});

it("says the day is the Room's only to a reader whose clock differs", () => {
  const now = Date.parse("2026-03-04T12:00:00Z");
  const mine = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  expect(visitDay("2026-03-11", mine, now)).toBe("Wednesday 11 March");
  const other = ["Pacific/Kiritimati", "Pacific/Niue"].find((z) => z !== mine)!;
  expect(visitDay("2026-03-11", other, now)).toBe("Wednesday 11 March (Room time)");
});
