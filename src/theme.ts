// The chrome's colours by role, one list per variant, and the pixel frames drawn from them.
// Colours come from Resurrect 64 (Kerrie Lake, lospec.com/palette-list/resurrect-64), but for the paper, ink and backdrop of
// the default look: Resurrect has no cream, and text needs the contrast (at least 7:1, checked in test/theme.test.ts).
// The CSS reads only these roles, so a theme is one list.
import type { LightPhase } from "./lighting";

export type Variant = "day" | "night";

/** Day at dawn and day, night at dusk and night: the chrome follows the Room's Lighting. */
export const variantFor = (phase: LightPhase): Variant => (phase === "dawn" || phase === "day" ? "day" : "night");

export interface Roles {
  /** Behind the Room and the panels. */
  bg: string;
  paper: string;
  /** Inputs and hovered buttons. */
  paperHi: string;
  /** Paper's shadow edge, unselected tabs. */
  paperLo: string;
  ink: string;
  inkSoft: string;
  /** Outlines. */
  frame: string;
  wood: string;
  woodHi: string;
  woodLo: string;
  /** Text on wood and on `bg`. */
  onDark: string;
  /** A sticker's die-cut edge. */
  sticker: string;
  /** Selection and focus rings. Day: rust; night: the amber lamp. */
  accent: string;
  focus: string;
  break: string;
  offline: string;
  /** One colour per Desk slot: chip, chat and sent Actions. */
  members: [string, string, string, string];
}

export const palettes: Record<Variant, Roles> = {
  day: {
    bg: "#4b3a4c", paper: "#fff3e2", paperHi: "#ffffff", paperLo: "#ecc9a8", ink: "#2e222f", inkSoft: "#5c4354",
    frame: "#2e222f", wood: "#9e4539", woodHi: "#cd683d", woodLo: "#6e2727", onDark: "#fff3e2", sticker: "#ffffff",
    accent: "#b04a22", focus: "#f79617", break: "#239063", offline: "#cf657f",
    members: ["#4d65b4", "#0b8a8f", "#905ea9", "#676633"],
  },
  night: {
    bg: "#1d1823", paper: "#2f2838", paperHi: "#4a3f55", paperLo: "#211b29", ink: "#fff3e2", inkSoft: "#dcc3b4",
    frame: "#15111a", wood: "#6e2727", woodHi: "#9e4539", woodLo: "#45293f", onDark: "#fff3e2", sticker: "#fff3e2",
    accent: "#fbb954", focus: "#f79617", break: "#1ebc73", offline: "#f68181",
    members: ["#4d9be6", "#0eaf9b", "#a884f3", "#a2a947"],
  },
};

/** A pixel-art image as a CSS url(): one row string per pixel row, one key letter per pixel, "." clear. */
function pixels(rows: string[], key: Record<string, string>): string {
  const rects: string[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      let end = x;
      while (row[end + 1] === row[x]) end++;
      if (row[x] !== ".") rects.push(`<rect x="${x}" y="${y}" width="${end - x + 1}" height="1" fill="${key[row[x]]}"/>`);
      x = end + 1;
    }
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${rows[0].length}" height="${rows.length}" shape-rendering="crispEdges">${rects.join("")}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

// Frames are 9-slices drawn at 2 css px per pixel: corners 3 px (the button's bottom 4, the wood panel's 4).
// O outline, H highlight, B body, S shade, P paper, W/w/L wood ramp.
const NOTE = [".OOOOO.", "OHHHHHO", "OHBBBSO", "OHBBBSO", "OHBBBSO", "OSSSSSO", ".OOOOO."];
const BUTTON = [".OOOOOOO.", "OHHHHHHHO", "OBBBBBBBO", "OBBBBBBBO", "OBBBBBBBO", "OSSSSSSSO", ".OOOOOOO.", ".OOOOOOO."];
/** Pressed: a pixel lower, the depth gone, shade on top. Same size, so nothing around it moves. */
const BUTTON_DOWN = [".........", ".OOOOOOO.", "OSSSSSSSO", "OBBBBBBBO", "OBBBBBBBO", "OBBBBBBBO", "OBBBBBBBO", ".OOOOOOO."];
const INSET = [".OOOOO.", "OSSSSSO", "OSBBBBO", "OSBBBBO", "OSBBBBO", "OBBBBBO", ".OOOOO."];
const WOOD_PANEL = [".OOOOOOO.", "OWWWWWWWO", "OWwwwwwLO", "OWwOOOwLO", "OWwOPOwLO", "OWwOOOwLO", "OWwwwwwLO", "OLLLLLLLO", ".OOOOOOO."];
// Stone: square corners and a bevel, light on the top and left, dark on the bottom and right.
const STONE = ["OOOOOOO", "OHHHHBO", "OHBBBSO", "OHBBBSO", "OHBBBSO", "OBSSSSO", "OOOOOOO"];
const STONE_BUTTON = ["OOOOOOOOO", "OHHHHHHHO", "OHBBBBBSO", "OHBBBBBSO", "OHBBBBBSO", "OSSSSSSSO", "OOOOOOOOO", "OOOOOOOOO"];
const STONE_DOWN = [".........", "OOOOOOOOO", "OSSSSSSSO", "OSBBBBBHO", "OSBBBBBHO", "OSBBBBBHO", "OSBBBBBHO", "OOOOOOOOO"];
const STONE_INSET = ["OOOOOOO", "OSSSSSO", "OSBBBBO", "OSBBBBO", "OSBBBBO", "OBBBBBO", "OOOOOOO"];

export type PanelTheme = "notes" | "stardew" | "stone";
/** Panel looks, each a change to the role list and the frame shapes. Notes is the default. */
export const panelThemes: Record<PanelTheme, { label: string; day: Partial<Roles>; night: Partial<Roles>; shape: "notes" | "wood" | "stone" }> = {
  notes: { label: "Paper notes", day: {}, night: {}, shape: "notes" },
  stardew: {
    label: "Farmhouse wood",
    shape: "wood",
    day: { paper: "#fbb954", paperHi: "#fdcbb0", paperLo: "#e6904e", inkSoft: "#7a3045", frame: "#6e2727", wood: "#cd683d", woodHi: "#e6904e", woodLo: "#9e4539" },
    night: { paper: "#45293f", paperHi: "#694f62", paperLo: "#2e222f", wood: "#9e4539", woodHi: "#cd683d", woodLo: "#6e2727" },
  },
  stone: {
    label: "Stone blocks",
    shape: "stone",
    day: { bg: "#313638", paper: "#9babb2", paperHi: "#c7dcd0", paperLo: "#7f708a", ink: "#2e222f", inkSoft: "#3e3546", frame: "#2e222f", wood: "#625565", woodHi: "#7f708a", woodLo: "#3e3546", onDark: "#ffffff", accent: "#4d9be6" },
    night: { bg: "#2e222f", paper: "#625565", paperHi: "#7f708a", paperLo: "#3e3546", ink: "#ffffff", inkSoft: "#c7dcd0", frame: "#2e222f", wood: "#3e3546", woodHi: "#625565", woodLo: "#2e222f", onDark: "#ffffff", accent: "#4d9be6" },
  },
};

export function themeVars(v: Variant, panels: PanelTheme = "notes"): Record<string, string> {
  const t = panelThemes[panels];
  const r: Roles = { ...palettes[v], ...t[v] };
  const stone = t.shape === "stone";
  const note = (B: string, H: string, S: string) => pixels(stone ? STONE : NOTE, { O: r.frame, H, B, S });
  const button = (rows: string[], B: string, H: string, S: string) => pixels(rows, { O: r.frame, H, B, S });
  const [up, down] = stone ? [STONE_BUTTON, STONE_DOWN] : [BUTTON, BUTTON_DOWN];
  const woodPanel = pixels(WOOD_PANEL, { O: r.frame, W: r.woodHi, w: r.wood, L: r.woodLo, P: r.paper });
  return {
    "--bg": r.bg, "--paper": r.paper, "--paper-hi": r.paperHi, "--paper-lo": r.paperLo, "--ink": r.ink, "--ink-soft": r.inkSoft,
    "--frame": r.frame, "--wood": r.wood, "--wood-hi": r.woodHi, "--wood-lo": r.woodLo, "--on-dark": r.onDark, "--sticker": r.sticker,
    "--accent": r.accent, "--focus": r.focus, "--break": r.break, "--offline": r.offline,
    ...Object.fromEntries(r.members.map((c, i) => [`--m${i}`, c])),
    // Panels: the paper note, or the wood panel with its paper inset (4 px corners).
    "--pf-panel": t.shape === "wood" ? woodPanel : note(r.paper, r.paperHi, r.paperLo),
    "--panel-slice": t.shape === "wood" ? "4" : "3",
    "--pf-wood": note(r.wood, r.woodHi, r.woodLo),
    "--pf-inset": pixels(stone ? STONE_INSET : INSET, { O: r.frame, S: r.paperLo, B: r.paperHi }),
    "--pf-btn": button(up, r.paper, r.paperHi, r.paperLo),
    "--pf-btn-hover": button(up, r.paperHi, r.paperHi, r.paper),
    "--pf-btn-down": button(down, r.paperLo, r.paperHi, r.inkSoft),
    "--pf-btn-ink": button(up, r.ink, r.inkSoft, r.frame),
    "--pf-btn-ink-down": button(down, r.ink, r.inkSoft, r.frame),
  };
}

export type FontId = "m6x11" | "monogram" | "departure";
/** Interface fonts. `unit` is the size that draws one font pixel per css px; `lh` the line height and `ls` the letter spacing at that size. */
export const fonts: Record<FontId, { label: string; family: string; unit: number; lh: number; ls: number }> = {
  m6x11: { label: "m6x11", family: `"m6x11"`, unit: 16, lh: 20, ls: 1 },
  monogram: { label: "Monogram", family: `"Monogram"`, unit: 16, lh: 18, ls: 0 },
  departure: { label: "Departure Mono", family: `"Departure Mono"`, unit: 11, lh: 16, ls: 0 },
};
/** The sizes a font stays crisp at: whole multiples of its grid, from 11 px up to (not including) 24. */
export const fontSizes = (f: FontId) => [1, 2].map((k) => k * fonts[f].unit).filter((px) => px >= 11 && px < 24);
/** `size` if the font offers it, else the largest offered size under it, else the smallest. */
const fitSize = (f: FontId, size: number) => fontSizes(f).filter((px) => px <= size).pop() ?? fontSizes(f)[0];

export const TEXT_SCALES = [
  { id: 0.9, label: "Small" },
  { id: 1, label: "Normal" },
  { id: 1.15, label: "Large" },
] as const;

export interface Look {
  font: FontId;
  /** In css px; one of `fontSizes(font)`. */
  size: number;
  panels: PanelTheme;
  /** Multiplier for readable text size options (#181). */
  textScale?: number;
}
export const DEFAULT_LOOK: Look = { font: "m6x11", size: 16, panels: "notes" };

/** The CSS variables for a Look's type. A size the font doesn't offer falls back to one it does. */
export function lookVars(l: Look): Record<string, string> {
  const f = fonts[l.font];
  const scale = typeof l.textScale === "number" && l.textScale >= 0.8 && l.textScale <= 1.3 ? l.textScale : 1;
  const size = Math.round(fitSize(l.font, l.size) * scale);
  return { "--font": `${f.family}, ui-monospace, monospace`, "--fs": `${size}px`, "--fs-2": `${size * 2}px`, "--lh": `${(f.lh * size) / f.unit}px`, "--ls": `${(f.ls * size) / f.unit}px` };
}

const LOOK_KEY = "mitsein:look";
/** This device's saved Look. */
export function loadLook(): Look {
  try {
    const saved = JSON.parse(localStorage.getItem(LOOK_KEY) ?? "{}");
    const look = { ...DEFAULT_LOOK, ...saved };
    if (!(look.font in fonts)) look.font = DEFAULT_LOOK.font;
    if (!(look.panels in panelThemes)) look.panels = DEFAULT_LOOK.panels;
    look.size = fitSize(look.font, look.size);
    return look;
  } catch {
    return { ...DEFAULT_LOOK };
  }
}

/** The colour of the Member at Desk `desk`, for a `--member` property. */
export const memberColor = (desk: number) => `var(--m${((desk % 4) + 4) % 4})`;

/** `uid`'s Member colour as an inline style, or none once they have left the Room. */
export const memberStyle = (members: readonly { uid: string; desk: number }[], uid: string) => {
  const m = members.find((x) => x.uid === uid);
  return m ? `--member: ${memberColor(m.desk)}` : undefined;
};

let look = loadLook();
let variant: Variant = "day";
/** What was last written to the page: the palette list and panel theme. A change to either writes again. */
let applied: [Roles, PanelTheme] | undefined;

function write(root: HTMLElement) {
  applied = [palettes[variant], look.panels];
  root.dataset.variant = variant;
  root.dataset.panels = look.panels;
  for (const [k, val] of Object.entries({ ...themeVars(variant, look.panels), ...lookVars(look) })) root.style.setProperty(k, val);
}

/** Puts the variant for `phase` on the page. Cheap to call every second: it writes only on a change. */
export function applyLighting(phase: LightPhase, root: HTMLElement = document.documentElement) {
  variant = variantFor(phase);
  if (applied && applied[0] === palettes[variant] && applied[1] === look.panels) return;
  write(root);
}

/** Saves and shows a new Look on this device. */
export function setLook(l: Look, root: HTMLElement = document.documentElement) {
  look = { ...l, size: fitSize(l.font, l.size) };
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(look));
  } catch {}
  write(root);
}
export const currentLook = () => look;
