// Working motions at the Desk: a small random chain. Typing is the default; a
// motion switches only when it ends. From Typing it sometimes leaves for another
// motion; away from Typing, the chance of going back grows with the time away.
// Pure, so a test can run it 100,000 steps and check the long-run split.

/**
 * Each motion's target share of the time, and how long one play lasts. The drinks empty at a pace: a full Mug
 * (8 sips of 3 s) over a 25-min Focus is 1.6%, a full Water Bottle (5 sips) over 15 min is 1.7%. Typing gets the rest.
 */
export const motions = {
  typing: { share: 0.717, ms: 3000 },
  notebook: { share: 0.12, ms: 4000 },
  mug: { share: 0.016, ms: 3000 },
  bottle: { share: 0.017, ms: 3000 },
  plant: { share: 0.05, ms: 6000 },
  /** A bite of a served Dish, as rare as a sip. Only picked with a Dish on the Desk. */
  dish: { share: 0.016, ms: 3000 },
  still: { share: 0.08, ms: 3000 },
} as const;
/** When in a bite the spoon reaches the mouth, ms in. Matches `spoonful` in style.css. */
export const BITE_AT = 780;
export type Motion = keyof typeof motions;

/**
 * Whether a drink I tapped (or that was asked of me) starts now, not when the motion under way ends. Only my own drink with a sip
 * left, and not over another drink or a bite, which play out.
 */
export function startsNow(current: Motion | undefined, wanted: Motion, mine: boolean, sips: number): boolean {
  if (wanted !== "mug" && wanted !== "bottle") return false;
  return mine && sips > 0 && !!current && current !== "mug" && current !== "bottle" && current !== "dish";
}

/** Chance that Typing, when it ends, gives way to another motion. Tuned against the test. */
const LEAVE = 0.16;
/** Away from Typing this long, the next switch is surely back to it. Tuned against the test. */
const RETURN_MS = 12_000;

const others = (Object.keys(motions) as Motion[]).filter((m) => m !== "typing");
// Picked by plays, not time: share over duration.
const weight = (m: Motion) => motions[m].share / motions[m].ms;

/**
 * The motion after `cur`, which has just ended. `awayMs` is the time since Typing last ended.
 * A motion `can` refuses (an empty drink, someone else's drink) plays as Typing instead, so its share goes to Typing.
 */
export function nextMotion(cur: Motion, awayMs: number, can: (m: Motion) => boolean, rand = Math.random): Motion {
  const back = cur === "typing" ? rand() >= LEAVE : rand() < awayMs / RETURN_MS;
  if (back) return "typing";
  // With no Dish the other motions keep their tuned odds, so it isn't in the draw at all.
  const pool = can("dish") ? others : others.filter((m) => m !== "dish");
  let r = rand() * pool.reduce((s, m) => s + weight(m), 0);
  const pick = pool.find((m) => (r -= weight(m)) < 0) ?? pool[pool.length - 1];
  return can(pick) ? pick : "typing";
}

/** How long the drink takes to fill at the machine. Matches .pouring in style.css. */
export const FILL_MS = 2880;
/** How long topping up the gap after a sip takes. Matches .topping in style.css. */
export const TOP_UP_MS = 1000;
/** px per 60 ms walk frame, on every walk. A Kiss or Hug goes faster if it would be late (see pace). */
export const WALK_STEP = 2.4;

/**
 * What happens at the Refill Machine or Water Station, in ms after arriving: put the drink down, `fill` it
 * (maybe `look` out of the window meanwhile and walk back at `lookBack`), `tidy` it (wipe the Mug's rim or cap
 * the Bottle) in hand, maybe `sip` it there and `topUp` the gap, then walk off at `end`.
 */
export interface MachinePlan { fill: number; tidy: number; end: number; look?: number; lookBack?: number; sip?: number; topUp?: number }

/** The plan for a trip started at `seed` (its timestamp), so every screen plays the same one. 20% look, 50% sip. */
export function machinePlan(seed: number): MachinePlan {
  // mulberry32
  let s = seed | 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const look = rand() < 0.2, sip = rand() < 0.5;
  const fill = 400, tidy = fill + FILL_MS + 200;
  const plan: MachinePlan = { fill, tidy, end: tidy + 900 };
  if (look) Object.assign(plan, { look: fill + 200, lookBack: fill + FILL_MS - 700 });
  if (sip) Object.assign(plan, { sip: tidy + 900, topUp: tidy + 2500, end: tidy + 2500 + TOP_UP_MS + 400 });
  return plan;
}
