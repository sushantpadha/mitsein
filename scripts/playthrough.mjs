#!/usr/bin/env node
// Plays a few journeys in the real UI, Alice on a desktop and Bob on a phone, and prints PASS or FAIL, one line each.
// `npm run play -- details <name>` prints what a failed one showed. `npm run play -- <name>...` runs only those. For people to look at,
// `--page` also writes both screens at each step to playthrough-out/index.html, and `--video` records them too. It
// starts its own emulators and dev server on free ports, so it runs beside `dev:emu`. The playthroughs, and how to add
// one, are in playthroughs.mjs.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer as netServer } from "node:net";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import playthroughs from "./playthroughs.mjs";
import { launch } from "./browser.mjs";
import { report } from "./playthrough-report.mjs";
import { button, db, inRoom, roomIdOf, settle, SIZES, sleep, until, useDatabase } from "./two-people.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const OUT = join(root, "playthrough-out");
if (process.argv[2] === "details") {
  console.log(readFileSync(join(OUT, `${process.argv[3]}.txt`), "utf8"));
  process.exit(0);
}
const video = process.argv.includes("--video");
const page = video || process.argv.includes("--page");
const wanted = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const names = wanted.length ? wanted : Object.keys(playthroughs);
const unknown = names.filter((n) => !playthroughs[n]);
if (unknown.length) {
  console.error(`FAIL  no playthrough ${unknown.join(", ")}. There are: ${Object.keys(playthroughs).join(", ")}`);
  process.exit(1);
}

const freePorts = async (n) => {
  const servers = await Promise.all(Array.from({ length: n }, () => new Promise((resolve) => { const s = netServer().listen(0, "127.0.0.1", () => resolve(s)); })));
  const ports = servers.map((s) => s.address().port);
  for (const s of servers) s.close();
  return ports;
};

/** Starts emulators of its own and runs this script again inside them; they stop when it does. */
async function withEmulators() {
  const [auth, database, hub, logging] = await freePorts(4);
  // Beside database.rules.json, which its path is relative to.
  const config = join(root, `.playthrough-${process.pid}.firebase.json`);
  writeFileSync(config, JSON.stringify({
    database: { rules: "database.rules.json" },
    emulators: { auth: { port: auth }, database: { port: database }, hub: { port: hub }, logging: { port: logging }, ui: { enabled: false }, singleProjectMode: true },
  }));
  // Ctrl-C reaches the emulators too; stay to delete the config once they have stopped.
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {});
  const inner = [process.execPath, fileURLToPath(import.meta.url), ...process.argv.slice(2)].map((a) => `"${a}"`).join(" ");
  const child = spawn("firebase", ["--config", config, "emulators:exec", "--project", "demo-mitsein", "--only", "auth,database", "--log-verbosity", "QUIET", inner], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, PATH: `${join(root, "node_modules/.bin")}${delimiter}${process.env.PATH}`, VITE_AUTH_PORT: String(auth), VITE_DB_PORT: String(database), PLAYTHROUGH_EMULATORS: "1" },
  });
  const code = await new Promise((resolve) => child.on("close", resolve).on("error", (e) => (console.error(`FAIL  ${e.message}`), resolve(1))));
  rmSync(config, { force: true });
  process.exitCode = code ?? 1;
}

/** A time zone where it is now about 14:00, so that every run has the same daylight. The date stays today's. */
function afternoon() {
  let ahead = 14 - new Date().getUTCHours();
  if (ahead < -9) ahead += 24;
  // Etc/GMT signs are backwards: Etc/GMT-3 is three hours ahead of UTC.
  return `Etc/GMT${ahead > 0 ? "-" : "+"}${Math.abs(ahead)}`;
}

/** Runs in the page: the same seed gives the same random numbers, and so the same Room ids and choices. */
function seedRandom(seed) {
  let a = 2166136261;
  for (const c of seed) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  Math.random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  crypto.getRandomValues = (array) => {
    const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    return array;
  };
}

async function play(browser, base, name, timezoneId) {
  const { title, run } = playthroughs[name];
  const dir = join(OUT, name);
  if (page) mkdirSync(dir, { recursive: true });
  const result = { name, title, steps: [] };
  let onScreen = "";
  const problems = [];
  const open = async (who, size) => {
    const context = await browser.newContext({ ...SIZES[size], timezoneId, locale: "en-GB", ...(video ? { recordVideo: { dir, size: SIZES[size].viewport } } : {}) });
    context.setDefaultTimeout(10_000);
    await context.addInitScript(seedRandom, `${name}/${who}`);
    const page = await context.newPage();
    page.on("console", (m) => m.type() === "error" && problems.push(`${who} console error: ${m.text().slice(0, 200)}`));
    page.on("pageerror", (e) => problems.push(`${who} uncaught: ${e.message.slice(0, 200)}`));
    return { context, page, size };
  };
  // Both at the start, so that the two videos run on one time.
  const screens = [await open("alice", "desktop"), await open("bob", "phone")];
  const [desktop, phone] = screens;

  const shoot = async (step, label) => {
    // Let walks, popups and fades finish.
    await sleep(1500);
    for (const { page, size } of screens) {
      if (page.url() === "about:blank") continue;
      const file = `${label}-${size}.png`;
      await page.screenshot({ path: join(dir, file) });
      step[size] = `${name}/${file}`;
    }
  };
  const step = async (what, f) => {
    const s = { name: what };
    result.steps.push(s);
    await f();
    if (page) await shoot(s, String(result.steps.length));
  };

  const alice = async ({ welcome = true } = {}) => {
    const { page } = desktop;
    await page.goto(`${base}?as=alice`);
    await page.getByRole("textbox", { name: "Room name" }).fill("Study corner");
    await button(page, "Create").click();
    const link = await page.getByRole("textbox", { name: "Invite link" }).inputValue();
    await page.getByRole("link", { name: "Enter Room" }).click();
    await inRoom(page);
    if (welcome) await settle(page);
    const id = roomIdOf(page);
    const uid = Object.values((await db.get(`rooms/${id}/desks`)) ?? {})[0];
    return { page, link, id, uid, name: "Alice" };
  };
  const bob = async (a) => {
    const { page } = phone;
    await page.goto(`${base}?as=bob${new URL(a.link).hash}`);
    await inRoom(page);
    await settle(page);
    const uid = await until(async () => Object.values(await db.get(`rooms/${a.id}/desks`)).find((u) => u !== a.uid), "Bob has no Desk");
    return { page, id: a.id, uid, name: "Bob" };
  };

  // A third person, for what takes three. Their screen is not photographed or recorded.
  let third;
  const carol = async (a) => {
    third = await browser.newContext({ ...SIZES.phone, timezoneId, locale: "en-GB" });
    third.setDefaultTimeout(10_000);
    const page = await third.newPage();
    page.on("console", (m) => m.type() === "error" && !m.text().includes("permission_denied") && problems.push(`carol console error: ${m.text().slice(0, 200)}`));
    page.on("pageerror", (e) => problems.push(`carol uncaught: ${e.message.slice(0, 200)}`));
    await page.goto(`${base}?as=carol${new URL(a.link).hash}`);
    await inRoom(page);
    await settle(page);
    return { page, id: a.id, name: "Carol" };
  };
  try {
    await run({ step, alice, bob, carol });
  } catch (e) {
    result.error = e.message.split("\n").slice(0, 3).join(" ").slice(0, 400);
    result.error = `in step "${result.steps.at(-1)?.name ?? "setup"}": ${result.error}`;
    for (const { page: p, size } of screens) {
      const text = await p.locator("body").ariaSnapshot().catch(() => "(nothing)");
      onScreen += `\n--- ${size}\n${text}`;
    }
    if (page) {
      const last = { name: "Where it stopped" };
      result.steps.push(last);
      await shoot(last, "stopped").catch(() => {});
    }
  }
  if (problems.length) result.error = [result.error, ...new Set(problems)].filter(Boolean).join("\n");
  // Together, so that the two videos end at one time, which is what the page lines them up by.
  await Promise.all([...screens.map((s) => s.context.close()), third?.close()]);
  if (video) {
    for (const { page, size } of screens) {
      await page.video().saveAs(join(dir, `${size}.webm`));
      await page.video().delete();
      (result.videos ??= {})[size] = `${name}/${size}.webm`;
    }
  }
  result.onScreen = onScreen;
  return result;
}

async function playAll() {
  const { createServer } = await import("vite");
  const host = "127.0.0.1";
  const database = `http://${host}:${process.env.VITE_DB_PORT}`;
  useDatabase(database);
  rmSync(OUT, { recursive: true, force: true });
  const scratch = mkdtempSync(join(tmpdir(), "mitsein-playthrough-"));
  const [port] = await freePorts(1);
  let server, browser;
  const results = [];
  try {
    // Its own cache, so it runs beside `dev:emu` (the API takes no one-server lock).
    server = await createServer({
      root,
      cacheDir: scratch,
      logLevel: "error",
      server: { host, port, strictPort: true, hmr: false, watch: null, forwardConsole: false, fs: { allow: [root, realpathSync(join(root, "node_modules"))] } },
      optimizeDeps: { include: ["firebase/app", "firebase/auth", "firebase/database"] },
    });
    await server.listen();
    browser = await launch();
    const timezoneId = afternoon();
    for (const name of names) {
      // Nobody and nothing left from the one before.
      for (const u of [`${database}/.json?ns=demo-mitsein-default-rtdb`, `http://${host}:${process.env.VITE_AUTH_PORT}/emulator/v1/projects/demo-mitsein/accounts`]) {
        const r = await fetch(u, { method: "DELETE", headers: { Authorization: "Bearer owner" } });
        if (!r.ok) throw new Error(`emptying the emulators: ${r.status}`);
      }
      const from = Date.now();
      const result = await play(browser, `http://${host}:${port}/`, name, timezoneId);
      results.push(result);
      const took = `${((Date.now() - from) / 1000).toFixed(1)}s`;
      if (result.error) {
        mkdirSync(OUT, { recursive: true });
        writeFileSync(join(OUT, `${name}.txt`), `${result.error}${result.onScreen}\n`);
        console.log(`FAIL  ${name} (${took}): ${result.error.split("\n")[0].slice(0, 200)}`);
      }
    }
  } finally {
    await browser?.close();
    await server?.close();
    rmSync(scratch, { recursive: true, force: true });
    if (page && results.length) writeFileSync(join(OUT, "index.html"), report(results));
  }
  const failed = results.filter((r) => r.error).length;
  console.log(`${failed ? "FAIL" : "OK"}  ${results.length - failed} of ${results.length} playthroughs passed.${page ? ` Open ${join(OUT, "index.html")}` : ""}`);
  process.exitCode = failed ? 1 : 0;
}

await (process.env.PLAYTHROUGH_EMULATORS ? playAll() : withEmulators());
