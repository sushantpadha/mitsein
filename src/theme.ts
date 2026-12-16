// The chrome's colours by role, one list per variant, and the pixel frames drawn from them.
// Every colour comes from Resurrect 64 (Kerrie Lake, lospec.com/palette-list/resurrect-64).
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
    bg: "#694f62", paper: "#fdcbb0", paperHi: "#ffffff", paperLo: "#fca790", ink: "#45293f", inkSoft: "#966c6c",
    frame: "#2e222f", wood: "#9e4539", woodHi: "#cd683d", woodLo: "#6e2727", onDark: "#fdcbb0", sticker: "#ffffff",
    accent: "#cd683d", focus: "#f79617", break: "#239063", offline: "#cf657f",
    members: ["#4d65b4", "#0b8a8f", "#905ea9", "#676633"],
  },
  night: {
    bg: "#2e222f", paper: "#3e3546", paperHi: "#625565", paperLo: "#45293f", ink: "#fdcbb0", inkSoft: "#ab947a",
    frame: "#2e222f", wood: "#6e2727", woodHi: "#9e4539", woodLo: "#45293f", onDark: "#fdcbb0", sticker: "#fdcbb0",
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

// Frames are 9-slices: corners 3 px (4 on wood panels and the button's bottom), drawn at 2 css px per pixel.
// O outline, H highlight, B body, S shade, P paper, W/w/L wood ramp.
const NOTE = [".OOOOO.", "OHHHHHO", "OHBBBSO", "OHBBBSO", "OHBBBSO", "OSSSSSO", ".OOOOO."];
const BUTTON = [".OOOOOOO.", "OHHHHHHHO", "OBBBBBBBO", "OBBBBBBBO", "OBBBBBBBO", "OSSSSSSSO", ".OOOOOOO.", ".OOOOOOO."];
/** Pressed: a pixel lower, the depth gone, shade on top. Same size, so nothing around it moves. */
const BUTTON_DOWN = [".........", ".OOOOOOO.", "OSSSSSSSO", "OBBBBBBBO", "OBBBBBBBO", "OBBBBBBBO", "OBBBBBBBO", ".OOOOOOO."];
const INSET = [".OOOOO.", "OSSSSSO", "OSBBBBO", "OSBBBBO", "OSBBBBO", "OBBBBBO", ".OOOOO."];
const WOOD_PANEL = [".OOOOOOO.", "OWWWWWWWO", "OWwwwwwLO", "OWwOOOwLO", "OWwOPOwLO", "OWwOOOwLO", "OWwwwwwLO", "OLLLLLLLO", ".OOOOOOO."];

export function themeVars(v: Variant): Record<string, string> {
  const r = palettes[v];
  const note = (B: string, H: string, S: string) => pixels(NOTE, { O: r.frame, H, B, S });
  const button = (rows: string[], B: string, H: string, S: string) => pixels(rows, { O: r.frame, H, B, S });
  return {
    "--bg": r.bg, "--paper": r.paper, "--paper-hi": r.paperHi, "--paper-lo": r.paperLo, "--ink": r.ink, "--ink-soft": r.inkSoft,
    "--frame": r.frame, "--wood": r.wood, "--wood-hi": r.woodHi, "--wood-lo": r.woodLo, "--on-dark": r.onDark, "--sticker": r.sticker,
    "--accent": r.accent, "--focus": r.focus, "--break": r.break, "--offline": r.offline,
    ...Object.fromEntries(r.members.map((c, i) => [`--m${i}`, c])),
    "--pf-note": note(r.paper, r.paperHi, r.paperLo),
    "--pf-wood": note(r.wood, r.woodHi, r.woodLo),
    "--pf-wood-panel": pixels(WOOD_PANEL, { O: r.frame, W: r.woodHi, w: r.wood, L: r.woodLo, P: r.paper }),
    "--pf-inset": pixels(INSET, { O: r.frame, S: r.paperLo, B: r.paperHi }),
    "--pf-btn": button(BUTTON, r.paper, r.paperHi, r.paperLo),
    "--pf-btn-hover": button(BUTTON, r.paperHi, r.paperHi, r.paper),
    "--pf-btn-down": button(BUTTON_DOWN, r.paperLo, r.paperHi, r.inkSoft),
    "--pf-btn-ink": button(BUTTON, r.ink, r.inkSoft, r.frame),
    "--pf-btn-ink-down": button(BUTTON_DOWN, r.ink, r.inkSoft, r.frame),
  };
}

/** The colour of the Member at Desk `desk`, for a `--member` property. */
export const memberColor = (desk: number) => `var(--m${((desk % 4) + 4) % 4})`;

/** `uid`'s Member colour as an inline style, or none once they have left the Room. */
export const memberStyle = (members: readonly { uid: string; desk: number }[], uid: string) => {
  const m = members.find((x) => x.uid === uid);
  return m ? `--member: ${memberColor(m.desk)}` : undefined;
};

/** The palette list last written to the page; a new list (or variant) writes again. */
let applied: Roles | undefined;

/** Puts the variant for `phase` on the page. Cheap to call every second: it writes only on a change. */
export function applyLighting(phase: LightPhase, root: HTMLElement = document.documentElement) {
  const v = variantFor(phase);
  if (palettes[v] === applied) return;
  applied = palettes[v];
  root.dataset.variant = v;
  for (const [k, val] of Object.entries(themeVars(v))) root.style.setProperty(k, val);
}
