// Dev-only World section of the Layout Editor: hold the date, season, weather and Lighting on this screen only
// (applyHolds lays them over the view). A later control is one more row in `selects`, and a field of Holds.
import { crops } from "./content/crops";
import { fish, type FishKind } from "./content/fish";
import { festivals } from "./content/festivals";
import { seasonNames, weatherNames } from "./content/weather";
// Its sliders register on import.
import "./garden/fishing";
import type { ForcedFish } from "./garden/fishing-ui";
import { PLOT_COUNT, STAGES } from "./garden/growth";
import { h } from "./dom";
import type { Holds } from "./effect-holds";

const lights = { dawn: "Dawn", day: "Day", dusk: "Dusk", night: "Night" };
const sown = { empty: "empty", ...Object.fromEntries(Object.entries(crops).flatMap(([k, c]) => STAGES.map((s) => [`${k}:${s}`, `${c.name}, ${s}`]))) };
const selects: { key: "season" | "weather" | "light" | "pantry" | "mail" | "merchant" | "festival" | `plot${number}`; label: string; options: Record<string, string> }[] = [
  { key: "season", label: "Season", options: seasonNames },
  { key: "weather", label: "Weather", options: weatherNames },
  { key: "light", label: "Lighting", options: lights },
  ...Array.from({ length: PLOT_COUNT }, (_, i) => ({ key: `plot${i}` as const, label: `Plot ${i + 1}`, options: sown })),
  { key: "pantry", label: "Pantry", options: { empty: "empty", full: "full" } },
  { key: "mail", label: "Letter", options: { coming: "on its way", arrived: "arrived" } },
  { key: "merchant", label: "Merchant", options: { visiting: "visiting", away: "away" } },
  { key: "festival", label: "Festival", options: Object.fromEntries(Object.entries(festivals).map(([season, f]) => [season, f.name])) },
];

export function worldSection(hold: (holds: Holds) => void, members: () => { uid: string; name: string }[]): HTMLElement {
  const holds: Record<string, string> = {};
  const set = (key: string, value: string) => {
    if (value) holds[key] = value;
    else delete holds[key];
    hold({ ...holds } as Holds);
  };
  const controls = selects.map(({ key, label, options }) => {
    const el = h("select", { "aria-label": `Held ${label.toLowerCase()}` }, h("option", { value: "" }, `${label}: real`), ...Object.entries(options).map(([v, text]) => h("option", { value: v }, text)));
    el.addEventListener("change", () => set(key, el.value));
    return el;
  });
  const date = h("input", { type: "date", "aria-label": "Held date" });
  date.addEventListener("change", () => set("day", /^\d{4}-/.test(date.value) ? date.value : ""));
  const birthday = h("select", { "aria-label": "Held birthday" });
  /** The Members are only known once the Room shows, and change. */
  const fill = () => {
    const was = birthday.value;
    birthday.replaceChildren(h("option", { value: "" }, "Birthday: real"), h("option", { value: "all" }, "Birthday: everyone"), ...members().map((m) => h("option", { value: m.uid }, `Birthday: ${m.name}`)));
    birthday.value = was;
  };
  fill();
  for (const event of ["pointerdown", "focus"]) birthday.addEventListener(event, fill);
  birthday.addEventListener("change", () => set("birthday", birthday.value));
  const clear = () => {
    for (const c of [...controls, date, birthday]) c.value = "";
    for (const k of Object.keys(holds)) delete holds[k];
    hold({});
  };
  // While I'm fishing: a bite at once, of the chosen fish, that nobody else sees and nothing keeps.
  const which = h("select", { "aria-label": "Forced fish" }, ...Object.entries(fish).map(([k, f]) => h("option", { value: k }, f.name)));
  const bite = h("button", { type: "button", onclick: () => dispatchEvent(new CustomEvent<ForcedFish>("mitsein:fish", { detail: { kind: which.value as FishKind } })) }, "Force a bite");
  return h("div", { style: { display: "flex", flexWrap: "wrap", gap: "2px" } }, ...controls, date, birthday, which, bite, h("button", { type: "button", onclick: clear }, "Clear world"));
}
