import { afterEach, describe, expect, it, vi } from "vitest";
import { EASY_HINT } from "../src/garden/easy";
import { canUse, allThings } from "../src/things";
import { glowing, glowOn, setGlow } from "../src/things-look";

const store = () => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
  vi.stubGlobal("addEventListener", () => {});
  return data;
};
afterEach(() => vi.unstubAllGlobals());

describe("the glow switch", () => {
  it("is off by default and kept on this device", () => {
    const data = store();
    expect(glowOn()).toBe(false);
    setGlow(true);
    expect(glowOn()).toBe(true);
    expect(data.get("mitsein:glow")).toBe("1");
    setGlow(false);
    expect(glowOn()).toBe(false);
  });
  it("is off where storage is refused", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); } });
    expect(glowOn()).toBe(false);
    expect(() => setGlow(true)).not.toThrow();
  });
});

describe("what glows", () => {
  const ids = (phase: Parameters<typeof glowing>[0]) => new Set(glowing(phase));
  it("is what canUse allows, so there is no second list", () => {
    for (const phase of ["none", "break", "focus"] as const)
      expect([...ids(phase)].sort()).toEqual(allThings().filter((t) => canUse(t.when, phase) !== "no").map((t) => t.id).sort());
  });
  it("is nearly everything with no timer or on a Break, Plots and animals too", () => {
    for (const phase of ["none", "break"] as const) expect(ids(phase).size).toBe(allThings().length);
    expect(ids("none")).toContain("plot-1");
    expect(ids("break")).toContain("animal-hen-1");
  });
  it("is only the quick things in a Focus", () => {
    expect([...ids("focus")].sort()).toEqual(["radio", "refill", "sign", "water"]);
  });
  it("has no Characters: they are not things", () => {
    expect(allThings().some((t) => /character/.test(t.id))).toBe(false);
  });
});

describe("the Easy catch hint", () => {
  it("points to Accessibility in Settings", () => {
    expect(EASY_HINT).toMatch(/Accessibility in Settings/);
  });
});
