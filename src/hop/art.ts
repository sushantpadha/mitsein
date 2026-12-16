// Desk Hop pixel art, in the same `pix()` style as src/assets.ts. Sprites are one tile (16x16)
// unless noted. Rows here are written loosely and padded by `fit`, which throws on a row that is too long.
import { pix } from "../assets";


/** Pads `rows` to `w` x `h` with transparent pixels, leaving `bottom` blank rows under the art. */
function fit(rows: string[], w = 16, h = 16, bottom = 1): string[] {
  rows.forEach((r, i) => {
    if (r.length > w) throw new Error(`hop art row ${i} is ${r.length} wide, over ${w}: ${r}`);
  });
  if (rows.length + bottom > h) throw new Error(`hop art has ${rows.length} rows, over ${h - bottom}`);
  const padded = rows.map((r) => r.padEnd(w, "."));
  return [...Array.from({ length: h - bottom - rows.length }, () => ".".repeat(w)), ...padded, ...Array.from({ length: bottom }, () => ".".repeat(w))];
}
const R = (c: string, n: number) => c.repeat(n);

/** A w x h grid from a per-pixel function that returns a palette letter. */
const grid = (w: number, h: number, f: (x: number, y: number) => string) => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => f(x, y)).join(""));

const plant = fit(
  [
    "......g..g",
    "....g.gG.gg.g",
    "...gGggGggGgg",
    "..ggGgggggGgg",
    "...gggGggGgg",
    "....gggGggg",
    ".....gggGg",
    "....oooooooo",
    "....oNNNNNNo",
    "....onnnnnno",
    "....onnNnnno",
    ".....onnnno",
    ".....oooooo",
  ],
  16,
  16,
  1,
);

const box = fit(
  [
    "..oooooooooooo..",
    "..o" + R("t", 10) + "o..",
    "..o" + R("t", 4) + "TT" + R("t", 4) + "o..",
    "..oooooooooooo..",
    "..o" + R("n", 4) + "TT" + R("n", 4) + "o..",
    "..o" + R("n", 4) + "TT" + R("n", 4) + "o..",
    "..o" + R("n", 4) + "TT" + R("n", 4) + "o..",
    "..o" + R("n", 10) + "o..",
    "..o" + R("N", 10) + "o..",
    "..oooooooooooo..",
  ],
  16,
  16,
  2,
);

const chair = fit(
  [
    "...oooooooooo",
    "..ouuuuuuuuuuo",
    "..ouuUuuuuUuuo",
    "..ouuuuuuuuuuo",
    "..oUUUUUUUUUUo",
    "...oooooooooo",
    "......oSSo",
    "......oSSo",
    "...oSSSSSSSSo",
    "...ooo.oSSo.ooo",
    "...www.....www",
  ],
  16,
  16,
  2,
);

/** A paper dart, 24x12, pointing right (mirrored in CSS for planes that fly left). */
const planeTop = Array.from({ length: 6 }, (_, r) => {
  const end = Math.round(2 + r * 4.2);
  return Array.from({ length: 24 }, (_, x) => (x > end ? "." : x === 0 || x === end || r === 0 ? "o" : "w")).join("");
});
const planeRows = [...planeTop, ...planeTop.slice(0, -1).reverse().map((r) => r.replace(/w/g, "S"))];
planeRows[5] = "o" + R("S", 22) + "o";

const SPILL_DOTS = new Set(["3,2", "11,4", "7,7", "1,10", "13,12", "5,14", "9,0", "14,8"]);
const spillTile = grid(16, 16, (x, y) => (SPILL_DOTS.has(`${x},${y}`) ? "h" : (x + y * 2) % 13 === 0 ? "h" : "e"));
const carpetTile = grid(16, 16, (x, y) => ((x * 7 + y * 3) % 17 === 0 ? "l" : (x + y) % 8 === 0 ? "l" : "c"));
const floorTile = grid(16, 16, (x, y) => (y === 7 || y === 15 ? "s" : (y < 7 && x === 3) || (y > 7 && x === 11) ? "s" : "f"));
const runwayTile = grid(16, 16, (x, y) => ((y === 7 || y === 8) && x < 8 ? "d" : (x * 5 + y) % 19 === 0 ? "d" : "f"));

const coaster = grid(16, 16, (x, y) => {
  const d = Math.hypot(x - 7.5, y - 7.5);
  return d > 7 ? "." : d > 6 ? "o" : d > 4.2 ? "c" : d > 3.4 ? "r" : "c";
});
const book = grid(32, 16, (x, y) => {
  if (y < 3 || y > 13) return ".";
  if (y === 3 || y === 13 || x === 1 || x === 30) return x < 1 || x > 30 ? "." : "o";
  if (x === 0 || x === 31) return ".";
  if (y === 12) return "w"; // pages
  if (x < 4) return "R"; // spine
  if (y >= 6 && y <= 8 && x >= 9 && x <= 22) return "y"; // title band
  return "r";
});

const marshmallow = fit(
  [
    "....oooooooo",
    "...owwwwwwwwo",
    "..owwwwwwwwwwo",
    "..owwkwwwwkwwo",
    "..owwkwwwwkwwo",
    "..opwwwwwwwwpo",
    "..owwwwwwwwwwo",
    "...owwwwwwwwo",
    "....oooooooo",
  ],
  16,
  16,
  3,
);

const bubble = grid(16, 16, (x, y) => {
  const d = Math.hypot(x - 7.5, y - 7.5);
  if (d > 7.5) return ".";
  if (d > 6.4) return "e";
  if ((x === 4 && y === 4) || (x === 5 && y === 3) || (x === 3 && y === 5) || (x === 4 && y === 5)) return "w";
  return "f";
});

const star = ["...y....", "..yyy...", "yyyyyyy.", ".yyyyy..", "..y.yy..", ".y...y.."];

/** One 16-wide slice of the Roomba's body; tiled across the room. */
const roombaTile = grid(16, 28, (x, y) => {
  if (y < 6) return (x + (y % 2) * 2) % 4 === 0 ? "O" : (x + (y % 2) * 2) % 4 === 1 ? "y" : ".";
  if (y === 6 || y === 27) return "o";
  if (x === 0) return "S";
  if (y === 7) return "H";
  if (y > 22) return "S";
  return "g";
});
/** The Roomba's face, 32x14, on top of its body. */
const roombaFace = grid(32, 14, (x, y) => {
  if (y === 0 || y === 13) return x > 1 && x < 30 ? "o" : ".";
  if (x === 0 || x === 31) return ".";
  if (x === 1 || x === 30) return "o";
  const eye = (x >= 6 && x <= 11) || (x >= 20 && x <= 25);
  if (eye && y >= 3 && y <= 7) return y === 3 && x % 3 === 0 ? "k" : "c";
  if (y === 10 && x >= 12 && x <= 19) return "c";
  if (y === 9 && (x === 11 || x === 20)) return "c";
  return "k";
});

/** A Gate segment, one tile wide and tiled across the row: hazard rails top and bottom, steel bars between. */
const gateTile = grid(16, 16, (x, y) => {
  if (y < 3 || y > 12) return (x + y) % 8 < 4 ? "y" : "k";
  if (y === 3 || y === 12) return "o";
  return x % 4 === 1 || x % 4 === 2 ? (x % 4 === 1 ? "H" : "S") : ".";
});
/** A pressure plate, 16x16: a raised square. `P` is its colour, `D` the shade, `L` the centre (bright when lit). */
const plateRows = grid(16, 16, (x, y) => {
  if (x < 2 || x > 13 || y < 3 || y > 13) return ".";
  if (x === 2 || x === 13 || y === 3 || y === 13) return "o";
  if (y >= 12 || x >= 12) return "D";
  if (x >= 5 && x <= 10 && y >= 6 && y <= 10) return "L";
  return "P";
});
const mix = (hex: string, to: [number, number, number], k: number) => {
  const c = [1, 3, 5].map((i, j) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + to[j] * k));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};
/** A plate in a Chain's colour: dim when empty, bright with a white centre when someone stands on it. */
export const plateArt = (color: string, lit: boolean) =>
  pix(plateRows, lit ? { P: color, D: mix(color, [0, 0, 0], 0.25), L: "#ffffff" } : { P: mix(color, [40, 36, 70], 0.5), D: mix(color, [20, 18, 40], 0.7), L: mix(color, [40, 36, 70], 0.7) });

export const art = {
  plant: pix(plant, { g: "#4fae6a", G: "#2f7d4b", n: "#c4713f", N: "#8f4a28" }),
  box: pix(box, { n: "#d9a566", N: "#a9743c", t: "#efd29a", T: "#e7c06a" }),
  chair: pix(chair, { u: "#6fa8dc", U: "#4a7fb0", S: "#8d8aa5", w: "#2a2640" }),
  plane: pix(planeRows, { w: "#fbf5ef", S: "#c3d0ec" }),
  coaster: pix(coaster, { c: "#e9d3a8", r: "#c79a5c" }),
  book: pix(book, { r: "#c8506a", R: "#8f2f49", y: "#f2d27a", w: "#fbf5ef" }),
  marshmallow: pix(marshmallow, { p: "#f58fa8" }),
  bubble: pix(bubble, { e: "#e9fbff", f: "rgba(150,220,255,0.32)", w: "#ffffff" }),
  star: pix(star, { y: "#ffd34d" }),
  roombaFace: pix(roombaFace, { k: "#1d1a2b", c: "#6cf0d4" }),
};

const uri = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
export const tiles = {
  carpet: uri(pix(carpetTile, { c: "#4b3f73", l: "#574a82" })),
  chairs: uri(pix(floorTile, { f: "#7a5c47", s: "#684a37" })),
  planes: uri(pix(runwayTile, { f: "#46608f", d: "#6f89b8" })),
  spill: uri(pix(spillTile, { e: "#5a3524", h: "#7d4b31" })),
  gate: uri(pix(gateTile, { y: "#ffd34d", k: "#1d1a2b", H: "#d9d6e8", S: "#8c8aa0" })),
  roomba: uri(pix(roombaTile, { g: "#8c8aa0", S: "#6c6a84", H: "#b4b2c8", O: "#e8913a", y: "#ffd34d" })),
};

/** Pixel sizes of each sprite, for the tests. */
export const artSize = { plant: [16, 16], box: [16, 16], chair: [16, 16], plane: [24, 11], coaster: [16, 16], book: [32, 16], marshmallow: [16, 16], bubble: [16, 16], star: [8, 6], roombaFace: [32, 14] } as const;
