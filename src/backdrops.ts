// Each theme's backdrop, its corner props included, and the small picture of it in Settings.
import { furniture, gifts, xmasTree } from "./assets";
import { COUCH, GIFTS, ROOM_W, TALL_PLANT_LEFT, TALL_PLANT_RIGHT, WALL, XMAS_TREE } from "./desk-layout";
import { h, svg } from "./dom";
import { eclipseBackdrop, orrery, telescope } from "./eclipse-room";
import { ROOM_DOOR } from "./garden/layout";
import { court, throne } from "./iron-court";
import { rooftop } from "./rooftop";
import type { RoomTheme } from "./room-client";
import { named, stand } from "./scene-sprites";
import { weatherSlot } from "./weather-view";

const bg = (style: Record<string, string>) => h("div", { class: "bg", style });
/** A rug under the Couch; marked so the Layout Editor moves it with the Couch. */
const rug = (style: Record<string, string>) => {
  const el = bg(style);
  el.dataset.rug = "";
  return el;
};
const WIN = { x: 52, y: 4, w: 72, h: 28 };
const OFFICE_WIN = { x: 38, y: 7, w: 12, h: 22 };
/** The ledge along the foot of a window, over its frame. */
const sillOf = (w: typeof WIN) => ({ x: w.x, y: w.y + w.h - 2, w: w.w, h: 4 });
/** Theme A, Lofi night: planks, wall, a night window with moon and skyline, string lights, rug. */
function backdrop() {
  const buildings: [number, number, number][] = [[0, 9, 12], [8, 7, 18], [14, 10, 9], [23, 6, 21], [28, 9, 14], [36, 7, 11], [42, 8, 19], [49, 6, 8], [54, 9, 16], [62, 10, 12]]; // x, width, height
  return [
    bg({ inset: "0", background: "repeating-linear-gradient(90deg,#5b3d33 0 15px,#4f342c 15px 16px)" }),
    bg({ left: "0", top: "0", width: `${ROOM_W}px`, height: `${WALL}px`, background: "#3a2f4f", borderBottom: "2px solid #2a2238" }),
    bg({ left: `${WIN.x}px`, top: `${WIN.y}px`, width: `${WIN.w}px`, height: `${WIN.h}px`, background: "linear-gradient(#141a40,#3b3170 65%,#b0607a)" }),
    bg({ left: "104px", top: "6px", width: "6px", height: "6px", borderRadius: "50%", background: "#fff3c4", boxShadow: "0 0 6px #fff3c4" }),
    weatherSlot("sky", WIN, "lofi"),
    ...buildings.flatMap(([x, w, hh], i) => [
      bg({ left: `${WIN.x + x}px`, top: `${WIN.y + WIN.h - hh}px`, width: `${w}px`, height: `${hh}px`, background: i % 2 ? "#1b1733" : "#221d3d" }),
      bg({
        left: `${WIN.x + x + 1}px`, top: `${WIN.y + WIN.h - hh + 2}px`, width: `${w - 2}px`, height: `${hh - 3}px`,
        background: `repeating-conic-gradient(${i % 3 ? "#f5c66a" : "#ffe3a0"} 0 25%,transparent 0 100%) ${i % 2}px ${i % 3}px/2px 3px`,
        opacity: String(0.35 + (i % 3) * 0.15), maskImage: `linear-gradient(${90 + i * 37}deg,#000 30%,transparent 55%,#000 80%)`,
      }),
    ]),
    weatherSlot("air", WIN, "lofi"),
    bg({ left: `${WIN.x - 2}px`, top: `${WIN.y - 2}px`, width: `${WIN.w + 4}px`, height: `${WIN.h + 4}px`, border: "2px solid #c9a27a" }),
    bg({ left: `${WIN.x + WIN.w / 2 - 1}px`, top: `${WIN.y}px`, width: "2px", height: `${WIN.h}px`, background: "#c9a27a" }),
    weatherSlot("sill", sillOf(WIN), "lofi"),
    weatherSlot("label", WIN, "lofi"),
    bg({ left: "4px", top: "1px", width: "168px", height: "2px", background: "repeating-linear-gradient(90deg,#ffd34d 0 1px,transparent 1px 9px,#f58fa8 9px 10px,transparent 10px 18px)" }),
    // The rug centres on the Couch's feet, not its drawing.
    rug({ left: `${COUCH.x - 10}px`, top: `${COUCH.feet - 13}px`, width: `${COUCH.w + 20}px`, height: "26px", borderRadius: "50%", background: "#7a4b6b", boxShadow: "inset 0 0 0 2px #9b6589" }),
  ];
}
const glow = () =>
  bg({ inset: "0", background: "radial-gradient(circle at 50% 55%,rgba(255,190,120,.22),transparent 60%), radial-gradient(circle at 50% 0%,rgba(140,120,255,.18),transparent 45%)", mixBlendMode: "screen", zIndex: "999", pointerEvents: "none" });

/** Theme B, the Punder Meowfflin office: carpet tiles, beige wall, company sign, window with blinds, whiteboard, clock, break mat. */
function office() {
  return [
    bg({ inset: "0", background: "repeating-conic-gradient(#5f6c78 0 25%,#58646f 0 50%) 0 0/16px 16px" }),
    bg({ left: "0", top: "0", width: `${ROOM_W}px`, height: `${WALL}px`, background: "linear-gradient(#ddd5c1 70%,#cfc6b0 70%)", borderBottom: "2px solid #7d6c52" }),
    // The company sign, centred on the wall where Lofi night has its window.
    bg({ left: `${WIN.x}px`, top: "5px", width: `${WIN.w}px`, height: "15px", background: "#2f4a6b", boxShadow: "inset 0 0 0 1px #1f3550, 0 1px 0 #a99c80" }),
    h("div", { class: "bg office-sign", style: { left: `${WIN.x}px`, top: "6px", width: `${WIN.w}px` } }, h("b", {}, "PUNDER MEOWFFLIN"), h("span", {}, "paper co. · est. purr")),
    // Window with its blinds drawn halfway up, left of the sign.
    bg({ left: `${OFFICE_WIN.x}px`, top: `${OFFICE_WIN.y}px`, width: `${OFFICE_WIN.w}px`, height: `${OFFICE_WIN.h}px`, background: "linear-gradient(#9cc9ea,#d6ebf7)" }),
    weatherSlot("sky", OFFICE_WIN, "office"),
    weatherSlot("air", OFFICE_WIN, "office"),
    bg({ left: `${OFFICE_WIN.x}px`, top: `${OFFICE_WIN.y}px`, width: `${OFFICE_WIN.w}px`, height: "6px", background: "repeating-linear-gradient(#eee8da 0 2px,#c9c1ae 2px 3px)" }),
    bg({ left: `${OFFICE_WIN.x - 1}px`, top: `${OFFICE_WIN.y - 1}px`, width: `${OFFICE_WIN.w + 2}px`, height: `${OFFICE_WIN.h + 2}px`, border: "1px solid #8d96a0" }),
    weatherSlot("sill", sillOf(OFFICE_WIN), "office"),
    weatherSlot("label", OFFICE_WIN, "office"),
    // Wall clock under the sign.
    bg({ left: `${WIN.x + WIN.w / 2 - 4}px`, top: "23px", width: "8px", height: "8px", borderRadius: "50%", background: "#fbfaf5", boxShadow: "inset 0 0 0 1px #333", backgroundImage: "linear-gradient(#333,#333),linear-gradient(#333,#333)", backgroundSize: "1px 3px,3px 1px", backgroundPosition: "3.5px 1px,3.5px 3.5px", backgroundRepeat: "no-repeat" }),
    // Break-area mat under the Couch.
    rug({ left: `${COUCH.x - 8}px`, top: `${COUCH.feet - 12}px`, width: `${COUCH.w + 16}px`, height: "22px", background: "#6f7f5f", boxShadow: "inset 0 0 0 1px #8a9a78" }),
    // Flat fluorescent light from above.
    bg({ inset: "0", background: "radial-gradient(ellipse at 50% 0%,rgba(230,245,255,.18),transparent 65%)", mixBlendMode: "screen", zIndex: "999", pointerEvents: "none" }),
  ];
}
/** Theme C, Cold Christmas: snowy mountain window with garland and bow, baubles along the wall, red rug. */
function christmas() {
  const win = (style: Record<string, string>) => h("div", { class: "bg", style: { left: `${WIN.x}px`, top: `${WIN.y}px`, width: `${WIN.w}px`, height: `${WIN.h}px`, ...style } });
  return [
    bg({ inset: "0", background: "repeating-linear-gradient(90deg,#6e6470 0 15px,#625963 15px 16px)" }),
    bg({ left: "0", top: "0", width: `${ROOM_W}px`, height: `${WALL}px`, background: "repeating-linear-gradient(90deg,#4f6585 0 7px,#475b79 7px 8px)", borderBottom: "2px solid #2c3850" }),
    win({ background: "linear-gradient(#1b2a4e,#4d6a99 70%,#9cb6d8)" }),
    weatherSlot("sky", WIN, "christmas"),
    win({ background: "#7f93b8", clipPath: "polygon(0 70%,18% 30%,30% 52%,46% 14%,62% 48%,74% 26%,100% 66%,100% 100%,0 100%)" }),
    win({ background: "#f4f8ff", clipPath: "polygon(14% 38%,18% 30%,22% 38%,20% 36%,18% 40%,16% 36%,41% 24%,46% 14%,51% 24%,48% 22%,46% 27%,43% 22%,71% 32%,74% 26%,78% 32%,76% 31%,74% 34%,72% 31%)" }),
    win({ background: "#e9f0fb", clipPath: "polygon(0 82%,25% 74%,55% 80%,80% 72%,100% 78%,100% 100%,0 100%)" }),
    weatherSlot("air", WIN, "christmas"),
    bg({ left: `${WIN.x - 2}px`, top: `${WIN.y - 2}px`, width: `${WIN.w + 4}px`, height: `${WIN.h + 4}px`, border: "2px solid #e8e2d6" }),
    bg({ left: `${WIN.x + WIN.w / 2 - 1}px`, top: `${WIN.y}px`, width: "2px", height: `${WIN.h}px`, background: "#e8e2d6" }),
    weatherSlot("sill", sillOf(WIN), "christmas"),
    weatherSlot("label", WIN, "christmas"),
    bg({ left: `${WIN.x - 4}px`, top: `${WIN.y - 4}px`, width: `${WIN.w + 8}px`, height: `${WIN.h + 8}px`, border: "2px dotted #2f7a46", outline: "1px dotted #ffd34d", outlineOffset: "-1px" }),
    bg({ left: "85px", top: "0px", width: "6px", height: "4px", background: "radial-gradient(circle at 25% 50%,#e5484d 1.4px,transparent 1.6px),radial-gradient(circle at 75% 50%,#e5484d 1.4px,transparent 1.6px)" }),
    bg({ left: "0", top: "0", width: `${ROOM_W}px`, height: "3px", background: "repeating-linear-gradient(90deg,#2f7a46 0 4px,#3d9156 4px 8px)" }),
    bg({ left: "2px", top: "3px", width: "172px", height: "3px", background: "radial-gradient(circle,#e5484d 1px,transparent 1.2px) 0 0/12px 3px,radial-gradient(circle,#ffd34d 1px,transparent 1.2px) 6px 0/12px 3px" }),
    rug({ left: `${COUCH.x - 10}px`, top: `${COUCH.feet - 13}px`, width: `${COUCH.w + 20}px`, height: "26px", borderRadius: "50%", background: "#9b3a3a", boxShadow: "inset 0 0 0 2px #2f7a46, inset 0 0 0 3px #e8e2d6" }),
    bg({ inset: "0", background: "radial-gradient(circle at 50% 10%,rgba(160,200,255,.16),transparent 55%), radial-gradient(circle at 12% 85%,rgba(255,210,120,.18),transparent 35%)", mixBlendMode: "screen", zIndex: "999", pointerEvents: "none" }),
  ];
}
/** A plank hut round the Door, so that it doesn't stand in the Beach's sea. Moves with the Door in the Layout Editor. */
function hut() {
  const part = (x: number, y: number, w: number, hh: number, style: Record<string, string>) => {
    const el = bg({ left: `${ROOM_DOOR.x + x}px`, top: `${ROOM_DOOR.y + y}px`, width: `${w}px`, height: `${hh}px`, ...style });
    el.dataset.hut = "";
    return el;
  };
  return [
    part(-10, -25, 20, 26, { background: "repeating-linear-gradient(90deg,#c99a68 0 3px,#b4855a 3px 4px)" }),
    part(-12, -31, 24, 7, { background: "repeating-linear-gradient(90deg,#d9b45c 0 2px,#b8913f 2px 3px)", clipPath: "polygon(25% 0,75% 0,100% 100%,0 100%)" }),
  ];
}
/** Theme D, Beach: sand, sunset sky, sea with rolling waves, striped towel under the Couch. */
function beach() {
  return [
    bg({ inset: "0", background: "#efd59f" }),
    bg({ inset: "0", background: "repeating-conic-gradient(#e3c68b 0 25%,transparent 0 100%) 0 0/9px 7px, repeating-conic-gradient(#f6e2b6 0 25%,transparent 0 100%) 4px 3px/11px 9px", opacity: "0.6" }),
    bg({ left: "0", top: "0", width: `${ROOM_W}px`, height: "14px", background: "linear-gradient(#f7b58a,#ffd9a8)" }),
    bg({ left: "80px", top: "8px", width: "16px", height: "8px", borderRadius: "8px 8px 0 0", background: "#ffe08a" }),
    weatherSlot("sky", { x: 0, y: 0, w: ROOM_W, h: 14 }, "beach"),
    bg({ left: "0", top: "14px", width: `${ROOM_W}px`, height: "24px", background: "linear-gradient(#3b93bf,#5fbfd2 80%,#8fd8de)" }),
    weatherSlot("veil", { x: 0, y: 14, w: ROOM_W, h: 24 }, "beach"),
    bg({ left: "0", top: "17px", width: `${ROOM_W}px`, height: "1px", background: "repeating-linear-gradient(90deg,transparent 0 10px,#cdeff5 10px 14px,transparent 14px 23px)", opacity: "0.6" }),
    bg({ left: "0", top: "37px", width: `${ROOM_W}px`, height: "2px", background: "#f4fbfb" }),
    h("div", { class: "bg wave", style: { left: "0", top: "35px", width: `${ROOM_W}px`, height: "3px" } }),
    h("div", { class: "bg wave", style: { left: "0", top: "35px", width: `${ROOM_W}px`, height: "3px", animationDelay: "3.7s", backgroundPosition: "7px 0" } }),
    bg({ left: "0", top: "39px", width: `${ROOM_W}px`, height: "3px", background: "linear-gradient(#d7bb83,transparent)" }),
    weatherSlot("air", { x: 0, y: 0, w: ROOM_W, h: 38 }, "beach"),
    weatherSlot("sill", { x: 0, y: 38, w: ROOM_W, h: 5 }, "beach"),
    weatherSlot("label", { x: 0, y: 0, w: ROOM_W, h: 38 }, "beach"),
    ...hut(),
    rug({ left: `${COUCH.x - 10}px`, top: `${COUCH.feet - 13}px`, width: `${COUCH.w + 20}px`, height: "26px", borderRadius: "2px", background: "repeating-linear-gradient(90deg,#e5484d 0 6px,#fbf5ef 6px 12px)" }),
    bg({ inset: "0", background: "radial-gradient(circle at 50% 0%,rgba(255,200,140,.3),transparent 60%)", mixBlendMode: "screen", zIndex: "999", pointerEvents: "none" }),
  ];
}
const plants = () => [
  named(stand(furniture.tallPlant, TALL_PLANT_LEFT.x, TALL_PLANT_LEFT.y), "tall plant (left)"),
  named(stand(furniture.tallPlant, TALL_PLANT_RIGHT.x, TALL_PLANT_RIGHT.y, "prop mirror"), "tall plant (right)"),
];
/** Each theme's backdrop, its corner props included, so a theme change swaps them all. */
export const backdrops: Record<RoomTheme, () => HTMLElement[]> = {
  court: () => [bg({ inset: "0" })],
  lofi: () => [...backdrop(), glow(), ...plants()],
  office: () => [...office(), ...plants()],
  christmas: () => [
    ...christmas(),
    named(stand(xmasTree, XMAS_TREE.x, XMAS_TREE.y), "christmas tree"),
    named(stand(gifts, GIFTS.x, GIFTS.y), "gifts"),
  ],
  rooftop: () => [rooftop(), ...plants()],
  beach: () => [...beach(), ...plants()],
  eclipse: () => [
    ...eclipseBackdrop(),
    named(stand(orrery, TALL_PLANT_LEFT.x, TALL_PLANT_LEFT.y), "orrery"),
    named(stand(telescope, TALL_PLANT_RIGHT.x, TALL_PLANT_RIGHT.y), "telescope"),
  ],
};

/** A small still picture of `theme`'s Room, for picking one in Settings. */
export function themePicture(theme: RoomTheme) {
  const els = backdrops[theme]();
  if (theme === "court") els[0].append(svg(court(false)));
  const art = h("span", { class: "theme-art" }, ...els, stand(theme === "court" ? throne : furniture.couch, COUCH.x + COUCH.w / 2, COUCH.feet));
  // Nothing in the picture may pass for the thing in the Room (the Layout Editor and the checks go by these).
  for (const el of art.querySelectorAll<HTMLElement>("[data-name], [data-prop], [data-rug], [data-hut]"))
    for (const k of ["name", "prop", "rug", "hut"]) delete el.dataset[k];
  return h("span", { class: "theme-pic", "aria-hidden": "true" }, art);
}
