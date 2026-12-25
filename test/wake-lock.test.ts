import { describe, expect, it, vi } from "vitest";
import { wakeKeeper } from "../src/wake-lock";

const tick = () => new Promise((r) => setTimeout(r));
function browser(refuse = false) {
  const locks: { release: ReturnType<typeof vi.fn>; drop(): void }[] = [];
  const request = vi.fn(async () => {
    if (refuse) throw new Error("NotAllowedError");
    let released = () => {};
    const lock = { release: vi.fn(async () => released()), addEventListener: (_: string, f: () => void) => (released = f), drop: () => released() };
    locks.push(lock);
    return lock;
  });
  const doc = { visibilityState: "visible" as DocumentVisibilityState };
  return { locks, request, doc, keeper: wakeKeeper({ wakeLock: { request } }, doc) };
}

describe("keeping the screen awake", () => {
  it("asks once while wanted, and lets go when not", async () => {
    const { keeper, request, locks } = browser();
    keeper.want(true);
    keeper.want(true);
    await tick();
    keeper.want(true);
    expect(request).toHaveBeenCalledTimes(1);
    keeper.want(false);
    expect(locks[0].release).toHaveBeenCalled();
  });

  it("holds nothing while the page is hidden, and asks again on coming back", async () => {
    const { keeper, request, locks, doc } = browser();
    keeper.want(true);
    await tick();
    // The browser drops the lock itself as the page hides.
    doc.visibilityState = "hidden";
    locks[0].drop();
    keeper.want(true);
    expect(request).toHaveBeenCalledTimes(1);
    doc.visibilityState = "visible";
    keeper.want(true);
    await tick();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("lets go of one that arrives after it stopped being wanted", async () => {
    const { keeper, locks } = browser();
    keeper.want(true);
    keeper.want(false);
    await tick();
    expect(locks[0].release).toHaveBeenCalled();
  });

  it("stays quiet when refused, without asking every second", async () => {
    const { keeper, request } = browser(true);
    keeper.want(true);
    await tick();
    keeper.want(true);
    keeper.want(true);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("does nothing where the browser has none", () => {
    expect(() => wakeKeeper({}, { visibilityState: "visible" }).want(true)).not.toThrow();
  });
});
