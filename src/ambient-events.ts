// How one visit's sound (the Rooftop's pigeons and planes) differs from the next.

/** How far each visit's sound may differ from the next: its level (a share of the Ambience volume, never more), playback rate and pan. */
export const VARIATION = { level: [0.8, 1], rate: [0.97, 1.03], pan: 0.25 } as const;

/** One visit's variation, drawn from `random` (0 up to 1). Pure, so a test can pass its own numbers. */
export function ambientVariation(random: () => number) {
  const between = (lo: number, hi: number) => lo + (hi - lo) * random();
  return {
    volume: between(...VARIATION.level),
    rate: between(...VARIATION.rate),
    pan: between(-VARIATION.pan, VARIATION.pan),
  };
}
