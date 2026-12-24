import { afterEach, describe, expect, it, vi } from "vitest";
import { fontSizes, loadLook, lookVars, panelThemes, themeVars, variantFor, type PanelTheme } from "../src/theme";

// Resurrect 64 by Kerrie Lake, as listed on https://lospec.com/palette-list/resurrect-64
const R64 = new Set(
  ("2e222f 3e3546 625565 966c6c ab947a 694f62 7f708a 9babb2 c7dcd0 ffffff 6e2727 b33831 ea4f36 f57d4a ae2334 e83b3b " +
    "fb6b1d f79617 f9c22b 7a3045 9e4539 cd683d e6904e fbb954 4c3e24 676633 a2a947 d5e04b fbff86 165a4c 239063 1ebc73 " +
    "91db69 cddf6c 313638 374e4a 547e64 92a984 b2ba90 0b5e65 0b8a8f 0eaf9b 30e1b9 8ff8e2 323353 484a77 4d65b4 4d9be6 " +
    "8fd3ff 45293f 6b3e75 905ea9 a884f3 eaaded 753c54 a24b6f cf657f ed8099 831c5d c32454 f04f78 f68181 fca790 fdcbb0")
    .split(" ")
    .map((c) => `#${c}`),
);
/** The default look's own paper, ink and backdrop. */
const OWN = new Set("4b3a4c fff3e2 ecc9a8 5c4354 b04a22 1d1823 2f2838 4a3f55 211b29 dcc3b4 15111a".split(" ").map((c) => `#${c}`));
const colours = (s: string) => s.toLowerCase().match(/#[0-9a-f]{6}/g) ?? [];

describe("themeVars", () => {
  for (const v of ["day", "night"] as const)
    for (const t of Object.keys(panelThemes) as PanelTheme[])
      it(`draws every ${v} colour of the ${t} panels, frames included, from Resurrect 64 or the look's own few`, () => {
        const all = Object.values(themeVars(v, t)).flatMap((s) => colours(decodeURIComponent(s)));
        expect(all.length).toBeGreaterThan(20);
        expect(all.filter((c) => !R64.has(c) && !OWN.has(c))).toEqual([]);
      });
  it("gives each panel theme its own paper", () => {
    expect(new Set(Object.keys(panelThemes).map((t) => themeVars("day", t as PanelTheme)["--paper"])).size).toBe(3);
  });
  for (const v of ["day", "night"] as const) {
    it(`draws every ${v} colour, frames included, from Resurrect 64 or the look's own few`, () => {
      const all = Object.values(themeVars(v)).flatMap((s) => colours(decodeURIComponent(s)));
      expect(all.length).toBeGreaterThan(20);
      expect(all.filter((c) => !R64.has(c) && !OWN.has(c))).toEqual([]);
    });
    it(`gives the four ${v} Members colours distinct from each other and from Focus, Break and Offline`, () => {
      const t = themeVars(v);
      const members = [0, 1, 2, 3].map((i) => t[`--m${i}`]);
      expect(new Set([...members, t["--focus"], t["--break"], t["--offline"]]).size).toBe(7);
    });
  }
  it("swaps cream paper and brown ink for plum-brown paper at night", () => {
    expect(themeVars("day")["--paper"]).toBe("#fff3e2");
    expect(themeVars("night")["--paper"]).toBe("#2f2838");
  });
  it("keeps text easy to read: 7:1 on the default paper, soft text too, and 4.5:1 on the other panels", () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    for (const v of ["day", "night"] as const)
      for (const t of Object.keys(panelThemes) as PanelTheme[]) {
        const c = themeVars(v, t);
        for (const ink of ["--ink", "--ink-soft"]) expect(ratio(c[ink], c["--paper"]), `${v} ${t} ${ink}`).toBeGreaterThan(t === "notes" ? 7 : 4.5);
      }
  });
});

describe("variantFor", () => {
  it("is day at dawn and day, night at dusk and night", () => {
    expect(variantFor("dawn")).toBe("day");
    expect(variantFor("day")).toBe("day");
    expect(variantFor("dusk")).toBe("night");
    expect(variantFor("night")).toBe("night");
  });
});

describe("fontSizes", () => {
  it("offers each pixel font only at whole multiples of its own grid", () => {
    expect(fontSizes("m6x11")).toEqual([16]);
    expect(fontSizes("monogram")).toEqual([16]);
    expect(fontSizes("departure")).toEqual([11, 22]);
  });
});

describe("lookVars", () => {
  it("sets the font at the chosen size, with the large size at twice that", () => {
    const v = lookVars({ font: "departure", size: 22, panels: "notes" });
    expect(v["--fs"]).toBe("22px");
    expect(v["--fs-2"]).toBe("44px");
    expect(lookVars({ font: "m6x11", size: 16, panels: "notes" })["--ls"]).toBe("1px");
    expect(v["--font"]).toContain("Departure Mono");
  });
  it("falls back to an offered size when the saved one is off the font's grid or no longer offered", () => {
    expect(lookVars({ font: "m6x11", size: 22, panels: "notes" })["--fs"]).toBe("16px");
    expect(lookVars({ font: "monogram", size: 32, panels: "notes" })["--fs"]).toBe("16px");
    expect(lookVars({ font: "departure", size: 33, panels: "notes" })["--fs"]).toBe("22px");
    expect(lookVars({ font: "departure", size: 8, panels: "notes" })["--fs"]).toBe("11px");
  });
});

describe("loadLook", () => {
  afterEach(() => vi.unstubAllGlobals());
  const saved = (look: object) => vi.stubGlobal("localStorage", { getItem: () => JSON.stringify(look) });

  it("gives an offered size for a saved one that is no longer offered, so Appearance shows it pressed", () => {
    saved({ font: "monogram", size: 24, panels: "stone" });
    expect(loadLook()).toEqual({ font: "monogram", size: 16, panels: "stone" });
    saved({ font: "m6x11", size: 32 });
    expect(loadLook().size).toBe(16);
  });
  it("gives the default font for a saved one that is gone (Press Start 2P), and keeps the panels", () => {
    saved({ font: "press-start", size: 16, panels: "stone" });
    expect(loadLook()).toEqual({ font: "m6x11", size: 16, panels: "stone" });
  });
});
