// Draws the Room's season and weather over a rectangle of a scene: a theme's window, or a whole outdoor scene.
// A backdrop places slots, one per layer, so its furniture and frames can sit between them; `paintWeather`
// fills them. Everything that moves is CSS (style.css, `.wx`).
import { seasonNames, sillColors, weatherNames, windowLooks, type Season, type Weather, type WindowLook } from "./content/weather";
import { h } from "./dom";
import type { RoomTheme } from "./room-client";

export type Rect = { x: number; y: number; w: number; h: number };
/**
 * - sky: the grey veil and clouds
 * - veil: the veil alone (the Beach's sea)
 * - air: rain, snow or wind, in front of the view
 * - sill: what the season has left along the bottom
 * - label: the words for it, for screen readers and as a tooltip
 */
export type Layer = "sky" | "veil" | "air" | "sill" | "label";

// A hidden page draws no particles (the Pop out window has its own document, so it keeps them).
if (typeof document !== "undefined") {
  const mark = () => document.documentElement.classList.toggle("page-hidden", document.hidden);
  document.addEventListener("visibilitychange", mark);
  mark();
}

export function weatherSlot(layer: Layer, r: Rect, theme: RoomTheme): HTMLElement {
  const el = h("div", { class: "bg wx", style: { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` } });
  Object.assign(el.dataset, { wx: layer, look: theme, w: String(r.w), h: String(r.h) });
  return el;
}

/** Repaints the slots under `root` whose season or weather has changed. */
export function paintWeather(root: HTMLElement, sky: { season: Season; weather: Weather }) {
  const key = `${sky.season} ${sky.weather}`;
  for (const el of root.querySelectorAll<HTMLElement>(".wx")) {
    if (el.dataset.key === key) continue;
    el.dataset.key = key;
    const layer = el.dataset.wx as Layer, r = { w: Number(el.dataset.w), h: Number(el.dataset.h) };
    if (layer === "label") {
      const text = `${seasonNames[sky.season]}, ${weatherNames[sky.weather].toLowerCase()} outside`;
      el.setAttribute("role", "img");
      el.setAttribute("aria-label", text);
      el.title = text;
    } else el.replaceChildren(...draw[layer](r, windowLooks[el.dataset.look as RoomTheme], sky.season, sky.weather));
  }
}

type Draw = (r: { w: number; h: number }, look: WindowLook, season: Season, weather: Weather) => HTMLElement[];
const bit = (cls: string, style: Partial<CSSStyleDeclaration>, vars: Record<string, string> = {}) => {
  const el = h("i", { class: cls, style });
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
  return el;
};
/** A fixed scatter in [0, 1) for the `i`th of something, so it looks the same on every paint. */
const scatter = (i: number, step = 0.618) => (i * step + 0.13) % 1;
/** A few particles, by the area they fill. */
const count = (r: { w: number; h: number }) => Math.max(6, Math.min(24, Math.round((r.w * r.h) / 170)));

const veil: Draw = (_, look, __, weather) => (weather === "cloudy" || weather === "rain" || weather === "snow" ? [bit("wx-veil", { background: look.veil[weather] })] : []);

const clouds: Record<Weather, number> = { clear: 0, cloudy: 4, rain: 4, wind: 2, snow: 3 };
const sky: Draw = (r, look, season, weather) => [
  ...veil(r, look, season, weather),
  // Spread over the width, more of them for a wider sky.
  ...Array.from({ length: clouds[weather] * Math.max(1, Math.round(r.w / 90)) }, (_, i) => {
    const n = clouds[weather] * Math.max(1, Math.round(r.w / 90));
    const w = Math.min(r.w * 0.55, 13 + 9 * scatter(i, 0.37));
    const x = (i / n) * r.w + 4 * scatter(i) - 2;
    return bit(
      `wx-cloud${weather === "wind" ? " drift" : ""}`,
      { left: `${x}px`, top: `${2 + scatter(i, 0.45) * Math.max(0, Math.min(r.h * 0.35, 9))}px`, width: `${w}px`, height: `${Math.min(5, r.h / 3)}px`, background: look.cloud },
      { "--from": `${-x - w}px`, "--to": `${r.w - x}px`, "--t": `${11 + 4 * scatter(i)}s`, "--d": `${-11 * scatter(i, 0.53)}s` },
    );
  }),
];

const air: Draw = (r, look, season, weather) => {
  const many = (n: number, cls: string, seconds: number, dx: number, style: (i: number) => Partial<CSSStyleDeclaration> = () => ({})) =>
    Array.from({ length: n }, (_, i) => {
      const t = seconds * (0.8 + 0.4 * scatter(i, 0.29));
      return bit(`wx-p ${cls}`, style(i), {
        "--x": `${scatter(i) * r.w}px`,
        "--y": `${scatter(i, 0.755) * (r.h - 3)}px`,
        "--t": `${t}s`,
        "--d": `${-t * scatter(i, 0.755)}s`,
        "--fall": `${r.h}px`,
        "--across": `${r.w + 8}px`,
        "--dx": `${dx}px`,
      });
    });
  if (weather === "rain") return many(count(r) + 3, "wx-drop", 0.8, -3);
  // Snow that can't fall here lies as white caps on the sea instead.
  if (weather === "snow" && look.snow === "frost")
    return Array.from({ length: 18 }, (_, i) => bit("", { left: `${scatter(i) * r.w}px`, top: `${18 + scatter(i, 0.755) * (r.h - 20)}px`, width: `${3 + 3 * scatter(i, 0.37)}px`, height: "1px", background: "#fff" }));
  if (weather === "snow") return many(count(r) + 4, "wx-flake", 5, 4);
  if (weather === "wind") {
    const n = Math.max(4, Math.round(count(r) / 2)), width = Math.max(1, Math.min(3, r.w / 40));
    return [
      ...many(n, "wx-gust", 1.2 + width * 0.4, 0),
      ...many(n, "wx-leaf", 2 + width * 0.6, 0, (i) => ({ background: sillColors[season][i % 2] })),
    ];
  }
  return [];
};

const sill: Draw = (r, look, season, weather) => {
  const [a, b] = sillColors[season];
  const snow = weather === "snow";
  const heaps = snow ? [bit("", { left: "0", bottom: "0", width: "100%", height: look.snow === "frost" ? `${r.h}px` : "2px", background: look.snow === "frost" ? "linear-gradient(#f4f8ff,rgba(244,248,255,.55))" : a })] : [];
  const n = Math.max(5, Math.round(r.w / 8));
  return [
    ...heaps,
    ...Array.from({ length: n }, (_, i) => {
      const size = 1.5 + Math.round(scatter(i, 0.41) * 2) * 0.5;
      return bit("", { left: `${((i + scatter(i, 0.7) * 0.7) / n) * r.w}px`, bottom: `${snow ? 1 : Math.round(scatter(i, 0.33))}px`, width: `${snow ? size + 2 : size}px`, height: `${size}px`, borderRadius: "50%", background: i % 2 ? b : a });
    }),
  ];
};

const draw: Record<Exclude<Layer, "label">, Draw> = { sky, veil, air, sill };
