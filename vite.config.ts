import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  // The page policy in index.html names production hosts only; the dev server's emulators are on any host, over http.
  plugins: [{ name: "no-csp-in-dev", apply: "serve", transformIndexHtml: (html) => html.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/, "") }],
  base: "./",
  build: { rolldownOptions: { input: ["index.html", "changelog.html"] } },
  test: { exclude: [...configDefaults.exclude, ".claude/**"], testTimeout: 15000, hookTimeout: 15000, fileParallelism: false },
});
