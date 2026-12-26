import { afterEach, describe, expect, it, vi } from "vitest";
import { EASY_HINT, easyMode } from "../src/easy";

afterEach(() => vi.unstubAllGlobals());

describe("Easy mode", () => {
  it("stays on for anyone who had Easy catch on", () => {
    vi.stubGlobal("localStorage", { getItem: (k: string) => (k === "mitsein:easy-catch" ? "1" : null) });
    expect(easyMode()).toBe(true);
  });
  it("is named in the hint after a lost fish", () => {
    expect(EASY_HINT).toMatch(/Easy mode, under Accessibility in Settings/);
  });
});
