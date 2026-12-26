#!/usr/bin/env node
// Two people, Alice on a desktop and Bob on a phone, drive the real UI against a running `npm run dev:emu`.
// `npm run check:together -- <check>...` runs only those. `--url=http://localhost:5173` picks the server.
// Each check makes its own Room with its own fake people. Time is moved by writing timers in the database emulator.
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launch } from "./browser.mjs";

const flags = process.argv.slice(2).filter((a) => a.startsWith("--"));
const wanted = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const url = new URL(flags.find((f) => f.startsWith("--url="))?.slice(6) ?? "http://localhost:5173");
if (!["localhost", "127.0.0.1"].includes(url.hostname)) {
  console.error(`FAIL  ${url.hostname} is not this machine. This script only runs against the emulators.`);
  process.exit(1);
}
const base = `${url.origin}/`;
const DB = `http://${url.hostname}:9000`, NS = "demo-mitsein-default-rtdb";
const SHOTS = join(tmpdir(), "mitsein-check-together");
const MIN = 60_000;
const SIZES = {
  desktop: { viewport: { width: 1440, height: 900 } },
  phone: { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true },
};

// The emulator's database, as its owner (no rules). For setup, moving time, and reading what was stored.
async function rest(method, path, body) {
  const r = await fetch(`${DB}/${path}.json?ns=${NS}`, { method, headers: { Authorization: "Bearer owner" }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!r.ok) throw new Error(`database ${method} ${path}: ${r.status} ${await r.text()}`);
  return r.json();
}
const db = { get: (p) => rest("GET", p), put: (p, v) => rest("PUT", p, v), patch: (p, v) => rest("PATCH", p, v) };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function assert(ok, what) {
  if (!ok) throw new Error(what);
}
/** Waits for `f` to return something truthy. */
async function until(f, what, ms = 8000) {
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
const seen = (locator, what, ms) => until(() => locator.first().isVisible(), `not shown: ${what}`, ms);
const gone = (locator, what, ms) => until(async () => !(await locator.first().isVisible()), `still shown: ${what}`, ms);

const button = (scope, name) => scope.getByRole("button", { name, exact: typeof name === "string" });
/** Opens a tab of the side panel. Pressing the open one folds it away, so that is left alone. */
async function tab(page, name) {
  const t = page.getByRole("tab", { name, exact: true });
  if ((await t.getAttribute("aria-selected")) !== "true" || !(await page.getByRole("tabpanel").isVisible())) await t.click();
}
const sign = (page) => page.getByRole("timer", { name: "Your Focus" });
/** Uses a thing by its button in the scene, or goes to a scene by Room · Garden · Farm. */
const use = (page, thing) => page.locator(`.scene [data-thing="${thing}"]`).dispatchEvent("click");
const travel = (page, scene) => page.locator(`[data-scene-to="${scene}"]`).click();
const dialog = (page, name) => page.getByRole("dialog", { name, exact: true });

/** A newcomer picks a look, in the popup that then becomes the welcome. */
async function settle(page) {
  await button(page, "That's me").click();
  await button(page, "I'll look around myself").click();
}
const inRoom = (page) => page.waitForURL(/#\/r\//);
const roomIdOf = (page) => page.url().match(/#\/r\/([^/?]+)/)[1];

/** One check's browser side: its people, their pages and what went wrong on them. */
function stage(browser, check) {
  const tag = Array.from({ length: 3 }, () => "abcdefghijklmnopqrstuvwxyz"[Math.floor(Math.random() * 26)]).join("");
  const contexts = [], pages = [], problems = [];
  const t = {
    a: `alice${tag}`,
    b: `bob${tag}`,
    A: `Alice${tag}`,
    B: `Bob${tag}`,
    async context(size, init) {
      const context = await browser.newContext(SIZES[size]);
      context.setDefaultTimeout(8000);
      if (init) await context.addInitScript(init);
      contexts.push(context);
      return context;
    },
    async page(context, who) {
      const page = await context.newPage();
      pages.push({ page, who });
      page.on("console", (m) => m.type() === "error" && !t.expected.some((e) => m.text().includes(e)) && problems.push(`${who} console error: ${m.text().slice(0, 200)}`));
      page.on("pageerror", (e) => problems.push(`${who} uncaught: ${e.message.slice(0, 200)}`));
      return page;
    },
    /** Alice, signed in, in a Room she has just made. */
    async alice({ init, welcome = true } = {}) {
      const context = await t.context("desktop", init);
      const page = await t.page(context, "alice");
      await page.goto(`${base}?as=${t.a}`);
      await page.getByRole("textbox", { name: "Room name" }).fill(`Check ${check} ${tag}`);
      await button(page, "Create").click();
      const link = await page.getByRole("textbox", { name: "Invite link" }).inputValue();
      await page.getByRole("link", { name: "Enter Room" }).click();
      await inRoom(page);
      if (welcome) await settle(page);
      const id = roomIdOf(page);
      const uid = Object.values((await db.get(`rooms/${id}/desks`)) ?? {})[0];
      return { page, context, link, id, uid, name: t.A };
    },
    /** Bob, on a phone, joining by the link Alice was given. */
    async bob(alice, { init } = {}) {
      const context = await t.context("phone", init);
      const page = await t.page(context, "bob");
      const hash = new URL(alice.link).hash;
      await page.goto(`${base}?as=${t.b}${hash}`);
      await inRoom(page);
      await settle(page);
      const uid = await until(async () => Object.values(await db.get(`rooms/${alice.id}/desks`)).find((u) => u !== alice.uid), "Bob has no Desk");
      return { page, context, uid, id: alice.id, name: t.B };
    },
    async both(o = {}) {
      const alice = await t.alice(o.alice);
      return [alice, await t.bob(alice, o.bob)];
    },
    problems,
    /** Console errors this check causes on purpose. */
    expected: [],
    async shots() {
      mkdirSync(SHOTS, { recursive: true });
      const taken = [];
      for (const { page, who } of pages) {
        if (page.isClosed()) continue;
        const path = join(SHOTS, `${check}-${who}-${taken.length}.png`);
        await page.screenshot({ path }).then(() => taken.push(path), () => {});
      }
      return taken;
    },
    close: () => Promise.all(contexts.map((c) => c.close().catch(() => {}))),
  };
  return t;
}

const timerOf = (p) => db.get(`rooms/${p.id}/timers/${p.uid}`);
/** Moves time for these people's timers: they all started together and have `leftMs` of `lengthMin` left. */
async function setTimers(people, lengthMin, leftMs) {
  const endsAt = Date.now() + leftMs;
  for (const p of people) await db.patch(`rooms/${p.id}/timers/${p.uid}`, { startedAt: endsAt - lengthMin * MIN, endsAt });
}
const running = (p, phase) => until(async () => (await timerOf(p))?.phase === phase, `${p.name} has no running ${phase}`);

async function startFocus(p) {
  await tab(p.page, "Timer");
  await button(p.page, "Start Focus").click();
  await running(p, "focus");
}
async function startBreak(p) {
  await tab(p.page, "Timer");
  await button(p.page, "Start Break").click();
  await running(p, "break");
}
async function joinFocus(p, host) {
  await tab(p.page, "Timer");
  // The card over the Room offers the same.
  await button(p.page.locator("#room-panel"), `Focus with ${host.name}`).click();
  await running(p, "focus");
}
const titleMin = async (page) => Number((await page.title()).match(/^(\d+) min · Check /)?.[1]);
const signMin = async (page) => Number((await sign(page).innerText()).match(/(\d+) min/)?.[1]);

/** On a Break: walks to the Arcade and picks `game` from its list. */
async function arcade(p, game) {
  await tab(p.page, "Timer");
  await use(p.page, "arcade");
  await dialog(p.page, "Choose a minigame").getByRole("button", { name: game }).click();
}
/** Tabs to `locator`, as someone with only a keyboard would, then presses Enter on it. */
async function keyTo(page, locator, what, press = "Enter") {
  await seen(locator, what, 15_000);
  for (let n = 0; n < 200; n++) {
    if (await locator.first().evaluate((e) => e === document.activeElement)) return page.keyboard.press(press);
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab never reaches ${what}`);
}
const pool = (page) => dialog(page, "Pool");
const invitations = (page) => page.getByRole("group", { name: "Game invitations" });
const match = async (p) => db.get(`pool/${p.id}/state`);
/** "Sit down" on a card, which ignores a tap for its first half second. */
async function sit(page) {
  await seen(button(invitations(page), "Sit down"), "a card", 15_000);
  await sleep(600);
  await button(invitations(page), "Sit down").click();
}
/** A running match of Pool or Table Football, Bob on Red and Alice on Blue. */
async function teamMatch(alice, bob, title = "Pool", node = "pool") {
  await startBreak(bob);
  await arcade(bob, new RegExp(`^${title}`));
  await button(dialog(bob.page, title), "Join Red").click();
  await sit(alice.page);
  await seen(button(dialog(alice.page, title), "Leave Blue"), "Alice in the Blue team");
  await button(dialog(bob.page, title), "Start").click();
  await until(async () => (await db.get(`${node}/${bob.id}/state`))?.phase === "play", "the match didn't start");
}

/** Bob joins Alice's Focus with no end, ten minutes pass, and Alice ends it with `how`. */
async function endOpenFocus(t, how) {
  const [alice, bob] = await t.both();
  await tab(alice.page, "Timer");
  await button(alice.page, /^No end:/).click();
  await startFocus(alice);
  await joinFocus(bob, alice);
  const startedAt = Date.now() - 10 * MIN, endsAt = startedAt + 180 * MIN;
  // In one write: between two, Bob's would no longer end with hers.
  await db.patch(`rooms/${alice.id}/timers`, Object.fromEntries([alice, bob].flatMap((p) => [[`${p.uid}/startedAt`, startedAt], [`${p.uid}/endsAt`, endsAt]])));
  for (const p of [alice, bob]) await until(async () => (await signMin(p.page)) === 10, `${p.name}'s sign doesn't say 10 min`);
  await button(alice.page.getByRole("tabpanel"), how).click();
  const card = bob.page.getByRole("group", { name: "Your Focus is done" });
  await seen(card, "Bob's end card", 15_000);
  await seen(card.getByText(`You and ${alice.name} focused together for 10 minutes.`), `the card's sentence; it says: ${await card.innerText()}`, 1000);
  await gone(sign(bob.page), "Bob's Focus sign");
}

const CHECKS = {
  async "focus-sign"(t) {
    const [alice, bob] = await t.both();
    await startFocus(alice);
    await joinFocus(bob, alice);
    for (const p of [alice, bob]) {
      await seen(sign(p.page), `the Focus sign on ${p.name}'s screen`);
      await until(async () => (await signMin(p.page)) === 25 && (await titleMin(p.page)) === 25, `${p.name}'s sign and tab title don't say 25 min`);
    }
    await setTimers([alice, bob], 25, 22 * MIN - 2000);
    for (const p of [alice, bob]) await until(async () => (await titleMin(p.page)) === 22 && (await signMin(p.page)) === 22, `${p.name}'s tab title didn't count down to 22 min`);
  },

  async "wake-lock"(t) {
    const stub = () => {
      const w = (window.__wake = { asked: 0, released: 0 });
      Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: async () => (w.asked++, { release: async () => void w.released++, addEventListener() {} }) } });
    };
    const [, bob] = await t.both({ bob: { init: stub } });
    const wake = () => bob.page.evaluate(() => window.__wake);
    assert((await wake()).asked === 0, "a wake lock was asked for before any Focus");
    await startFocus(bob);
    await until(async () => (await wake()).asked === 1, "no wake lock asked for during the Focus");
    assert((await wake()).released === 0, "the wake lock was released during the Focus");
    await setTimers([bob], 25, 1500);
    await until(async () => (await wake()).released === 1, "the wake lock wasn't released after the Focus");
  },

  async "end-early"(t) {
    const [alice] = await t.both();
    await startFocus(alice);
    const before = await timerOf(alice);
    await button(alice.page.getByRole("tabpanel"), "End Focus early").click();
    await seen(alice.page.getByText("End your Focus with 25 minutes left?"), "the question");
    await button(alice.page, "Keep going").click();
    await gone(alice.page.getByText("End your Focus with"), "the question after Keep going");
    await sleep(1500);
    await seen(sign(alice.page), "the Focus sign after Keep going");
    const after = await timerOf(alice);
    assert(after.phase === "focus" && after.endsAt === before.endsAt, "backing out changed the Focus");
  },

  async "follow-focus"(t) {
    const [alice, bob] = await t.both();
    // A different Length, so that taking Bob's end would show.
    await db.patch(`rooms/${bob.id}/timers/${bob.uid}`, { phase: "none", focusMin: 50, breakMin: 5 });
    await startFocus(alice);
    // Begun over a minute ago, or Bob's Start would share it.
    await db.patch(`rooms/${alice.id}/timers/${alice.uid}`, { startedAt: Date.now() - 2 * MIN });
    const before = await timerOf(alice);
    await tab(alice.page, "Send");
    await button(alice.page.getByRole("list", { name: "Members" }), new RegExp(`^${bob.name}:`)).click();
    await button(alice.page, `Follow ${bob.name}`).click();
    await seen(button(alice.page, `Following ${bob.name} · Stop`), "Following Bob");
    await startFocus(bob);
    await tab(alice.page, "Timer");
    // Alice has heard of Bob's Focus once his chip says so.
    await seen(alice.page.getByRole("button", { name: new RegExp(`^${bob.name}:.*Focus 50 min`) }), "Bob's Focus on Alice's screen");
    await sleep(1500);
    const after = await timerOf(alice);
    assert(after.endsAt === before.endsAt && !after.joinedFocusOf, `Alice's Focus changed: ended ${before.endsAt}, now ${after.endsAt}`);
    assert((await signMin(alice.page)) === 25, "Alice's sign no longer says 25 min");
    assert(!(await button(alice.page, `Focus with ${bob.name}`).isVisible()), `"Focus with ${bob.name}" is offered during Alice's Focus`);
  },

  async "follow-leave"(t) {
    const [alice, bob] = await t.both();
    await tab(alice.page, "Send");
    await button(alice.page.getByRole("list", { name: "Members" }), new RegExp(`^${bob.name}:`)).click();
    await button(alice.page, `Follow ${bob.name}`).click();
    await startFocus(bob);
    await seen(sign(alice.page), "Bob's Focus, which Alice follows him into");
    await tab(alice.page, "Timer");
    await button(alice.page.getByRole("tabpanel"), "End Focus early").click();
    // A double tap on "End Focus early" answers nothing.
    await sleep(700);
    await button(alice.page, "Just stop").click();
    await gone(sign(alice.page), "the Focus sign after Just stop");
    await sleep(3000);
    assert((await timerOf(alice)).phase === "none", "Alice was pulled back into Bob's Focus");
    assert((await timerOf(bob)).phase === "focus", "Alice leaving ended Bob's Focus");
  },

  async "focus-end"(t) {
    const [alice, bob] = await t.both();
    await startFocus(alice);
    await joinFocus(bob, alice);
    await setTimers([alice, bob], 25, 2000);
    const card = alice.page.getByRole("group", { name: "Your Focus is done" });
    await seen(card, "the end card", 15_000);
    await seen(card.getByText(`You and ${bob.name} focused together for 25 minutes.`), `the card's sentence; it says: ${await card.innerText()}`, 1000);
    await sleep(600);
    await button(card, "Close").click();
    await gone(card, "the card after Close");
    await alice.page.reload();
    await seen(alice.page.getByRole("tab", { name: "Timer" }), "the Room after a reload");
    // Longer than the card waits for the Focus logs.
    await sleep(7000);
    assert(!(await card.isVisible()), "the closed card came back after a reload");
  },

  async "no-end-stop"(t) {
    await endOpenFocus(t, "Stop");
  },

  async "no-end-break"(t) {
    await endOpenFocus(t, "Take a Break");
  },

  async "preset-start"(t) {
    const alice = await t.alice();
    await tab(alice.page, "Timer");
    await button(alice.page, "50 minutes of Focus, 10 of Break").click();
    await startFocus(alice);
    // Long enough for the Lengths write to land on top of the Focus.
    await sleep(1500);
    const now = await timerOf(alice);
    assert(now.phase === "focus" && now.focusMin === 50 && now.endsAt - now.startedAt === 50 * MIN, `the Focus is ${JSON.stringify(now)}`);
    await until(async () => (await signMin(alice.page)) === 50, "the sign doesn't say 50 min");
  },

  async "couch-pick"(t) {
    const [alice, bob] = await t.both();
    await startBreak(alice);
    await startBreak(bob);
    const bubble = dialog(alice.page, "Together");
    /** Opens the Couch's bubble, which takes both of them sitting on it. */
    const together = () =>
      until(async () => {
        if (await bubble.isVisible()) return true;
        await use(alice.page, "couch");
        await sleep(500);
        return bubble.isVisible();
      }, "the Couch never offered anything", 20_000);
    const cuddle = () => db.get(`rooms/${alice.id}/cuddle`);
    await together();
    await button(bubble, "Hold hands").click();
    await until(async () => (await cuddle())?.kind === "hands", "the pick wasn't stored");
    for (const p of [alice, bob]) await seen(p.page.locator(".scene .cuddle"), `the pick on ${p.name}'s Couch`);
    await tab(bob.page, "Timer");
    await bob.page.locator(".stand-up").press("Enter");
    await until(async () => !(await cuddle()), "the pick outlived Bob standing up");
    for (const p of [alice, bob]) await gone(p.page.locator(".scene .cuddle"), `the pick on ${p.name}'s Couch`);
    await use(bob.page, "couch");
    await together();
    assert((await button(bubble, "Hold hands").getAttribute("aria-pressed")) === "false", "the old pick is still pressed");
    assert(!(await button(bubble, "Just sit").isVisible()) && !(await cuddle()), "the old pick came back");
    assert((await alice.page.locator(".scene .cuddle").count()) + (await bob.page.locator(".scene .cuddle").count()) === 0, "the old pick is drawn again");
    assert((await timerOf(bob)).phase === "break", "Bob's Break ended");
  },

  async "tower-leave"(t) {
    const alice = await t.alice();
    await startBreak(alice);
    const tower = dialog(alice.page, "Tower");
    await arcade(alice, /^Tower/);
    await button(tower, "◂ Back to Room").click();
    await gone(tower, "the Tower after Back to Room");
    assert((await timerOf(alice)).phase === "break", "Back to Room ended the Break");
    await arcade(alice, /^Tower/);
    await seen(tower, "the Tower again");
    await setTimers([alice], 5, 2000);
    const over = tower.locator(".tm-strip.over");
    await seen(over.getByText("Your Break is over."), "the Tower after the Break", 15_000);
    const before = Date.now();
    await button(over, "Add 5 minutes").click();
    await until(async () => (await timerOf(alice)).endsAt > before + 4 * MIN, "Add 5 minutes didn't move the Break");
    await gone(over, "the Break being over after adding time");
    await seen(tower, "the Tower after adding time");
  },

  async "football-leave"(t) {
    const [alice, bob] = await t.both();
    await teamMatch(alice, bob, "Table Football", "flick");
    const table = (p) => dialog(p.page, "Table Football");
    const state = () => db.get(`flick/${bob.id}/state`);
    await button(table(alice), "◂ Back to Room").click();
    await gone(table(alice), "the table after Back to Room");
    await sleep(1500);
    assert((await state()).phase === "play" && (await timerOf(alice)).phase === "break", "Back to Room ended the match or the Break");
    await arcade(alice, /Back to the match/);
    await seen(button(table(alice), "End the match"), "Alice back in the match");
    await setTimers([alice, bob], 5, 2000);
    const over = table(bob).locator(".tm-strip.over");
    await seen(over.getByText("Your Break is over."), "the match after the Break", 15_000);
    await seen(button(table(bob), "End the match"), "the match after the Break");
    assert((await state()).phase === "play", "the Break running out ended the match");
    const before = Date.now();
    await button(over, "Add 5 minutes").click();
    await until(async () => (await timerOf(bob)).endsAt > before + 4 * MIN, "Add 5 minutes didn't move Bob's Break");
    await gone(over, "the Break being over after adding time");
  },

  async "letter-keys"(t) {
    const [alice, bob] = await t.both();
    const toMailbox = async (p) => {
      await keyTo(p.page, p.page.locator('[data-scene-to="garden"]'), "Go to the Garden");
      await keyTo(p.page, p.page.locator('.scene [data-thing="mailbox"]'), "the Mailbox");
    };
    await toMailbox(alice);
    await keyTo(alice.page, button(dialog(alice.page, "Mailbox"), "Write a Letter"), "Write a Letter");
    const form = dialog(alice.page, "Write a Letter");
    const words = form.getByRole("textbox", { name: "Your Letter" });
    await until(() => words.evaluate((e) => e === document.activeElement), "the Letter's box doesn't take the keyboard");
    await alice.page.keyboard.type("Written without a mouse.");
    await keyTo(alice.page, button(form, "Send"), "Send");
    await seen(alice.page.getByText(/^Sent\./), "Sent", 10_000);
    const envelopes = `letters/${alice.id}/${bob.uid}/envelopes`;
    const [id] = Object.keys(await until(() => db.get(envelopes), "no envelope was stored"));
    // Rather than wait for the morning.
    await db.patch(`${envelopes}/${id}`, { opensAt: Date.now() - 1000 });
    await toMailbox(bob);
    await keyTo(bob.page, button(dialog(bob.page, "Mailbox"), new RegExp(`^From ${alice.name}`)), "Alice's Letter");
    await seen(bob.page.getByText("Written without a mouse."), "the Letter's words");
  },

  async "games-rematch"(t) {
    const [alice, bob] = await t.both();
    const board = (p) => dialog(p.page, "Games table");
    const open = async (p) => {
      await use(p.page, "table");
      await seen(board(p), `${p.name}'s board`);
    };
    const drop = async (p, column, pieces) => {
      await button(board(p), `Drop a piece in column ${column}`).click();
      await until(async () => (await db.get(`rooms/${alice.id}/gamesTable/log`))?.length === pieces, `move ${pieces} didn't land`);
    };
    await open(alice);
    await button(board(alice), /^Drop four/).click();
    await seen(board(alice).getByText("as soon as a friend sits down"), "Alice waiting");
    await open(bob);
    await button(board(bob), "Sit down and start").click();
    for (let n = 1; n <= 5; n += 2) {
      await drop(bob, n === 3 ? 3 : 1, n);
      await drop(alice, 2, n + 1);
    }
    await drop(bob, 3, 7);
    // Bob is away for the winning move, so only Alice sees how it ends.
    await button(board(bob), "Close").click();
    await drop(alice, 2, 8);
    await button(board(alice), /^Drop four/).click();
    await seen(board(alice).getByText("Your turn. Tap a column."), "Alice starts the rematch");
    await drop(alice, 2, 1);
    await open(bob);
    const last = board(bob).getByText(`Last time: ${alice.name} got four in a row.`);
    await seen(last, "how the game before went, for Bob");
    await drop(bob, 1, 2);
    await seen(board(alice).getByText("Your turn. Tap a column."), "Bob's move on Alice's board");
    await seen(last, "Last time after both have moved");
  },

  async lengths(t) {
    const [alice] = await t.both();
    await tab(alice.page, "Timer");
    await alice.page.getByText("Lengths", { exact: true }).click();
    const focus = alice.page.getByRole("spinbutton", { name: "Focus minutes" });
    await focus.fill("40");
    // The panel redraws every second.
    await sleep(2500);
    assert((await focus.inputValue()) === "40", `the typed length became ${await focus.inputValue()} before Save`);
    assert(((await timerOf(alice))?.focusMin ?? 25) === 25, "the length was stored before Save");
    await button(alice.page, "Save").click();
    await seen(alice.page.getByText("Saved", { exact: true }), "Saved");
    await until(async () => (await timerOf(alice))?.focusMin === 40, "40 wasn't stored");
    assert((await focus.inputValue()) === "40", "the field changed after Save");
  },

  async "pool-invite"(t) {
    const [alice, bob] = await t.both();
    await startBreak(bob);
    await arcade(bob, /^Pool/);
    const card = invitations(alice.page).getByText(`${bob.name} saved you a seat at the Pool table.`);
    await seen(card, "Alice's card", 15_000);
    await sleep(600);
    await button(alice.page, "Not now").click();
    await gone(card, "the card after Not now");
    await sleep(2000);
    assert(!(await card.isVisible()), "the card came back after Not now");
    // A new sitting asks again.
    await button(pool(bob.page), "◂ Back to Room").click();
    await sleep(2500);
    await arcade(bob, /^Pool/);
    await seen(card, "a card for Bob's next sitting", 15_000);
    await sit(alice.page);
    await seen(button(pool(alice.page), /^Leave (Red|Blue)$/), "Alice seated in the lobby", 15_000);
    await seen(pool(bob.page).getByRole("list", { name: /team$/ }).getByText(alice.name), "Alice in Bob's lobby");
  },

  async "pool-drop"(t) {
    const [alice, bob] = await t.both();
    await teamMatch(alice, bob);
    await bob.page.close();
    const left = pool(alice.page).getByText(`${bob.name} left the table. The match waits here.`);
    // A dropped connection keeps its seat for 20 s.
    await seen(left, "the match pausing", 30_000);
    assert((await match(alice)).phase === "play", "closing the page ended the match");
    const back = await t.page(bob.context, "bob");
    await back.goto(`${base}?as=${t.b}#/r/${bob.id}`);
    bob.page = back;
    await tab(back, "Timer");
    await use(back, "arcade");
    const list = dialog(back, "Choose a minigame");
    if (!(await list.waitFor({ timeout: 5000 }).then(() => true, () => false))) {
      // An app bug: the check fails for it, and goes round by the Couch to try the rest.
      t.problems.push("back on the page with his Break at Pool, the Arcade opens nothing, so he can't get back to the match from there");
      await use(back, "couch");
      await sleep(2000);
      await use(back, "arcade");
    }
    await list.getByRole("button", { name: /Back to the match/ }).click();
    await gone(left, "the pause after Bob returned", 15_000);
    await seen(button(pool(bob.page), "End the match"), "Bob back in the match");
    await button(pool(alice.page), "◂ Back to Room").click();
    await sleep(1500);
    assert((await match(alice)).phase === "play", "leaving the table ended the match");
    await button(pool(bob.page), "End the match").click();
    await button(pool(bob.page), "Really end it?").click();
    await until(async () => (await match(bob)).phase === "over", "End the match didn't end it");
    await seen(pool(bob.page).getByText("Called off"), "the match called off");
  },

  async "pool-break-over"(t) {
    const [alice, bob] = await t.both();
    await teamMatch(alice, bob);
    await setTimers([alice, bob], 5, 2000);
    const more = button(pool(bob.page), "Add 5 minutes");
    // The last-minute warning has the same button, so wait for the Break to be over.
    await sleep(3500);
    await seen(pool(bob.page), "the match after the Break");
    await seen(button(pool(bob.page), "End the match"), "the match after the Break");
    await seen(more, "Add 5 minutes");
    assert((await match(bob)).phase === "play", "the Break running out ended the match");
    const before = Date.now();
    await more.click();
    await until(async () => (await timerOf(bob)).endsAt > before + 4 * MIN, "Add 5 minutes didn't move Bob's Break");
    await gone(more, "Add 5 minutes after using it");
    await seen(button(pool(bob.page), "End the match"), "the match after adding time");
  },

  async "hop-wait"(t) {
    const [alice, bob] = await t.both();
    await startBreak(bob);
    await arcade(bob, /Desk Hop/);
    // The controls come first on a new device.
    await button(bob.page, "I'm ready").click();
    const waiting = dialog(bob.page, "Desk Hop").getByText(`Waiting for ${alice.name}.`);
    await seen(waiting, "Bob waiting for Alice");
    await sleep(3000);
    assert(await waiting.isVisible(), "Desk Hop didn't keep waiting");
    assert(!(await db.get(`hop/${bob.id}/run`)), "a run started while waiting");
    await button(bob.page, "Start alone").click();
    await seen(bob.page.getByRole("application", { name: /^Desk Hop/ }), "the run");
    await until(async () => db.get(`hop/${bob.id}/run`), "no run was stored");
  },

  async "invite-page"(t) {
    const alice = await t.alice();
    const page = await t.page(await t.context("phone"), "guest");
    await page.goto(alice.link);
    await seen(page.getByRole("heading", { name: `${alice.name} saved you a Desk` }), "the inviter's name");
    await seen(button(page, "Sign in with Google"), "the Sign in button");
  },

  async "new-room"(t) {
    const alice = await t.alice();
    const invite = button(alice.page.getByRole("list", { name: "Members" }), "Invite a friend");
    await seen(invite, "Invite a friend");
    await tab(alice.page, "Timer");
    await travel(alice.page, "garden");
    await seen(alice.page.getByRole("button", { name: /^Plot 1, sunflower/ }), "the planted sunflower", 15_000);
    await use(alice.page, "pantry");
    const items = alice.page.getByRole("group", { name: "Pantry items" });
    await seen(items, "the Pantry", 15_000);
    const text = (await items.innerText()).toLowerCase();
    assert(text.includes("carrot") && text.includes("tomato"), `the Pantry says: ${text}`);
    // Near ripe: one watering from a friend finishes it.
    const bob = await t.bob(alice);
    await gone(invite, "Invite a friend after Bob joined");
    await tab(bob.page, "Timer");
    await travel(bob.page, "garden");
    await seen(bob.page.getByRole("button", { name: /^Plot 1, sunflower/ }), "the sunflower on Bob's screen", 15_000);
    await use(bob.page, "plot-1");
    await button(bob.page, "Water").click();
    await seen(bob.page.getByRole("button", { name: /^Plot 1, sunflower, ripe/ }), "the sunflower ripe after a friend's watering", 10_000);
  },

  async "sign-in-fail"(t) {
    // The sign-in window needs a script from Google, which this browser can't reach: that is the failure.
    t.expected.push("net::ERR_NAME_NOT_RESOLVED");
    const page = await t.page(await t.context("desktop"), "guest");
    await page.goto(base);
    // The home page has two Sign in buttons.
    const signIn = button(page, "Sign in with Google").first();
    const note = page.locator(".sign-in-note").first();
    await signIn.click();
    await seen(note.getByText("Signing in didn't work this time. Please try again in a moment."), "the message", 20_000);
    await until(async () => (await signIn.getAttribute("aria-disabled")) === null, "the button stayed disabled");
    await note.evaluate((e) => (e.dataset.old = "1"));
    await signIn.click();
    await seen(page.locator(".sign-in-note:not([data-old])"), "a second try", 20_000);
  },

  async "in-all"(t) {
    const [alice, bob] = await t.both();
    // An hour together on an earlier day.
    const [x, y] = [alice.uid, bob.uid].sort();
    const d = Math.floor(Date.now() / 86_400_000) - 30;
    await db.put(`rooms/${alice.id}/together/${x}/${y}/d${d}`, { d, m: 60 });
    await tab(alice.page, "Timer");
    await seen(alice.page.getByText("In all: 1 h 0 min", { exact: true }), "In all before the Focus");
    await startFocus(alice);
    await joinFocus(bob, alice);
    await setTimers([alice, bob], 25, 2000);
    await seen(alice.page.getByText("In all: 1 h 25 min", { exact: true }), "In all grown by the 25 minutes", 15_000);
  },

  async "join-break"(t) {
    const [alice, bob] = await t.both();
    const offer = button(bob.page, `Join ${alice.name}'s Break`);
    await startBreak(alice);
    await setTimers([alice], 10, 10 * MIN);
    await seen(offer, "the offer with no timer");
    await startFocus(bob);
    await gone(offer, "the offer during Bob's Focus");
    await db.put(`rooms/${bob.id}/timers/${bob.uid}`, { phase: "none", focusMin: 25, breakMin: 5 });
    await seen(offer, "the offer again");
    await startBreak(bob);
    await seen(offer, "the offer while Bob's Break ends sooner");
    await setTimers([alice, bob], 10, 8 * MIN);
    await gone(offer, "the offer when both Breaks end together");
  },

  async "games-table"(t) {
    const [alice, bob] = await t.both();
    const board = (p) => dialog(p.page, "Games table");
    const mark = (p, says) => p.page.getByRole("button", { name: `Games table, ${says}`, exact: true });
    const open = async (p) => {
      await use(p.page, "table");
      await seen(board(p), `${p.name}'s board`);
    };
    const close = (p) => button(board(p), "Close").click();
    const drop = async (p, column, pieces) => {
      await button(board(p), `Drop a piece in column ${column}`).click();
      await until(async () => (await db.get(`rooms/${alice.id}/gamesTable/log`))?.length === pieces, `move ${pieces} didn't land`);
    };
    // With no Break: Alice sets a game out and leaves it, and Bob is told someone is waiting.
    await open(alice);
    await button(board(alice), /^Drop four/).click();
    await seen(board(alice).getByText("as soon as a friend sits down"), "Alice waiting");
    await close(alice);
    await seen(mark(bob, "a friend is waiting to play"), "Bob's mark for the waiting game", 15_000);
    await open(bob);
    await button(board(bob), "Sit down and start").click();
    await seen(board(bob).getByText("Your turn."), "the second to sit moves first");
    await drop(bob, 1, 1);
    await close(bob);
    await seen(mark(alice, "your turn"), "Alice's mark for her turn");
    // They take turns, one looking on while the other moves.
    await open(alice);
    await drop(alice, 2, 2);
    await open(bob);
    for (let n = 3; n <= 5; n += 2) {
      await drop(bob, 1, n);
      await drop(alice, 2, n + 1);
    }
    await close(alice);
    await drop(bob, 1, 7);
    await seen(board(bob).getByText("You got four in a row!"), "Bob's win");
    await seen(mark(alice, "your game has ended"), "Alice's mark for the ended game");
    await open(alice);
    await seen(board(alice).getByText(`${bob.name} got four in a row.`), "the result, for Alice");
    await gone(mark(alice, "your game has ended"), "the mark once seen");
    // Again: whoever went second starts.
    await button(board(alice), /^Othello/).click();
    await seen(board(alice).getByText("Your turn. Tap a dot."), "Alice starts the next game");
    await seen(board(bob).getByText(`It's ${alice.name}'s turn.`), "Bob's open board turned to the new game");
    await board(alice).getByRole("button", { name: /^Play row/ }).first().click();
    await seen(board(bob).getByText("Your turn. Tap a dot."), "Bob's turn in Othello");
  },

  async "snowman"(t) {
    const [alice, bob] = await t.both();
    // On a winter weekend the keepsake is won at the snowman; on any other day it is put in the Room by hand.
    await tab(alice.page, "Timer");
    await travel(alice.page, "garden");
    await use(alice.page, "festival");
    const today = new Date(), snowDay = [11, 0, 1].includes(today.getMonth()) && [0, 6].includes(today.getDay());
    if (snowDay) {
      // The walk from indoors to the snowman goes through the Door and takes about 10 s.
      await alice.page.getByRole("button", { name: /^Add / }).first().click({ timeout: 25_000 });
      await seen(alice.page.getByText("The Room has a new Decoration: Tiny snowman."), "the keepsake", 15_000);
      await button(alice.page, "Decorate").last().click();
    } else {
      await db.put(`rooms/${alice.id}/decorations/desk-snowman`, { at: Date.now(), by: alice.uid });
      await button(alice.page, "Decorate").click();
    }
    await travel(alice.page, "room");
    // On Alice's desktop and on Bob's phone: tap my Desk, pick the snowman, and both see it there.
    const desks = (page) => page.locator('.scene .decor-desk[data-kind="desk-snowman"]');
    const putUp = async (p) => {
      await p.page.locator('[data-mark="desk"]').click();
      await button(p.page, "Tiny snowman").click();
      await until(async () => (await db.get(`rooms/${p.id}/deskDecor/${p.uid}`)) === "desk-snowman", `${p.name}'s Desk wasn't saved`);
      await button(p.page, "Done").click();
    };
    await putUp(alice);
    await until(async () => (await desks(bob.page).count()) === 1, "Bob doesn't see Alice's snowman");
    await tab(bob.page, "Timer");
    await button(bob.page, "Decorate").click();
    await putUp(bob);
    await until(async () => (await desks(alice.page).count()) === 2 && (await desks(bob.page).count()) === 2, "both Desks don't show a snowman");
    // Taking it down leaves the Room its piece.
    await button(alice.page, "Decorate").click();
    await alice.page.locator('[data-mark="desk"]').click();
    await button(alice.page, "Take down").click();
    await until(async () => (await desks(bob.page).count()) === 1, "Alice's snowman is still up");
    assert(await db.get(`rooms/${alice.id}/decorations/desk-snowman`), "taking it down lost the piece");
  },

  async "old-room"(t) {
    // Sign both in first, for their uids.
    const people = {};
    for (const [who, size, name] of [["alice", "desktop", t.a], ["bob", "phone", t.b]]) {
      const context = await t.context(size);
      const page = await t.page(context, who);
      await page.goto(`${base}?as=${name}`);
      await seen(page.getByRole("heading", { name: "Your Rooms" }), "signed in");
      const display = name[0].toUpperCase() + name.slice(1);
      const uid = await until(async () => Object.entries(await db.get("profiles")).find(([, p]) => p.name === display)?.[0], "no profile");
      people[who] = { page, uid, name: display };
    }
    const { alice, bob } = people;
    const now = Date.now(), tag = t.a.slice(5), id = `old-${tag}`, joinKey = `old${tag}${now}`, pair = [alice.uid, bob.uid].sort().join("_");
    // As v0.3.1 stored a Room: no welcome basket and no Together totals.
    await db.put(`rooms/${id}`, {
      meta: { name: `Check old ${tag}`, createdAt: now - 3 * 86_400_000, joinKey, theme: "office", tz: "UTC" },
      desks: { 0: alice.uid, 1: bob.uid },
      members: { [alice.uid]: { desk: "0", joinedAt: now - 3 * 86_400_000, joinKey }, [bob.uid]: { desk: "1", joinedAt: now - 2 * 86_400_000, joinKey } },
      mugs: { [alice.uid]: { level: 3, refilledAt: now, drink: "tea" }, [bob.uid]: { level: 8, refilledAt: now, drink: "coffee" } },
      bottles: { [alice.uid]: { level: 2, refilledAt: now } },
      timers: { [alice.uid]: { phase: "none", focusMin: 50, breakMin: 10 } },
      focusTotal: 1234,
      pantry: { [`${id}-item`]: { kind: "carrot", by: bob.uid, at: now - 3_600_000 } },
    });
    await db.put(`pairChats/${id}/${pair}`, { seq: 1, messages: { 0: { from: bob.uid, text: "kept from before", at: now - 3_600_000 } } });
    await db.put(`joinKeys/${joinKey}`, id);
    for (const p of [alice, bob]) await db.put(`profiles/${p.uid}/rooms/${id}`, true);
    for (const p of [alice, bob]) {
      p.id = id;
      await p.page.goto(`${base}?as=${p === alice ? t.a : t.b}#/r/${id}`);
      // A week-old Member is no newcomer, so no welcome.
      await seen(p.page.getByRole("heading", { name: `Check old ${tag}` }), "the Room's name");
      await tab(p.page, "Timer");
    }
    await until(async () => (await alice.page.getByRole("spinbutton", { name: "Focus minutes", includeHidden: true }).inputValue()) === "50", "Alice's 50 minute Focus Length is gone");
    await tab(alice.page, "Chat");
    await seen(alice.page.getByText("kept from before"), "the old chat message");
    await tab(alice.page, "Timer");
    await travel(alice.page, "garden");
    await use(alice.page, "pantry");
    await seen(alice.page.getByRole("group", { name: "Pantry items" }).getByText(/carrot/i), "the old carrot", 15_000);
  },
};

async function up() {
  const ok = (u) => fetch(u, { signal: AbortSignal.timeout(5000) }).then(() => true, () => false);
  return (await Promise.all([ok(base), ok(`${DB}/.json?ns=${NS}&shallow=true`), ok(`http://${url.hostname}:9099/`)])).every(Boolean);
}

const unknown = wanted.filter((n) => !CHECKS[n]);
if (unknown.length) {
  console.error(`FAIL  no check ${unknown.join(", ")}. Checks: ${Object.keys(CHECKS).join(", ")}`);
  process.exit(1);
}
if (!(await up())) {
  console.error(`FAIL  no dev server with emulators at ${base}. Start one with: npm run dev:emu`);
  process.exit(1);
}

const started = Date.now();
const names = wanted.length ? wanted : Object.keys(CHECKS);
const browser = await launch();
let failed = 0;
try {
  for (const name of names) {
    const t = stage(browser, name);
    const from = Date.now();
    let why;
    try {
      await CHECKS[name](t);
    } catch (e) {
      why = e.message.split("\n").slice(0, 3).join(" ").slice(0, 400);
    }
    if (t.problems.length) why = [why, ...new Set(t.problems)].filter(Boolean).join("; ");
    const took = `${((Date.now() - from) / 1000).toFixed(1)}s`;
    if (why) {
      failed++;
      console.log(`FAIL  ${name} (${took}): ${why}  [${(await t.shots()).join(" ")}]`);
    } else console.log(`PASS  ${name} (${took})`);
    await t.close();
  }
} finally {
  await browser.close();
}
console.log(`${failed ? "FAIL" : "OK"}  ${names.length - failed} of ${names.length} checks passed, ${((Date.now() - started) / 1000).toFixed(1)}s`);
process.exitCode = failed ? 1 : 0;
