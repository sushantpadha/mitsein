#!/usr/bin/env node
// Loads every `?sandbox` scene, at desktop and phone size, on a dev server of its own, and fails on console
// errors and warnings, uncaught exceptions, requests to anything but that server, and whatever src/sandbox/checks.ts
// finds in the page. `npm run check:sandbox -- <scene>...` checks only those.
import { existsSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { createServer as netServer } from "node:net";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const SIZES = {
  desktop: { viewport: { width: 1440, height: 900 } },
  phone: { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true },
};
const started = Date.now();
const root = fileURLToPath(new URL("..", import.meta.url));

const freePort = () =>
  new Promise((resolve) => {
    const s = netServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

/** The browser Playwright installed, else a preinstalled Chromium, else Chrome. */
async function launch() {
  // Nothing outside this machine resolves, so a stray request can't leave it.
  const args = ["--no-proxy-server", "--autoplay-policy=no-user-gesture-required", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"];
  const preinstalled = "/opt/pw-browsers/chromium";
  const tries = [{}, ...(existsSync(preinstalled) ? [{ executablePath: preinstalled }] : []), { channel: "chrome" }];
  let failure;
  for (const t of tries) {
    try {
      return await chromium.launch({ args, ...t });
    } catch (e) {
      failure = e;
    }
  }
  throw new Error(`no Chromium (try: npx playwright-core install chromium)\n${failure.message}`);
}

/** Loads `path` in `page` and returns what's wrong with it. */
async function load(page, url) {
  const problems = [];
  const outside = (u) => /^(https?|wss?):/.test(u) && new URL(u).host !== new URL(url).host && problems.push(`request outside the sandbox: ${u.slice(0, 160)}`);
  const on = {
    console: (m) => ["error", "warning"].includes(m.type()) && problems.push(`console ${m.type()}: ${m.text().slice(0, 300)}`),
    pageerror: (e) => problems.push(`uncaught: ${e.message}`),
    crash: () => problems.push("page crashed"),
    request: (r) => outside(r.url()),
    websocket: (w) => outside(w.url()),
  };
  for (const [event, f] of Object.entries(on)) page.on(event, f);
  try {
    await page.goto(url);
    await page.waitForFunction(() => document.documentElement.dataset.sandbox, null, { timeout: 30_000 });
    // Past the Room's first one-second tick.
    await page.waitForTimeout(1300);
    problems.push(...(await page.evaluate(() => window.sandboxProblems())));
  } catch (e) {
    problems.push(e.message.split("\n")[0]);
  }
  for (const [event, f] of Object.entries(on)) page.off(event, f);
  return problems;
}

const scratch = mkdtempSync(join(tmpdir(), "mitsein-sandbox-"));
let server;
let browser;
try {
  const port = await freePort();
  // Its own cache, so it runs beside `dev:emu` (the API takes no one-server lock).
  server = await createServer({
    root,
    cacheDir: scratch,
    logLevel: "error",
    server: { host: "127.0.0.1", port, strictPort: true, hmr: false, watch: null, forwardConsole: false, fs: { allow: [root, realpathSync(join(root, "node_modules"))] } },
    optimizeDeps: { include: ["firebase/app", "firebase/auth", "firebase/database"] },
  });
  await server.listen();
  browser = await launch();
  const base = `http://127.0.0.1:${port}/`;

  const open = async (size) => {
    const context = await browser.newContext(SIZES[size]);
    // Each scene starts with nothing remembered.
    await context.addInitScript(() => localStorage.clear());
    return context.newPage();
  };

  const first = await open("desktop");
  const listed = await load(first, `${base}?sandbox`);
  const all = await first.$$eval("[data-scene]", (links) => links.map((a) => a.dataset.scene));
  await first.context().close();
  const wanted = process.argv.slice(2);
  const unknown = wanted.filter((n) => !all.includes(n));
  if (unknown.length) throw new Error(`no scene ${unknown.join(", ")}. Scenes: ${all.join(", ")}`);
  const names = wanted.length ? wanted : all;
  const failures = listed.map((p) => `scene list: ${p}`);
  if (!all.length) failures.push("no scenes listed");

  const jobs = names.flatMap((name) => Object.keys(SIZES).map((size) => ({ name, size })));
  await Promise.all(
    Array.from({ length: Math.min(2 * availableParallelism(), 8, jobs.length) }, async () => {
      const pages = {};
      for (let job; (job = jobs.shift()); ) {
        const page = (pages[job.size] ??= await open(job.size));
        const problems = await load(page, `${base}?sandbox=${job.name}`);
        failures.push(...new Set(problems.map((p) => `${job.name} (${job.size}): ${p}`)));
      }
    }),
  );

  for (const f of failures.sort()) console.log(`FAIL  ${f}`);
  console.log(`${failures.length ? "FAIL" : "OK"}  ${names.length} scenes at ${Object.keys(SIZES).join(" and ")}, ${failures.length} problems, ${((Date.now() - started) / 1000).toFixed(1)}s`);
  process.exitCode = failures.length ? 1 : 0;
} catch (e) {
  console.error(`FAIL  ${e.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await server?.close();
  rmSync(scratch, { recursive: true, force: true });
}
