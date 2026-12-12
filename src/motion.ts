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
  still: { share: 0.08, ms: 3000 },
} as const;
export type Motion = keyof typeof motions;

/** Chance that Typing, when it ends, gives way to another motion. Tuned against the test. */
const LEAVE = 0.16;
/** Away from Typing this long, the next switch is surely back to it. Tuned against the test. */
const RETURN_MS = 12_000;

const others = (Object.keys(motions) as Motion[]).filter((m) => m !== "typing");
// Picked by plays, not time: share over duration.
const weight = (m: Motion) => motions[m].share / motions[m].ms;
const totalWeight = others.reduce((s, m) => s + weight(m), 0);

/**
 * The motion after `cur`, which has just ended. `awayMs` is the time since Typing last ended.
 * A motion `can` refuses (an empty drink, someone else's drink) plays as Typing instead, so its share goes to Typing.
 */
export function nextMotion(cur: Motion, awayMs: number, can: (m: Motion) => boolean, rand = Math.random): Motion {
  const back = cur === "typing" ? rand() >= LEAVE : rand() < awayMs / RETURN_MS;
  if (back) return "typing";
  let r = rand() * totalWeight;
  const pick = others.find((m) => (r -= weight(m)) < 0) ?? others[others.length - 1];
  return can(pick) ? pick : "typing";
}

/** How long the drink takes to fill at the machine: twice v2's 700 ms wait, and a little more. */
export const FILL_MS = 2400;
/** A walk leg of a trip (to the machine, to a Desk): 30% slower than a Kiss or Hug leg. */
export const TRIP_LEG_MS = 2600;
/** px per 60 ms walk frame on a trip: 30% slower than the usual 3. */
export const TRIP_STEP = 3 / 1.3;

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
  if (sip) Object.assign(plan, { sip: tidy + 900, topUp: tidy + 2500, end: tidy + 3400 });
  return plan;
}

/** A Fill Mug or Fill water walk-up, in ms from its event's `at`: pick the drink up, reach the machine, leave it, put it down full, go home. */
export function fillTimes(at: number) {
  const plan = machinePlan(at);
  const pick = TRIP_LEG_MS, atMachine = pick + 400 + TRIP_LEG_MS, back = atMachine + plan.end;
  const putDown = back + TRIP_LEG_MS, home = putDown + 500;
  return { plan, pick, atMachine, back, putDown, home, end: home + TRIP_LEG_MS };
}
