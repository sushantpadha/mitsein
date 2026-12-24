// The rare one-off sounds of each Room theme: which there are, and when the next one plays. Local to this device.
const events = new Map([
  ["office", ["office-page-flip-1", "office-page-flip-2", "office-stapler", "office-stapler-double", "office-typing"]],
  ["beach", ["beach-wave", "beach-gull"]],
  ["christmas", ["christmas-log", "christmas-bells"]],
  ["court", ["castle-torch", "castle-zap", "castle-rune", "castle-drip"]],
]);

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
