import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inAppBrowser, oneSignIn, signInFailure, type SignInView } from "../src/sign-in";

const CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";
const INSTAGRAM = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0";
const fail = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code });

describe("the sign-in message", () => {
  it.each([
    ["auth/popup-closed-by-user", /window closed before you finished/],
    ["auth/user-cancelled", /window closed before you finished/],
    ["auth/popup-blocked", /blocked the sign-in window\. Allow popups/],
    ["auth/network-request-failed", /Check your internet connection/],
    ["auth/internal-error", /didn't work this time/],
  ])("%s", (code, message) => {
    expect(signInFailure(fail(code), CHROME, true)).toEqual({ message: expect.stringMatching(message), openInBrowser: false });
  });

  it("says there's no connection when the browser is offline", () => {
    expect(signInFailure(fail("auth/popup-closed-by-user"), CHROME, false)!.message).toMatch(/internet connection/);
  });

  it("never shows a code, and covers a failed profile save", () => {
    expect(signInFailure(new Error("PERMISSION_DENIED"), CHROME, true)!.message).toBe("Signing in didn't work this time. Please try again in a moment.");
  });

  it("says nothing about a popup replaced by a newer one", () => {
    expect(signInFailure(fail("auth/cancelled-popup-request"), CHROME, true)).toBeNull();
  });

  it("offers the browser when Google refuses, or in an app's browser", () => {
    for (const code of ["auth/web-storage-unsupported", "auth/operation-not-supported-in-this-environment"])
      expect(signInFailure(fail(code), CHROME, true)).toEqual({ message: "Google won't let you sign in from this browser.", openInBrowser: true });
    expect(signInFailure(fail("auth/popup-closed-by-user"), INSTAGRAM, true)!.openInBrowser).toBe(true);
    expect(inAppBrowser("Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36")).toBe(true);
    expect(inAppBrowser(CHROME)).toBe(false);
  });
});

describe("one sign-in at a time", () => {
  beforeEach(() => {
    vi.stubGlobal("navigator", { userAgent: CHROME, onLine: true });
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const view = (): SignInView => ({ start: vi.fn(), fail: vi.fn(), end: vi.fn() });

  it("ignores a second tap, from either button, without a message", async () => {
    let done!: () => void;
    const signIn = vi.fn(() => new Promise<void>((r) => (done = r)));
    const press = oneSignIn(signIn);
    const first = view(), second = view();
    const running = press(first);
    // Called within the tap, or the browser would block the popup.
    expect(signIn).toHaveBeenCalledTimes(1);
    await press(second);
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(second.start).not.toHaveBeenCalled();
    done();
    await running;
    expect(first.fail).not.toHaveBeenCalled();
  });

  it("clears the message and tries again after a failure", async () => {
    const signIn = vi.fn().mockRejectedValueOnce(fail("auth/popup-blocked")).mockResolvedValue(undefined);
    const press = oneSignIn(signIn);
    const v = view();
    await press(v);
    expect(v.fail).toHaveBeenCalledTimes(1);
    await press(v);
    expect(v.start).toHaveBeenCalledTimes(2);
    expect(v.fail).toHaveBeenCalledTimes(1);
    expect(signIn).toHaveBeenCalledTimes(2);
  });
});
