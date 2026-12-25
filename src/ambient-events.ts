// The rare one-off sounds of each Room theme: which there are, and when the next one plays. Local to this device.
const events = new Map([
  ["office", ["office-page-flip-1", "office-page-flip-2", "office-stapler", "office-stapler-double", "office-typing"]],
  ["beach", ["beach-wave", "beach-gull"]],
  ["christmas", ["christmas-log", "christmas-bells"]],
  ["court", ["castle-torch", "castle-zap", "castle-rune", "castle-drip"]],
]);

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

/** Returns `run`, told the theme to sound, or undefined for quiet. `play` returns how to cut its clip short. */
export function ambientEvents(play: (name: string) => (() => void) | undefined) {
  let theme: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cut: (() => void) | undefined;
  let last: string | undefined;
  const wait = (ms: number) => (timer = setTimeout(next, ms));
  function next() {
    const rest = events.get(theme!)!.filter((name) => name !== last);
    last = rest[Math.floor(Math.random() * rest.length)];
    cut?.();
    cut = play(last);
    wait(20000 + Math.random() * 40000);
  }
  return function run(to?: string) {
    if (to !== undefined && !events.has(to)) to = undefined;
    if (to === theme) return;
    clearTimeout(timer);
    cut?.();
    cut = undefined;
    theme = to;
    if (theme) wait(3000 + Math.random() * 4000);
  };
}
