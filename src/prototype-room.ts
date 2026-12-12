// PROTOTYPE, throwaway. Answers "what should the Room look like?" for feedback
// items A1–A6 and G3 (docs/feedback/2026-12-11-ui-and-features.md).
// Lofi-night placement, three themes switchable with ?variant=A|B|C
// (bottom bar or ←/→). Mock Members, no Firebase. Run: npm run prototype
import "./style.css";
import { furniture } from "./assets";
import { h, svg } from "./dom";
import { characterSprite, fitScale, ROOM_H, ROOM_W } from "./room-scene";
import type { Character } from "./room-client";

// ---------- tiny pixel helper (copy of the one in assets.ts) ----------
const ink = "#1d1a2b";
function pix(rows: string[], colors: Record<string, string> = {}) {
  const pal: Record<string, string> = { o: ink, w: "#fbf5ef", k: ink, ...colors };
  let rects = "";
  rows.forEach((row, y) => [...row].forEach((c, x) => pal[c] && (rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${pal[c]}"/>`)));
  const w = Math.max(...rows.map((r) => r.length));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${rows.length}" width="${w}" height="${rows.length}" shape-rendering="crispEdges">${rects}</svg>`;
}
const size = (markup: string) => ({ w: Number(markup.match(/width="(\d+)"/)![1]), h: Number(markup.match(/height="(\d+)"/)![1]) });

// ---------- the Desk: an isometric rectangle, long edge "\" and short edge "/" ----------
const L = 39; // long edge, iso units
const W = 16; // short edge
const DESK_TOP = 2; // px of visible side under the top
const DESK_W = L + W + 2;
function deskRows(wood: { l: string; d: string }) {
  const gw = DESK_W, gh = Math.ceil((L + W) / 2) + 10;
  const g = Array.from({ length: gh }, () => Array(gw).fill("."));
  const top = new Set<string>();
  const at = (u: number, v: number) => [Math.round(u - v + W), Math.round((u + v) / 2)];
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++) {
      const u = y + (x - W) / 2, v = y - (x - W) / 2;
      if (u >= 0 && u <= L && v >= 0 && v <= W) top.add(`${x},${y}`);
    }
  for (const [u, v] of [[0, W], [L, W], [L, 0], [1, 1]]) {
    const [x, y] = at(u, v);
    for (let t = 1; t < 9; t++) if (g[y + t]) g[y + t][x] = "o";
  }
  for (const k of top) {
    const [x, y] = k.split(",").map(Number);
    for (let t = 1; t <= DESK_TOP + 1; t++) if (!top.has(`${x},${y + t}`) && g[y + t]) g[y + t][x] = t === DESK_TOP + 1 ? "o" : "d";
  }
  for (const k of top) {
    const [x, y] = k.split(",").map(Number);
    const edge = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dy]) => !top.has(`${x + dx},${y + dy}`));
    g[y][x] = edge ? "o" : "l";
  }
  return pix(g.map((r) => r.join("")), wood);
}
/** A keyboard drawn as a small iso rectangle, parallel to the Desk's long edge. */
function isoKeyboard() {
  const l = 11, w = 4, gw = l + w + 1, gh = Math.ceil((l + w) / 2) + 2;
  const rows: string[] = [];
  for (let y = 0; y < gh; y++) {
    let r = "";
    for (let x = 0; x < gw; x++) {
      const u = y + (x - w) / 2, v = y - (x - w) / 2;
      const inside = u >= 0 && u <= l && v >= 0 && v <= w;
      const edge = inside && (u < 1 || u > l - 1 || v < 1 || v > w - 1);
      r += !inside ? "." : edge ? "o" : (x + y) % 2 ? "k" : "w";
    }
    rows.push(r);
  }
  return pix(rows);
}
/** Desk-local (u, v) to px inside the Desk box. u runs along the long edge from the upper-left end; v from the back edge. */
const iso = (u: number, v: number) => ({ x: u - v + W, y: (u + v) / 2 });

const props = {
  monitor: pix(["oooooooooooo", "ossssssssSso", "osssssssSsso", "ossssssSssso", "osssssssssso", "osssssssssso", "oooooooooooo", ".....oo.....", "....oooo....", "...oooooo..."], { s: "#7fd3f5", S: "#d4f3ff" }),
  keyboard: isoKeyboard(),
  mouse: pix(["ooo", "owo", "ooo"]),
  notebook: pix(["oooooooo", "owwwowwo", "owkkokko", "owwwowwo", "oooooooo"]),
  books: pix(["oooooooo", "orrrrrro", "oooooooo", ".oggggggo", ".ooooooo.", "obbbbbbo", "oooooooo"].map((r) => r.slice(0, 9)), { r: "#e5484d", g: "#3fa66b", b: "#4d7ce5" }),
  plant: pix(["..g.g..", ".ggggg.", "ggGgGgg", ".ggggg.", "..ggg..", "...g...", "ooooooo", ".ottto.", ".ottto.", "..ooo.."], { g: "#5fae5a", G: "#3d7f3f", t: "#c9724a" }),
  bottle: pix([".oo.", "oooo", "osso", "oSso", "osso", "oSso", "osso", "oooo"], { s: "#7fd3f5", S: "#d4f3ff" }),
  mug: pix(["oooooo.", "owwwwoo", "occccoo.o", "occccoo.o", "occccooo", "oooooo."].map((r) => r.slice(0, 8)), { c: "#8a5a3b" }),
};
// The human's placement for the left-hand Desk (A2); the right one mirrors it.
const propPlaces: [keyof typeof props, number, number][] = [
  ["plant", 2, 3],
  ["bottle", 6, 9],
  ["notebook", 12, 13],
  ["monitor", 21, 2],
  ["keyboard", 21, 11],
  ["mouse", 27, 12],
  ["mug", 29, 6],
  ["books", 36, 3],
];

// ---------- Room furniture ----------
function couchRows() {
  const w = 66, hgt = 24, g = Array.from({ length: hgt }, () => Array(w).fill("."));
  for (let y = 0; y < hgt; y++)
    for (let x = 0; x < w; x++) {
      const arm = x < 7 || x >= w - 7;
      const inBack = y >= 2 && y < 12 && x >= 3 && x < w - 3;
      const inSeat = y >= 11 && y < 19;
      const inArm = arm && y >= 6 && y < 20;
      if (!(inBack || inSeat || inArm)) continue;
      g[y][x] = inArm ? "C" : y >= 16 ? "C" : "c";
    }
  const filled = (x: number, y: number) => g[y]?.[x] && g[y][x] !== "." && g[y][x] !== "o";
  const out = g.map((r, y) => r.map((c, x) => (c !== "." && [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dy]) => !filled(x + dx, y + dy)) ? "o" : c)));
  for (let x = 7; x < w - 7; x++) out[11][x] = "o";
  for (const x of [22, 44]) for (let y = 3; y < 11; y++) out[y][x] = "C";
  for (const x of [8, w - 9]) for (let y = 20; y < 23; y++) out[y][x] = "o"; // feet, bottom at row 22
  return out.map((r) => r.join(""));
}
const couch = (c: string, C: string) => pix(couchRows(), { c, C });
const COUCH_W = 66, CX = (ROOM_W - COUCH_W) / 2, CY = 106;
const COUCH_FEET = CY + 22; // where the Couch touches the floor: rugs centre on this, not on the drawing
const refillMachine = pix([
  "..oooooooooo..", ".obbbbbbbbbbo.", ".obkkkkkkkkbo.", ".obkrkkgkkkbo.", ".obkkkkkkkkbo.", ".obbbbbbbbbbo.", ".obbbbBBbbbbo.",
  ".obbboooobbbo.", ".obbbo..obbbo.", ".obbbo..obbbo.", ".obbbowwobbbo.", ".obbbowwobbbo.", ".obbbooooobbo.", ".obbbbbbbbbbo.",
  ".oBBBBBBBBBBo.", ".oooooooooooo.",
], { b: "#c9583c", B: "#9b3f2a", r: "#ff6b6b", g: "#8fd18a" });
const waterStation = pix([
  "...oooo...", "..osssso..", ".osswssso.", ".osssssso.", ".osssssso.", "..osssso..", "..oooooo..", ".oggggggo.", ".ogoooogo.",
  ".ogobbogo.", ".ogoooogo.", ".oggggggo.", ".oggggggo.", ".oggggggo.", ".oggggggo.", ".oooooooo.",
], { s: "#9ad8f2", g: "#e8e2d6", b: "#4d7ce5" });
const tallPlant = pix([
  "...g..g.....", "..ggg.gg..g.", ".gGgggGgggg.", "ggGggggGgg..", ".gggGgggGgg.", "..gggggggg..", ".gGgg.ggGgg.", "gggg..gggggg",
  ".g...gg..gg.", "......g.....", "......g.....", ".....g......", "..oooooooo..", "..otttttto..", "...otttttto.", "...otttttto.",
  "....otttto..", "....oooooo..",
].map((r) => r.padEnd(12, ".")), { g: "#5fae5a", G: "#3d7f3f", t: "#c9724a" });
/** A big tree: three tiers, baubles, star, pot. */
function xmasTreeRows() {
  const w = 31, rows: string[][] = [];
  const line = () => Array(w).fill(".");
  for (const r of [".y.", "yyy", ".y."]) { const l = line(); [...r].forEach((c, i) => (l[14 + i] = c)); rows.push(l); }
  const deco = "rybr";
  let n = 0;
  for (const [top, bottom] of [[1, 8], [4, 12], [6, 15]]) {
    for (let half = top; half <= bottom; half++) {
      const l = line();
      for (let x = 15 - half; x <= 15 + half; x++) l[x] = x === 15 - half || x === 15 + half ? "o" : (x * 7 + rows.length * 5) % 11 === 0 ? deco[n++ % 4] : rows.length % 2 ? "G" : "g";
      rows.push(l);
    }
    const l = line();
    for (let x = 15 - bottom; x <= 15 + bottom; x++) l[x] = "o";
    rows.push(l);
  }
  for (const r of ["oto", "oto", "oto"]) { const l = line(); [...r].forEach((c, i) => (l[14 + i] = c)); rows.push(l); }
  for (const r of ["oooooooooo", "orrrrrrrro", ".orrrrrro.", ".oooooooo."]) { const l = line(); [...r].forEach((c, i) => (l[10 + i] = c)); rows.push(l); }
  return rows.map((r) => r.join(""));
}
const xmasTree = pix(xmasTreeRows(), { G: "#2f7a46", g: "#358a50", y: "#ffd34d", r: "#e5484d", b: "#7fd3f5", t: "#8a5a3b" });
const gifts = pix([
  "....oo.oo.............", ".....oyo..............", "..oooooyoooo..........", "..orrrryrrro..........", "..orrrryrrro...oo.oo..",
  "..oyyyyyyyyo....oyo...", "..orrrryrrro.ooooyoooo", "oooooorrrrro.obbbybbbo", "oggyggo.rrro.oyyyyyyyo", "oggyggoooooo.obbbybbbo",
  "oyyyyyo.......obbbybbbo", "oggyggo.......ooooooooo", "oggyggo...............", "ooooooo...............",
].map((r) => r.padEnd(23, ".")), { r: "#e5484d", y: "#ffd34d", g: "#3fa66b", b: "#7fd3f5" });
const football = pix(["..ooo..", ".owwwo.", "owkwkwo", "owwkwwo", "owkwkwo", ".owwwo.", "..ooo.."]);

// ---------- mock Members ----------
const cast: { name: string; character: Character }[] = [
  { name: "Alice", character: { base: "cat", tint: "#f2c48d", head: "bow", face: "", neck: "" } },
  { name: "Bob", character: { base: "dog", tint: "#c98b5a", head: "", face: "glasses", neck: "scarf" } },
  { name: "Carol", character: { base: "octopus", tint: "#5fb7e5", head: "beanie", face: "", neck: "" } },
  { name: "Dan", character: { base: "cat", tint: "#9a9a9a", head: "", face: "sunglasses", neck: "tie" } },
];

// ---------- layout (Lofi-night placement, the human's pick) ----------
type DeskPos = { x: number; y: number; mirror: boolean };
const mirrorX = (x: number) => ROOM_W - x - DESK_W;
const pair = (x: number, y: number, flip = false): DeskPos[] => [{ x, y, mirror: flip }, { x: mirrorX(x), y, mirror: !flip }];
const layout = (n: number): DeskPos[] =>
  n === 1 ? [{ x: (ROOM_W - DESK_W) / 2, y: 50, mirror: false }]
  : n === 2 ? pair(31, 50)
  : n === 3 ? [...pair(31, 64), { x: (ROOM_W - DESK_W) / 2, y: 34, mirror: false }]
  : [...pair(31, 34), ...pair(31, 70, true)];

// ---------- themes ----------
interface Theme {
  name: string;
  backdrop(): HTMLElement[];
  wood: { l: string; d: string };
  couch: [string, string];
  corners: [string, string];
}
const box = (style: Record<string, string>, cls = "") => h("div", { class: `proto-bg ${cls}`, style });
const rug = (bg: string, extra: Record<string, string> = {}) =>
  box({ left: `${CX - 10}px`, top: `${COUCH_FEET - 13}px`, width: `${COUCH_W + 20}px`, height: "26px", borderRadius: "50%", background: bg, ...extra });
const WIN = { x: 52, y: 4, w: 72, h: 28 };
const WALL = 38;
const win = (style: Record<string, string>, cls = "") => box({ left: `${WIN.x}px`, top: `${WIN.y}px`, width: `${WIN.w}px`, height: `${WIN.h}px`, ...style }, cls);
/** Lofi skyline: dark rectangular buildings with a few lit windows, inside the window. */
function skylineBuildings() {
  const b: [number, number, number][] = [[0, 9, 12], [8, 7, 18], [14, 10, 9], [23, 6, 21], [28, 9, 14], [36, 7, 11], [42, 8, 19], [49, 6, 8], [54, 9, 16], [62, 10, 12]]; // x, width, height
  return b.flatMap(([x, w, hh], i) => [
    box({ left: `${WIN.x + x}px`, top: `${WIN.y + WIN.h - hh}px`, width: `${w}px`, height: `${hh}px`, background: i % 2 ? "#1b1733" : "#221d3d" }),
    box({ left: `${WIN.x + x + 1}px`, top: `${WIN.y + WIN.h - hh + 2}px`, width: `${w - 2}px`, height: `${hh - 3}px`,
      background: `repeating-conic-gradient(${i % 3 ? "#f5c66a" : "#ffe3a0"} 0 25%,transparent 0 100%) ${i % 2}px ${i % 3}px/2px 3px`,
      opacity: String(0.35 + (i % 3) * 0.15), maskImage: `linear-gradient(${90 + i * 37}deg,#000 30%,transparent 55%,#000 80%)` }),
  ]);
}

const themes: Record<string, Theme> = {
  A: {
    name: "Lofi night",
    backdrop: () => [
      box({ inset: "0", background: "repeating-linear-gradient(90deg,#5b3d33 0 15px,#4f342c 15px 16px)" }),
      box({ left: "0", top: "0", width: "176px", height: `${WALL}px`, background: "#3a2f4f", borderBottom: "2px solid #2a2238" }),
      win({ background: "linear-gradient(#141a40,#3b3170 65%,#b0607a)" }),
      box({ left: "104px", top: "6px", width: "6px", height: "6px", borderRadius: "50%", background: "#fff3c4", boxShadow: "0 0 6px #fff3c4" }),
      ...skylineBuildings(),
      box({ left: `${WIN.x - 2}px`, top: `${WIN.y - 2}px`, width: `${WIN.w + 4}px`, height: `${WIN.h + 4}px`, border: "2px solid #c9a27a" }),
      box({ left: `${WIN.x + WIN.w / 2 - 1}px`, top: `${WIN.y}px`, width: "2px", height: `${WIN.h}px`, background: "#c9a27a" }),
      box({ left: "4px", top: "1px", width: "168px", height: "2px", background: "repeating-linear-gradient(90deg,#ffd34d 0 1px,transparent 1px 9px,#f58fa8 9px 10px,transparent 10px 18px)" }),
      rug("#7a4b6b", { boxShadow: "inset 0 0 0 2px #9b6589" }),
      box({ inset: "0", background: "radial-gradient(circle at 50% 55%,rgba(255,190,120,.22),transparent 60%), radial-gradient(circle at 50% 0%,rgba(140,120,255,.18),transparent 45%)", mixBlendMode: "screen", zIndex: "999" }),
    ],
    wood: { l: "#c98d5c", d: "#8a5a3b" },
    couch: ["#d98c6a", "#b56d50"],
    corners: [tallPlant, tallPlant],
  },
  B: {
    name: "Cold Christmas",
    backdrop: () => [
      box({ inset: "0", background: "repeating-linear-gradient(90deg,#6e6470 0 15px,#625963 15px 16px)" }),
      box({ left: "0", top: "0", width: "176px", height: `${WALL}px`, background: "repeating-linear-gradient(90deg,#4f6585 0 7px,#475b79 7px 8px)", borderBottom: "2px solid #2c3850" }),
      win({ background: "linear-gradient(#1b2a4e,#4d6a99 70%,#9cb6d8)" }),
      // mountains with snowy caps, snowy ground
      win({ background: "#7f93b8", clipPath: "polygon(0 70%,18% 30%,30% 52%,46% 14%,62% 48%,74% 26%,100% 66%,100% 100%,0 100%)" }),
      win({ background: "#f4f8ff", clipPath: "polygon(14% 38%,18% 30%,22% 38%,20% 36%,18% 40%,16% 36%,41% 24%,46% 14%,51% 24%,48% 22%,46% 27%,43% 22%,71% 32%,74% 26%,78% 32%,76% 31%,74% 34%,72% 31%)" }),
      win({ background: "#e9f0fb", clipPath: "polygon(0 82%,25% 74%,55% 80%,80% 72%,100% 78%,100% 100%,0 100%)" }),
      win({}, "proto-snow"),
      box({ left: `${WIN.x - 2}px`, top: `${WIN.y - 2}px`, width: `${WIN.w + 4}px`, height: `${WIN.h + 4}px`, border: "2px solid #e8e2d6" }),
      box({ left: `${WIN.x + WIN.w / 2 - 1}px`, top: `${WIN.y}px`, width: "2px", height: `${WIN.h}px`, background: "#e8e2d6" }),
      // garland round the window, with lights, and a bow on top
      box({ left: `${WIN.x - 4}px`, top: `${WIN.y - 4}px`, width: `${WIN.w + 8}px`, height: `${WIN.h + 8}px`, border: "2px dotted #2f7a46", outline: "1px dotted #ffd34d", outlineOffset: "-1px" }),
      box({ left: "85px", top: "0px", width: "6px", height: "4px", background: "radial-gradient(circle at 25% 50%,#e5484d 1.4px,transparent 1.6px),radial-gradient(circle at 75% 50%,#e5484d 1.4px,transparent 1.6px)" }),
      // garland and baubles along the top of the wall
      box({ left: "0", top: "0", width: "176px", height: "3px", background: "repeating-linear-gradient(90deg,#2f7a46 0 4px,#3d9156 4px 8px)" }),
      box({ left: "2px", top: "3px", width: "172px", height: "3px", background: "radial-gradient(circle,#e5484d 1px,transparent 1.2px) 0 0/12px 3px,radial-gradient(circle,#ffd34d 1px,transparent 1.2px) 6px 0/12px 3px" }),
      rug("#9b3a3a", { boxShadow: "inset 0 0 0 2px #2f7a46, inset 0 0 0 3px #e8e2d6" }),
      box({ inset: "0", background: "radial-gradient(circle at 50% 10%,rgba(160,200,255,.16),transparent 55%), radial-gradient(circle at 12% 85%,rgba(255,210,120,.18),transparent 35%)", mixBlendMode: "screen", zIndex: "999" }),
    ],
    wood: { l: "#b9a08a", d: "#7d6655" },
    couch: ["#a8453f", "#86332f"],
    corners: [xmasTree, gifts],
  },
  C: {
    name: "Beach",
    backdrop: () => [
      box({ inset: "0", background: "#efd59f" }),
      box({ inset: "0", background: "repeating-conic-gradient(#e3c68b 0 25%,transparent 0 100%) 0 0/9px 7px, repeating-conic-gradient(#f6e2b6 0 25%,transparent 0 100%) 4px 3px/11px 9px", opacity: "0.6" }),
      box({ left: "0", top: "0", width: "176px", height: "14px", background: "linear-gradient(#f7b58a,#ffd9a8)" }),
      box({ left: "80px", top: "8px", width: "16px", height: "8px", borderRadius: "8px 8px 0 0", background: "#ffe08a" }),
      box({ left: "0", top: "14px", width: "176px", height: "24px", background: "linear-gradient(#3b93bf,#5fbfd2 80%,#8fd8de)" }),
      box({ left: "0", top: "17px", width: "176px", height: "1px", background: "repeating-linear-gradient(90deg,transparent 0 10px,#cdeff5 10px 14px,transparent 14px 23px)", opacity: "0.6" }),
      box({ left: "0", top: "37px", width: "176px", height: "2px", background: "#f4fbfb" }),
      box({ left: "0", top: "35px", width: "176px", height: "3px" }, "proto-wave"),
      box({ left: "0", top: "35px", width: "176px", height: "3px", animationDelay: "3.7s", backgroundPosition: "7px 0" }, "proto-wave"),
      box({ left: "0", top: "39px", width: "176px", height: "3px", background: "linear-gradient(#d7bb83,transparent)" }),
      rug("repeating-linear-gradient(90deg,#e5484d 0 6px,#fbf5ef 6px 12px)", { borderRadius: "2px" }),
      box({ inset: "0", background: "radial-gradient(circle at 50% 0%,rgba(255,200,140,.3),transparent 60%)", mixBlendMode: "screen", zIndex: "999" }),
    ],
    wood: { l: "#e2c08d", d: "#a8835a" },
    couch: ["#d9b36a", "#b58f48"],
    corners: [tallPlant, tallPlant],
  },
};

// ---------- state ----------
type Activity = "couch" | "football" | "stand";
const params = new URLSearchParams(location.search);
const state = {
  variant: params.get("variant") ?? "A",
  members: Number(params.get("members") ?? 2),
  phase: (params.get("phase") ?? "focus") as "focus" | "break",
  activity: (params.get("activity") ?? "couch") as Activity,
};
const keys = Object.keys(themes);

// ---------- rendering ----------
const place = (el: HTMLElement, x: number, y: number, z = y) => Object.assign(el.style, { position: "absolute", left: `${x}px`, top: `${y}px`, zIndex: String(Math.round(z)) });
const sprite = (markup: string) => {
  const s = h("span", { style: { position: "absolute", display: "block" } });
  s.append(svg(markup));
  return s;
};
/** Puts a floor-standing sprite with its feet (bottom-centre) at x, y. */
const stand = (markup: string, x: number, y: number) => {
  const s = sprite(markup), { w, h: hh } = size(markup);
  place(s, Math.round(x - w / 2), y - hh, y);
  return s;
};

function drawRoom(t: Theme) {
  const scene = h("div", { class: "scene proto-scene" });
  Object.assign(scene.style, { background: "none", boxShadow: "none", overflow: "hidden" });
  scene.append(...t.backdrop());

  scene.append(stand(refillMachine, 13, 46), stand(waterStation, 163, 46));
  const [left, right] = t.corners;
  const r = stand(right, ROOM_W - 3 - size(right).w / 2, 140);
  if (right === tallPlant) r.style.transform = "scaleX(-1)";
  scene.append(stand(left, 3 + size(left).w / 2, 140), r);
  const co = sprite(couch(...t.couch)); place(co, CX, CY, COUCH_FEET); scene.append(co);
  const kicking = state.phase === "break" && state.activity === "football";
  const ball = stand(football, kicking ? 140 : 136, kicking ? 112 : COUCH_FEET - 2);
  if (kicking) ball.classList.add("proto-kick");
  scene.append(ball);

  layout(state.members).forEach((d, i) => {
    const desk = h("div", { style: { position: "absolute", width: `${DESK_W}px`, height: "40px" } });
    place(desk, d.x, d.y, d.y + 20);
    const top = sprite(deskRows(t.wood)); place(top, 0, 0, 0); desk.append(top);
    for (const [name, u, v] of propPlaces) {
      const s = sprite(props[name]), p = iso(u, v), sz = size(props[name]);
      place(s, Math.round(p.x - sz.w / 2), Math.round(p.y - sz.h + 2), 10 + v);
      desk.append(s);
    }
    if (d.mirror) desk.style.transform = "scaleX(-1)";
    scene.append(desk);

    // Seat: below the near long edge, toward its lower-right (A2). Hand-tuned px.
    const sx = d.mirror ? d.x + DESK_W - 31 - 8 : d.x + 31 - 8;
    const sy = d.y + 16;
    let at = { x: sx, y: sy }, pose = "proto-seated", flip = !d.mirror, z = d.y + 40;
    if (state.phase === "break") {
      const busy = state.activity !== "couch" ? 0 : -1; // Alice does the Break Activity
      const onCouch = [...cast.keys()].slice(0, state.members).filter((j) => j !== busy);
      if (i === busy) {
        at = state.activity === "football" ? { x: 120, y: 96 } : { x: 34, y: 104 };
        pose = state.activity === "football" ? "proto-play" : "proto-stand";
        flip = state.activity === "football";
      } else {
        const k = onCouch.indexOf(i);
        at = { x: CX + 33 - 8 + (k - (onCouch.length - 1) / 2) * 15, y: CY - 1 };
        pose = "proto-couch";
        flip = false;
      }
      z = pose === "proto-couch" ? COUCH_FEET + 1 : at.y + 16;
    } else {
      const chair = sprite(furniture.chair); place(chair, sx + 4, sy + 11, z - 1); scene.append(chair);
    }
    const ch = h("button", { "aria-label": cast[i].name, class: `character-btn presence-online ${pose}${flip ? " face-left" : ""}` }, characterSprite(cast[i].character), h("span", { class: "name-tag" }, cast[i].name));
    place(ch, at.x, at.y, z);
    scene.append(ch);
  });
  return scene;
}

const css = h("style", {}, `
  body { overflow: hidden; }
  .proto-wrap { display: grid; place-items: center; height: 100dvh; gap: 8px; padding: 8px 16px 64px; }
  .proto-bg { position: absolute; }
  .proto-scene .name-tag { visibility: hidden; }
  .proto-scene .character-btn:hover .name-tag, .proto-scene .character-btn:focus-visible .name-tag { visibility: visible; }
  /* C2: no bob at the Desk, bob on the Couch */
  .proto-seated .character, .proto-stand .character { animation: none !important; }
  .proto-couch .character { animation: idle 1.6s steps(2) infinite; }
  .proto-play .character { animation: proto-hop .5s steps(2) infinite; }
  @keyframes proto-hop { 50% { transform: translateY(-2px); } }
  .proto-kick { animation: proto-roll 1s steps(4) infinite alternate; }
  @keyframes proto-roll { to { transform: translate(-10px, -2px); } }
  /* light snow, seen through the window */
  .proto-snow { background: radial-gradient(circle, #fff 0.5px, transparent 0.7px) 0 0/9px 9px, radial-gradient(circle, rgba(255,255,255,.8) 0.4px, transparent 0.6px) 4px 6px/13px 13px;
    animation: proto-snow 7s linear infinite; }
  @keyframes proto-snow { to { background-position: 9px 18px, 17px 32px; } }
  /* an occasional wave washing up the sand */
  .proto-wave { background: repeating-linear-gradient(90deg, #f4fbfb 0 9px, rgba(244,251,251,.6) 9px 12px, #f4fbfb 12px 20px); opacity: 0; animation: proto-wave 7.4s ease-in-out infinite; }
  @keyframes proto-wave { 0%, 55% { transform: translateY(0); opacity: 0; } 65% { opacity: .9; } 82% { transform: translateY(5px); opacity: .7; } 100% { transform: translateY(6px); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .proto-snow, .proto-wave, .proto-kick { animation: none; } }
  .proto-controls { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; font-size: 9px; }
  .proto-controls button[aria-pressed="true"] { background: var(--accent); color: var(--accent-ink); }
  .proto-controls button { font: inherit; padding: 4px 6px; }
  .proto-state { font-size: 8px; color: var(--muted); white-space: pre; text-align: center; }
  .proto-bar { position: fixed; bottom: 12px; left: 50%; transform: translateX(-50%); display: flex; gap: 8px; align-items: center;
    background: #fff; color: #111; padding: 6px 10px; border-radius: 999px; box-shadow: 0 4px 16px rgba(0,0,0,.5); font: 11px system-ui, sans-serif; z-index: 10000; }
  .proto-bar button { border: 0; background: #111; color: #fff; border-radius: 50%; width: 26px; height: 26px; cursor: pointer; }
`);
document.head.append(css);

function render() {
  const t = themes[state.variant] ?? themes.A;
  const scene = drawRoom(t);
  const k = fitScale(innerWidth - 32, innerHeight - 170);
  scene.style.transform = `scale(${k})`;
  const sceneBox = h("div", { style: { width: `${ROOM_W * k}px`, height: `${ROOM_H * k}px` } }, scene);
  const btn = (label: string, on: boolean, f: () => void) => h("button", { "aria-pressed": String(on), onclick: () => (f(), sync()) }, label);
  const controls = h("div", { class: "proto-controls" },
    ...[1, 2, 3, 4].map((n) => btn(`${n} Member${n > 1 ? "s" : ""}`, state.members === n, () => (state.members = n))),
    btn("Focus", state.phase === "focus", () => (state.phase = "focus")),
    btn("Break", state.phase === "break", () => (state.phase = "break")),
    ...(state.phase === "break" ? (["couch", "football", "stand"] as Activity[]).map((a) => btn(`Alice: ${a}`, state.activity === a, () => (state.activity = a))) : []),
  );
  const bar = h("div", { class: "proto-bar" },
    h("button", { onclick: () => cycle(-1), "aria-label": "Previous variant" }, "←"),
    h("span", {}, `${state.variant} (${t.name})`),
    h("button", { onclick: () => cycle(1), "aria-label": "Next variant" }, "→"),
  );
  const stateView = h("div", { class: "proto-state" }, JSON.stringify(state));
  document.getElementById("app")!.replaceChildren(h("div", { class: "proto-wrap" }, controls, sceneBox, stateView), bar);
}
function sync() {
  history.replaceState(null, "", `?${new URLSearchParams(Object.entries(state).map(([a, b]) => [a, String(b)]))}`);
  render();
}
function cycle(d: number) {
  state.variant = keys[(keys.indexOf(state.variant) + d + keys.length) % keys.length];
  sync();
}
addEventListener("keydown", (e) => {
  if ((e.target as HTMLElement).closest("input,textarea,[contenteditable]")) return;
  if (e.key === "ArrowLeft") cycle(-1);
  if (e.key === "ArrowRight") cycle(1);
});
addEventListener("resize", render);
render();
