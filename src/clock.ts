// The one clock. "What time is it in the Room" comes from here, so tests and the sandbox can set it.
// A set clock still runs. Animation and throttling timers keep using Date.now.

export function createClock() {
  let offset = 0;
  return {
    now: () => Date.now() + offset,
    set: (ms: number) => void (offset = ms - Date.now()),
    advance: (ms: number) => void (offset += ms),
  };
}
export type Clock = ReturnType<typeof createClock>;

/** The app's clock. Give it to `memoryServer` so the Room and the UI agree. */
export const clock = createClock();
export const now = clock.now;
