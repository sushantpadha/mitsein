// The browser the check scripts drive.
import { existsSync } from "node:fs";
import { chromium } from "playwright-core";

/** The browser Playwright installed, else a preinstalled Chromium, else Chrome. */
export async function launch() {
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
