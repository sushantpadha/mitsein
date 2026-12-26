// What `check-together.mjs` and `playthrough.mjs` share: the two screen sizes, the database emulator and the moves
// people make in the real UI. A person is `{ page, id, uid, name }`, `id` being their Room's.
import { readFileSync } from "node:fs";

export const MIN = 60_000;
/** Cards ignore a tap for their first moments, so that one meant for something else lands on nothing. */
export const TAP_GUARD_MS = Number(readFileSync(new URL("../src/seat-cards.ts", import.meta.url), "utf8").match(/TAP_GUARD_MS = (\d+)/)[1]);
export const SIZES = {
  desktop: { viewport: { width: 1440, height: 900 } },
  phone: { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true },
};
export const NS = "demo-mitsein-default-rtdb";

let origin;
/** Says where the database emulator is. Call it before anything that reads or writes. */
export const useDatabase = (url) => void (origin = url);

// The emulator's database, as its owner (no rules). For setup, moving time, and reading what was stored.
async function rest(method, path, body) {
  const r = await fetch(`${origin}/${path}.json?ns=${NS}`, { method, headers: { Authorization: "Bearer owner" }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!r.ok) throw new Error(`database ${method} ${path}: ${r.status} ${await r.text()}`);
  return r.json();
}
export const db = { get: (p) => rest("GET", p), put: (p, v) => rest("PUT", p, v), patch: (p, v) => rest("PATCH", p, v) };

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export function assert(ok, what) {
  if (!ok) throw new Error(what);
}
/** Waits for `f` to return something truthy. */
export async function until(f, what, ms = 8000) {
  const end = Date.now() + ms;
  let last;
  for (;;) {
    try {
      const v = await f();
      if (v) return v;
    } catch (e) {
      last = e;
    }
    if (Date.now() > end) throw new Error(`${what}${last ? ` (${last.message.split("\n")[0]})` : ""}`);
    await sleep(100);
  }
}
export const seen = (locator, what, ms) => until(() => locator.first().isVisible(), `not shown: ${what}`, ms);
export const gone = (locator, what, ms) => until(async () => !(await locator.first().isVisible()), `still shown: ${what}`, ms);

export const button = (scope, name) => scope.getByRole("button", { name, exact: typeof name === "string" });
/** Opens a tab of the side panel. Pressing the open one folds it away, so that is left alone. */
export async function tab(page, name) {
  const t = page.getByRole("tab", { name, exact: true });
  if ((await t.getAttribute("aria-selected")) !== "true" || !(await page.getByRole("tabpanel").isVisible())) await t.click();
}
export const sign = (page) => page.getByRole("timer", { name: "Your Focus" });
export const signMin = async (page) => Number((await sign(page).innerText()).match(/(\d+) min/)?.[1]);
/** Uses a thing by its button in the scene, or goes to a scene by Room · Garden · Farm. */
export const use = (page, thing) => page.locator(`.scene [data-thing="${thing}"]`).dispatchEvent("click");
export const travel = (page, scene) => page.locator(`[data-scene-to="${scene}"]`).click();
export const dialog = (page, name) => page.getByRole("dialog", { name, exact: true });

/** A newcomer picks a look, in the popup that then becomes the welcome. */
export async function settle(page) {
  await button(page, "That's me").click();
  await button(page, "I'll look around myself").click();
}
export const inRoom = (page) => page.waitForURL(/#\/r\//);
export const roomIdOf = (page) => page.url().match(/#\/r\/([^/?]+)/)[1];

export const timerOf = (p) => db.get(`rooms/${p.id}/timers/${p.uid}`);
/** Moves time for these people's timers: they all started together and have `leftMs` of `lengthMin` left. */
export async function setTimers(people, lengthMin, leftMs) {
  const endsAt = Date.now() + leftMs;
  for (const p of people) await db.patch(`rooms/${p.id}/timers/${p.uid}`, { startedAt: endsAt - lengthMin * MIN, endsAt });
}
export const running = (p, phase) => until(async () => (await timerOf(p))?.phase === phase, `${p.name} has no running ${phase}`);

export async function startFocus(p) {
  await tab(p.page, "Timer");
  await button(p.page, "Start Focus").click();
  await running(p, "focus");
}
export async function startBreak(p) {
  await tab(p.page, "Timer");
  await button(p.page, "Start Break").click();
  await running(p, "break");
}
export async function joinFocus(p, host) {
  await tab(p.page, "Timer");
  // The card over the Room offers the same.
  await button(p.page.locator("#room-panel"), `Focus with ${host.name}`).click();
  await running(p, "focus");
}

/** Taps a button on a card that has just appeared, once the card listens. */
export async function tapCard(locator, what, ms) {
  await seen(locator, what, ms);
  await sleep(TAP_GUARD_MS + 50);
  await locator.click();
}
