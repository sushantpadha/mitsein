// Builds the Mitsein brand assets from pixel grids: the square mark (also the app icon),
// and the wordmark logo in two accent variants. Pure Node, no dependencies.
//   node scripts/brand.mjs [outDir] [iconsDir]
import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";

const PAL = {
  ".": "#2b2640", // panel
  k: "#1d1a2b", // ink
  f: "#c98b5a", // window frame
  s: "#3f3868", // night sky
  c: "#26213b", // city
  y: "#ffd34d", // lamp yellow
  m: "#fbf5ef", // moon
  w: "#fbf5ef",
  t: "#f2c48d", // cat
  b: "#5fb7e5", // octopus
  p: "#f58fa8",
  h: "#ff7a9c", // heart
  d: "#c98b5a", // desk top
  D: "#9a6441", // desk front
};

// Sprites copied from src/assets.ts (o = outline, b = body).
const cat = [
  "................", "................", "...o.......o....", "..obo.....obo...", "..obbooooobbo...",
  "..obbbbbbbbbo...", ".obbbbbbbbbbbo..", ".obbwkbbbwkbbo..", ".obbkkbbbkkbbo..", ".obbbbbpbbbbbo..",
  "..obbbbbbbbbo...", "...ooobbbooo....", "...obbbbbbbo....", "...obbbbbbbo....", "...obobbbobo....", "....o.ooo.o.....",
];
const octopus = [
  "................", "................", ".....oooooo.....", "....obbbbbbo....", "...obbbbbbbbo...",
  "..obbbbbbbbbbo..", "..obbwkbbwkbbo..", "..obbkkbbkkbbo..", "..obbbbbbbbbbo..", "..obbbbppbbbbo..",
  "..obbbbbbbbbbo..", "..obobobobobbo..", "..obobobobobo...", ".obo.obo.obo.o..", ".oo..oo..oo.....", "................",
];

// Wordmarks: Jacquard 12 (SIL OFL 1.1, The Soft Type Project Authors) rasterised on its own 12 px grid.
const WORDMARKS = {
  "mitsëin": [ // "Mitsëin"
    "##.#..##..##....##..................##.##..##...........",
    ".#############..##....#.............##.##..##...........",
    "...##..##..##........##.................................",
    "...##..##..##........##.........#.......................",
    ".####..##..##...##..#####....##.#....###...##...##..##..",
    "...##.####.##..####..##.....####....#.###.####.#########",
    ".####..##..##...##...##....##...#..##..##..##....##..##.",
    "...##..##..##...##...##....##.##...####....##....##..##.",
    "...#...##..##...##...##....###.##..##......##....##..##.",
    "..#..#.##..##...##...##.....#..##..##......##....##..##.",
    "#####.####.###.####.#####..#####..#####...####..####.###",
    "..##...##...#...##....##..#..##....##......##....##...#.",
  ],
  "mïtsein": [ // "mïtsein"
    "..............##.##.......................##...........",
    "..............##.##..#....................##...........",
    "....................##.................................",
    "....................##.........#.......................",
    ".##..##..##....##..#####....##.#....###...##...##..##..",
    "#############.####..##.....####....#.###.####.#########",
    "..##..##..##...##...##....##...#..##..##..##....##..##.",
    "..##..##..##...##...##....##.##...####....##....##..##.",
    "..##..##..##...##...##....###.##..##......##....##..##.",
    "..##..##..##...##...##.....#..##..##......##....##..##.",
    ".####.###.###.####.#####..#####..#####...####..####.###",
    "..##...#...#...##....##..#..##....##......##....##...#.",
  ],
};

const grid = (w, h, fill = ".") => Array.from({ length: h }, () => Array(w).fill(fill));
const put = (g, x, y, c) => { if (y >= 0 && y < g.length && x >= 0 && x < g[0].length) g[y][x] = c; };
function stamp(g, rows, x0, y0, map) {
  rows.forEach((r, y) => [...r].forEach((ch, x) => { const c = map[ch]; if (c) put(g, x0 + x, y0 + y, c); }));
}
const rect = (g, x0, y0, w, h, c) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) put(g, x, y, c); };

function mark() {
  const g = grid(32, 32);
  // Night window with two panes, a moon and a few lit city windows.
  rect(g, 5, 2, 22, 11, "f");
  rect(g, 6, 3, 9, 9, "s");
  rect(g, 17, 3, 9, 9, "s");
  stamp(g, [".mm.", "mmmm", "mmmm", ".mm."], 20, 4, { m: "m" });
  stamp(g, [
    "..cc..ccc.",
    "c.cc.cccc.",
    "cccccc.cc.",
  ], 6, 9, { c: "c" });
  stamp(g, [
    ".ccc..c..",
    ".cccc.cc.",
    "ccccccccc",
  ], 17, 9, { c: "c" });
  stamp(g, ["y......."], 9, 10, { y: "y" });
  stamp(g, ["....y..", "......."], 18, 10, { y: "y" });
  stamp(g, ["y"], 13, 11, { y: "y" });
  // The two of them, side by side.
  stamp(g, cat, 1, 13, { o: "k", b: "t", w: "w", k: "k", p: "p" });
  stamp(g, octopus, 15, 13, { o: "k", b: "b", w: "w", k: "k", p: "p" });
  // A small heart between them.
  stamp(g, [".h.h.", "hhhhh", ".hhh.", "..h.."], 13, 13, { h: "h" });
  // The shared desk.
  rect(g, 0, 27, 32, 1, "k");
  rect(g, 0, 28, 32, 2, "d");
  rect(g, 0, 30, 32, 2, "D");
  return g;
}

function logo(word) {
  const wm = WORDMARKS[word];
  const W = 4 + 32 + 8 + wm[0].length * 2 + 2 + 6, H = 40;
  const g = grid(W, H);
  const m = mark();
  m.forEach((r, y) => r.forEach((c, x) => put(g, 4 + x, 4 + y, c)));
  const x0 = 44, y0 = 7;
  for (const [dx, dy, col] of [[2, 2, "k"], [0, 0, "y"]])
    wm.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === "#") rect(g, x0 + x * 2 + dx, y0 + y * 2 + dy, 2, 2, col); }));
  // Pixel-rounded corners.
  for (const [x, y] of [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]]) g[y][x] = null;
  return g;
}

function svg(g, title) {
  // One background rect, then horizontal runs of every other colour.
  const W = g[0].length, H = g.length;
  const corners = g[0][0] === null;
  let rects = corners
    ? `<rect x="1" y="0" width="${W - 2}" height="${H}" fill="${PAL["."]}"/><rect x="0" y="1" width="${W}" height="${H - 2}" fill="${PAL["."]}"/>`
    : `<rect width="${W}" height="${H}" fill="${PAL["."]}"/>`;
  g.forEach((r, y) => {
    for (let x = 0; x < r.length; ) {
      const c = r[x];
      let n = 1;
      while (x + n < r.length && r[x + n] === c) n++;
      if (c && c !== ".") rects += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${PAL[c]}"/>`;
      x += n;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g[0].length} ${g.length}" shape-rendering="crispEdges" role="img" aria-label="${title}"><title>${title}</title>${rects}</svg>\n`;
}

function png(g, scale) {
  const w = g[0].length * scale, h = g.length * scale;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const c = g[Math.floor(y / scale)][Math.floor(x / scale)];
      const i = y * (w * 4 + 1) + 1 + x * 4;
      if (c) { const v = parseInt(PAL[c].slice(1), 16); raw[i] = v >> 16; raw[i + 1] = (v >> 8) & 255; raw[i + 2] = v & 255; raw[i + 3] = 255; }
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

const out = process.argv[2] ?? "docs/brand";
const icons = process.argv[3] ?? "public/icons";
mkdirSync(out, { recursive: true });
mkdirSync(icons, { recursive: true });
const m = mark();
writeFileSync(`${out}/mark.svg`, svg(m, "Mitsein"));
writeFileSync(`${out}/mark.png`, png(m, 16));
writeFileSync(`${out}/logo.svg`, svg(logo("mitsëin"), "Mitsëin"));
writeFileSync(`${out}/logo.png`, png(logo("mitsëin"), 4));
writeFileSync(`${out}/logo-alt.svg`, svg(logo("mïtsein"), "mïtsein"));
writeFileSync(`${out}/logo-alt.png`, png(logo("mïtsein"), 4));
writeFileSync(`${icons}/icon.svg`, svg(m, "Mitsein"));
writeFileSync(`${icons}/icon-192.png`, png(m, 6));
writeFileSync(`${icons}/icon-512.png`, png(m, 16));
