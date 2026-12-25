// What the Sign in buttons do when signing in fails: the message beside the button, and a way out of a browser
// Google refuses.
import { h } from "./dom";

export type Failure = { message: string; openInBrowser: boolean };

/** Apps whose built-in browser Google is likely to refuse; `; wv)` is any Android WebView. */
const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|Snapchat|LinkedInApp|Twitter|musical_ly|BytedanceWebview|; wv\)/;
export const inAppBrowser = (userAgent: string) => IN_APP.test(userAgent);

/** What to say about a failed sign-in, or null to say nothing. */
export function signInFailure(error: unknown, userAgent: string, online: boolean): Failure | null {
  const { code, message: raw } = (error ?? {}) as { code?: string; message?: string };
  // A newer popup replaced this one.
  if (code === "auth/cancelled-popup-request") return null;
  const refused = code === "auth/web-storage-unsupported" || code === "auth/operation-not-supported-in-this-environment" || !!raw?.includes("disallowed_useragent");
  const message = !online || code === "auth/network-request-failed"
    ? "We couldn't connect. Check your internet connection, then try again."
    : refused
      ? "Google won't let you sign in from this browser."
      : code === "auth/popup-blocked"
        ? "Your browser blocked the sign-in window. Allow popups for this page, then try again."
        : code === "auth/popup-closed-by-user" || code === "auth/user-cancelled"
          ? "The sign-in window closed before you finished. Try again whenever you're ready."
          : "Signing in didn't work this time. Please try again in a moment.";
  return { message, openInBrowser: refused || inAppBrowser(userAgent) };
}

/** One button's side of a sign-in. */
export type SignInView = { start(): void; fail(failure: Failure): void; end(): void };

/** Runs one sign-in at a time, whichever button asks. `signIn` is called within the tap, so its popup is allowed. */
export function oneSignIn(signIn: () => Promise<void>) {
  let busy = false;
  return async (view: SignInView) => {
    if (busy) return;
    busy = true;
    view.start();
    try {
      await signIn();
    } catch (e) {
      console.warn("sign-in failed", e);
      const failure = signInFailure(e, navigator.userAgent, navigator.onLine);
      if (failure) view.fail(failure);
    } finally {
      busy = false;
      view.end();
    }
  };
}

/** "Copy link" for the address as it is, which on a join page carries the invitation. */
function openInBrowser() {
  const link = location.href;
  const out = h("div", {});
  const copy = h("button", {
    class: "btn small",
    onclick: async () => {
      try {
        await navigator.clipboard.writeText(link);
        copy.textContent = "Link copied";
      } catch {
        // Some in-app browsers refuse the clipboard: show the link to copy by hand.
        out.replaceChildren(h("input", { class: "input", readOnly: true, value: link, "aria-label": "Link to this page", onfocus: (e: Event) => (e.target as HTMLInputElement).select() }));
      }
    },
  }, "Copy link");
  return h("div", {}, h("p", {}, "Open this page in your browser, such as Safari or Chrome, and sign in there."), copy, out);
}

/** The Sign in button with its live region below. `press` comes from `oneSignIn`. */
export function signInButton(cls: string, press: ReturnType<typeof oneSignIn>) {
  const note = h("div", { role: "status" });
  const say = (message: string | null, open: boolean) =>
    note.replaceChildren(...(message || open ? [h("div", { class: "frame sign-in-note" }, ...(message ? [h("p", {}, message)] : []), ...(open ? [openInBrowser()] : []))] : []));
  const button = h("button", {
    class: cls,
    onclick: () =>
      void press({
        start: () => {
          button.setAttribute("aria-disabled", "true");
          // In an app's browser the popup may never come back, so the way out shows at once.
          say(null, inAppBrowser(navigator.userAgent));
        },
        fail: (f) => say(f.message, f.openInBrowser),
        end: () => button.removeAttribute("aria-disabled"),
      }),
  }, "Sign in with Google");
  return h("div", { class: "sign-in" }, button, note);
}
