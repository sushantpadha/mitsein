import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("the service worker", () => {
  it("drops its own older caches and nothing else on the origin", async () => {
    const names = new Set(["mitsein-shell-v1", "mitsein-shell-v5", "another-app", "shell-v2"]);
    const on: Record<string, (e: unknown) => void> = {};
    const self = { addEventListener: (type: string, fn: (e: unknown) => void) => (on[type] = fn), clients: { claim: async () => {} } };
    const caches = { keys: async () => [...names], delete: async (name: string) => names.delete(name) };
    new Function("self", "caches", readFileSync("public/sw.js", "utf8"))(self, caches);
    let done: Promise<unknown> | undefined;
    on.activate({ waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
    expect([...names].sort()).toEqual(["another-app", "mitsein-shell-v5", "shell-v2"]);
  });
});
