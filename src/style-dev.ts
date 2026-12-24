// Dev-only style toggle for the Layout Editor (`?edit`): the night palette, so the human can compare it
// with the old navy live. Remembered in localStorage. Imported only behind `import.meta.env.DEV`, so
// production builds carry none of it. Fonts and panel themes are per-device settings in ⚙ Appearance.
import { now } from "./clock";
import { h } from "./dom";
import { lightPhase } from "./lighting";
import { applyLighting, palettes, type Roles } from "./theme";

const KEY = "mitsein.style";
const NIGHTS = { plum: "Plum-brown and amber", navy: "Current navy" } as const;
type Night = keyof typeof NIGHTS;

const PLUM = palettes.night;
/** The old navy chrome, kept to compare against. Not from Resurrect 64, on purpose. */
const NAVY: Roles = {
  ...palettes.night,
  bg: "#1d1a2b", paper: "#2b2640", paperHi: "#3a3354", paperLo: "#1d1a2b", ink: "#f3e9d2", inkSoft: "#a69fbd",
  frame: "#f3e9d2", wood: "#3a3354", woodHi: "#4a4268", woodLo: "#2b2640", onDark: "#f3e9d2", sticker: "#f3e9d2", accent: "#ffd34d",
};

function load(): Night {
  try {
    const night = JSON.parse(localStorage.getItem(KEY) ?? "{}").night;
    return night in NIGHTS ? night : "plum";
  } catch {
    return "plum";
  }
}

function apply(night: Night) {
  palettes.night = night === "navy" ? NAVY : PLUM;
  applyLighting(lightPhase(new Date(now())));
}

export const applyStoredStyle = () => apply(load());

/** The Layout Editor's "Style" section. */
export function styleSection() {
  const select = h("select", { "aria-label": "Night palette" }, ...Object.entries(NIGHTS).map(([v, text]) => h("option", { value: v, selected: load() === v }, text)));
  select.addEventListener("change", () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ night: select.value }));
    } catch {}
    apply(select.value as Night);
  });
  return h(
    "div",
    { class: "style-toggles", style: { marginTop: "8px", borderTop: "1px solid #fff4", paddingTop: "4px" } },
    h("strong", {}, "Style"),
    h("label", { style: { display: "block" } }, "Night ", select),
  );
}
