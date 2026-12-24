import { describe, expect, it } from "vitest";
import { FILL_MS, machinePlan, motions, nextMotion, startsNow, type Motion } from "../src/motion";

/** A seeded random, so a failure repeats. */
function seeded(seed: number) {
  return () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
}

/** Plays `steps` motions and returns each motion's share of the time spent. */
function run(steps: number, can: (m: Motion) => boolean = () => true) {
  const rand = seeded(7);
  const time: Record<string, number> = {};
  let cur: Motion = "typing", away = 0, total = 0;
  for (let i = 0; i < steps; i++) {
    const ms = motions[cur].ms;
    time[cur] = (time[cur] ?? 0) + ms;
    total += ms;
    away = cur === "typing" ? 0 : away + ms;
    cur = nextMotion(cur, away, can, rand);
  }
  return Object.fromEntries(Object.keys(motions).map((m) => [m, (time[m] ?? 0) / total])) as Record<Motion, number>;
}

describe("working motions", () => {
  it("come out within 3 points of the target split (drinks within 0.3) over 100,000 steps", () => {
    const target = { typing: 0.717, notebook: 0.12, mug: 0.016, bottle: 0.017, plant: 0.05, still: 0.08 };
    const share = run(100_000);
    for (const [m, t] of Object.entries(target)) expect(Math.abs(share[m as Motion] - t), m).toBeLessThan(m === "mug" || m === "bottle" ? 0.003 : 0.03);
  });

  it("eat a served Dish about as often as they sip, and leave the other odds alone without one", () => {
    expect(Math.abs(run(100_000).dish - 0.016)).toBeLessThan(0.003);
    expect(run(100_000, (m) => m !== "dish").dish).toBe(0);
  });

  it("never pick an empty drink, and its share goes to Typing", () => {
    const share = run(100_000, (m) => m !== "mug");
    expect(share.mug).toBe(0);
    expect(Math.abs(share.typing - 0.733)).toBeLessThan(0.03);
    expect(Math.abs(share.notebook - 0.12)).toBeLessThan(0.03);
  });
});

describe("A trip to the Refill Machine or Water Station", () => {
  it("looks out of the window 20% of the time and sips 50%, the same on every screen, inside its own timeline", () => {
    let look = 0, sip = 0;
    const n = 20_000;
    for (let i = 0; i < n; i++) {
      const at = 1_797_000_000_000 + i * 7919;
      const plan = machinePlan(at);
      expect(machinePlan(at)).toEqual(plan);
      if (plan.look !== undefined) {
        look++;
        expect(plan.look).toBeGreaterThan(plan.fill);
        expect(plan.lookBack!).toBeLessThan(plan.tidy - 400);
      }
      if (plan.sip !== undefined) {
        sip++;
        expect(plan.sip).toBeGreaterThan(plan.tidy);
        expect(plan.topUp!).toBeGreaterThan(plan.sip);
      }
      expect(plan.tidy - plan.fill).toBeGreaterThanOrEqual(FILL_MS);
      expect(plan.end).toBeGreaterThan(plan.topUp ?? plan.tidy);
    }
    expect(Math.abs(look / n - 0.2)).toBeLessThan(0.02);
    expect(Math.abs(sip / n - 0.5)).toBeLessThan(0.02);
  });
});

describe("A drink that is asked for", () => {
  it("starts at once for my own drink with a sip left, over typing, a notebook, the plant or standing still", () => {
    for (const cur of ["typing", "notebook", "plant", "still"] as const) {
      expect(startsNow(cur, "mug", true, 3)).toBe(true);
      expect(startsNow(cur, "bottle", true, 1)).toBe(true);
    }
  });

  it("waits its turn behind another drink or a bite, or when it is empty, someone else's, or no one is seated", () => {
    expect(startsNow("mug", "bottle", true, 3)).toBe(false);
    expect(startsNow("bottle", "mug", true, 3)).toBe(false);
    expect(startsNow("dish", "mug", true, 3)).toBe(false);
    expect(startsNow("typing", "mug", true, 0)).toBe(false);
    expect(startsNow("typing", "mug", false, 3)).toBe(false);
    expect(startsNow(undefined, "mug", true, 3)).toBe(false);
  });

  it("is only a drink: a bite or a working motion is no business of it", () => {
    for (const wanted of ["typing", "notebook", "plant", "still", "dish"] as const) expect(startsNow("typing", wanted, true, 3)).toBe(false);
  });
});
