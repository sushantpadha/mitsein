// Keeps the screen awake while wanted. The browser drops the lock as the page hides, so call `want` again on coming
// back. Where there is no wake lock, or it is refused, nothing happens.

interface Lock {
  release(): Promise<void>;
  addEventListener(type: "release", f: () => void): void;
}
type Nav = { wakeLock?: { request(type: "screen"): Promise<Lock> } };

export function wakeKeeper(nav: Nav = navigator as Nav, doc: { visibilityState: DocumentVisibilityState } = document) {
  let lock: Lock | undefined;
  let asking = false;
  let wanted = false;
  /** Not asked again until it stops being wanted, or the page hides. */
  let refused = false;
  const drop = () => {
    const held = lock;
    lock = undefined;
    void held?.release().catch(() => {});
  };
  return {
    want(on: boolean) {
      wanted = on && doc.visibilityState === "visible";
      if (!wanted) return ((refused = false), drop());
      if (lock || asking || refused || !nav.wakeLock) return;
      asking = true;
      nav.wakeLock.request("screen").then(
        (got) => {
          asking = false;
          lock = got;
          got.addEventListener("release", () => lock === got && (lock = undefined));
          if (!wanted) drop();
        },
        () => ((asking = false), (refused = true)),
      );
    },
  };
}

/** "Keep my screen awake during a Focus", on unless turned off here. */
const KEY = "mitsein:awake";
export const awakeOn = () => {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
};
export const setAwake = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {}
};
/** A phone or tablet whose browser can: a laptop sleeps as it likes. */
export const canWake = () => "wakeLock" in navigator && matchMedia("(pointer: coarse)").matches;
