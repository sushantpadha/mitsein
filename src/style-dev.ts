// Dev-only style toggles for the Layout Editor (`?edit`): font, panel material and night palette, so the
// human can compare them live. Remembered in localStorage. Imported only behind `import.meta.env.DEV`,
// so production builds carry none of it, its CSS or its fonts.
import "./style-dev.css";
import { h } from "./dom";
import { lightPhase } from "./lighting";
import { applyLighting, palettes, type Roles } from "./theme";

const KEY = "mitsein.style";
const OPTIONS = {
  font: { monogram: "Monogram", m6x11: "m6x11", departure: "Departure Mono" },
  material: { notes: "Paper notes + wooden top bar", wood: "All wood and paper", paper: "All paper notes" },
  night: { plum: "Plum-brown and amber", navy: "Current navy" },
} as const;
type Style = { [K in keyof typeof OPTIONS]: keyof (typeof OPTIONS)[K] };
const DEFAULT: Style = { font: "monogram", material: "notes", night: "plum" };

const PLUM = palettes.night;
/** The old navy chrome, kept to compare against. Not from Resurrect 64, on purpose. */
const NAVY: Roles = {
  ...palettes.night,
  bg: "#1d1a2b", paper: "#2b2640", paperHi: "#3a3354", paperLo: "#1d1a2b", ink: "#f3e9d2", inkSoft: "#a69fbd",
  frame: "#f3e9d2", wood: "#3a3354", woodHi: "#4a4268", woodLo: "#2b2640", onDark: "#f3e9d2", sticker: "#f3e9d2", accent: "#ffd34d",
};

function load(): Style {
  try {
    return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { ...DEFAULT };
  }
}

function apply(s: Style) {
  const root = document.documentElement;
  root.dataset.font = s.font;
  root.dataset.material = s.material;
  palettes.night = s.night === "navy" ? NAVY : PLUM;
  applyLighting(lightPhase(new Date()));
}

export const applyStoredStyle = () => apply(load());

/** The Layout Editor's "Style" section: one select per toggle. */
export function styleSection() {
  const s = load();
  const select = <K extends keyof Style>(k: K, label: string) => {
    const el = h("select", { "aria-label": label }, ...Object.entries(OPTIONS[k]).map(([v, text]) => h("option", { value: v, selected: s[k] === v }, text)));
    el.addEventListener("change", () => {
      s[k] = el.value as Style[K];
      try {
        localStorage.setItem(KEY, JSON.stringify(s));
      } catch {}
      apply(s);
    });
    return h("label", { style: { display: "block" } }, `${label} `, el);
  };
  return h(
    "div",
    { class: "style-toggles", style: { marginTop: "8px", borderTop: "1px solid #fff4", paddingTop: "4px" } },
    h("strong", {}, "Style"),
    select("font", "Font"),
    select("material", "Panels"),
    select("night", "Night"),
  );
}
