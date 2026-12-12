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
