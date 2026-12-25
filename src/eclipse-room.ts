// The Eclipse Observatory: a domed window on a black sun, a star chart inlaid in the floor, and an orrery and a
// telescope in the corners where other themes have plants.
import { scenic } from "./assets";
import { COUCH, ROOM_W, WALL } from "./desk-layout";
import { h } from "./dom";
import { weatherSlot } from "./weather-view";

/** The corner props, standing where the tall plants do and no wider, so no walk changes. */
export const orrery = scenic(
  ["....yy......", "..yy..yy..r.", ".y......y...", "y..oooo..y..", "y.oSSSSo..y.", "b.oSLSSo..y.", "y.oSSSSo..y.", "y..oooo..y..", ".y......yy..", "..yy..yy.b..", "....yy......", ".....y......", ".....y......", "....yyy.....", ".....y......", ".....y......", "...ooooo....", "..oBBBBBo...", ".oBBBBBBBo..", ".ooooooooo.."],
  { y: "#d9a441", S: "#f08a3c", L: "#ffe0a0", r: "#d84f5f", b: "#6fb3e8", B: "#5a4391" },
);
export const telescope = scenic(
  [".........oo.", ".......ooyyo", ".....ooyyyyo", "...ooYYYyyo.", ".ooyyYYYoo..", "oyyyyyoo....", "oyyyoo......", ".ooooto.....", "....oto.....", "....oto.....", "...ottto....", "...oto.to...", "..oto.oto...", "..ot...to...", ".oto...oto..", ".oo.....oo.."],
  { y: "#d9a441", Y: "#6b52b0", t: "#8a5a3b" },
);

const WIN = { x: 52, y: 4, w: 72, h: 28 };
const bg = (style: Record<string, string>) => h("div", { class: "bg", style });
const at = (x: number, y: number, w: number, hh: number, style: Record<string, string>) => bg({ left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${hh}px`, ...style });
const wall = (background: string, edge: string) => at(0, 0, ROOM_W, WALL, { background, borderBottom: `2px solid ${edge}` });
const light = (background: string) => bg({ inset: "0", background, mixBlendMode: "screen", zIndex: "999", pointerEvents: "none" });
/** A rug or inlay centred on the Couch's feet. */
const rug = (w: number, hh: number, style: Record<string, string>) => {
  const el = at(COUCH.x + COUCH.w / 2 - w / 2, COUCH.feet - hh / 2, w, hh, style);
  el.dataset.rug = "";
  return el;
};
/** Dots at fixed points, as one element. */
const dots = (x: number, y: number, color: string, points: [number, number][]) => at(x, y, 1, 1, { boxShadow: points.map(([a, b]) => `${a}px ${b}px 0 ${color}`).join(",") });

/** Comic printing: halftone dots that swell towards the bottom of the box. */
const halftone = (x: number, y: number, w: number, hh: number, color: string, style: Record<string, string> = {}) =>
  at(x, y, w, hh, { background: `radial-gradient(circle,${color} 0.7px,transparent 0.9px) 0 0/3px 3px`, maskImage: "linear-gradient(transparent,#000)", ...style });
/** Comic inking: a solid shadow cut into points along the foot of the wall's two ends. */
const inked = (color: string) => bg({ left: "0", top: "0", width: `${ROOM_W}px`, height: `${WALL}px`, background: color, clipPath: "polygon(0 0,9% 0,3% 30%,7% 34%,2% 62%,5% 66%,0 100%,0 0,100% 0,91% 0,97% 30%,93% 34%,98% 62%,95% 66%,100% 100%,100% 0)" });

/** The backdrop: a domed window on a black sun, and a star chart inlaid in the floor. */
export function eclipseBackdrop() {
  const dome = { borderRadius: "36px 36px 0 0" };
  return [
    bg({ inset: "0", background: "repeating-conic-gradient(#2d2750 0 25%,#332c5a 0 50%) 0 0/24px 24px" }),
    dots(0, 0, "#8d7fd0", [[14, 60], [38, 84], [66, 58], [88, 74], [112, 60], [140, 86], [160, 66], [20, 108], [156, 112], [88, 98], [48, 138], [120, 138]]),
    wall("repeating-linear-gradient(90deg,#221c44 0 21px,#3a3070 21px 22px)", "#d9a441"),
    at(WIN.x, WIN.y, WIN.w, WIN.h, { ...dome, background: "radial-gradient(circle at 50% 55%,#ffb04a 0 11px,#c0483f 16px,#5a2352 25px,#1a1236 38px)" }),
    halftone(WIN.x, WIN.y, WIN.w, WIN.h, "rgba(20,12,40,.55)", dome),
    inked("#120e26"),
    weatherSlot("sky", WIN, "eclipse"),
    // The sun's rays, then the moon over it.
    at(WIN.x, WIN.y, WIN.w, WIN.h, { ...dome, background: "repeating-conic-gradient(from 4deg at 50% 55%,rgba(255,226,150,.4) 0 5deg,transparent 5deg 30deg)" }),
    at(78, 9, 20, 20, { borderRadius: "50%", background: "#0d0a1c", boxShadow: "0 0 0 1px #ffe6a8, 0 0 6px 1px #ffb04a" }),
    weatherSlot("air", WIN, "eclipse"),
    at(WIN.x - 2, WIN.y - 2, WIN.w + 4, WIN.h + 4, { borderRadius: "38px 38px 0 0", border: "2px solid #d9a441" }),
    weatherSlot("sill", { x: WIN.x, y: 30, w: WIN.w, h: 4 }, "eclipse"),
    weatherSlot("label", WIN, "eclipse"),
    rug(96, 34, { borderRadius: "50%", background: "#1f1940", boxShadow: "inset 0 0 0 1px #d9a441, inset 0 0 0 4px #1f1940, inset 0 0 0 5px #6b52b0" }),
    light("radial-gradient(circle at 50% 14%,rgba(255,150,70,.3),transparent 50%)"),
  ];
}
