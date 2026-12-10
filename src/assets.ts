// The asset manifest: every sprite the Room draws. Placeholder pixel art for
// now; swapping in real art means changing only this file.
//
// Sprites are 16x16 pixel grids. Palette letters: o outline, b body (the
// Character's tint, via currentColor), w white, k dark, p pink, plus the
// per-sprite colours passed in.

const ink = "#1d1a2b";
function pix(rows: string[], colors: Record<string, string> = {}): string {
  const pal: Record<string, string> = { o: ink, b: "currentColor", w: "#fbf5ef", k: ink, p: "#f58fa8", ...colors };
  let rects = "";
  rows.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (pal[c]) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${pal[c]}"/>`;
    }),
  );
  const w = Math.max(...rows.map((r) => r.length));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${rows.length}" width="${w}" height="${rows.length}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}

export const bases = {
  cat: pix([
    "................",
    "................",
    "...o.......o....",
    "..obo.....obo...",
    "..obbooooobbo...",
    "..obbbbbbbbbo...",
    ".obbbbbbbbbbbo..",
    ".obbwkbbbwkbbo..",
    ".obbkkbbbkkbbo..",
    ".obbbbbpbbbbbo..",
    "..obbbbbbbbbo...",
    "...ooobbbooo....",
    "...obbbbbbbo....",
    "...obbbbbbbo....",
    "...obobbbobo....",
    "....o.ooo.o.....",
  ]),
  dog: pix([
    "................",
    "................",
    "................",
    "..oo.......oo...",
    ".okkooooooookko.",
    ".okkbbbbbbbbkko.",
    ".okkbbbbbbbbkko.",
    "..obbwkbbbwkbo..",
    "..obbkkbbbkkbo..",
    "..obbbbkkbbbbo..",
    "..obbbbppbbbbo..",
    "...ooobbbbooo...",
    "...obbbbbbbbo...",
    "...obbbbbbbbo...",
    "...obobbbbobo...",
    "....o.oooo.o....",
  ]),
  octopus: pix([
    "................",
    "................",
    ".....oooooo.....",
    "....obbbbbbo....",
    "...obbbbbbbbo...",
    "..obbbbbbbbbbo..",
    "..obbwkbbwkbbo..",
    "..obbkkbbkkbbo..",
    "..obbbbbbbbbbo..",
    "..obbbbppbbbbo..",
    "..obbbbbbbbbbo..",
    "..obobobobobbo..",
    "..obobobobobo...",
    ".obo.obo.obo.o..",
    ".oo..oo..oo.....",
    "................",
  ]),
};
export type BaseName = keyof typeof bases;
export const baseNames = Object.keys(bases) as BaseName[];
export const tints = ["#f2c48d", "#e8e2d6", "#9a9a9a", "#c98b5a", "#f5a3b8", "#5fb7e5", "#8fd18a", "#b79cf0"];

const blank = "................";
const row = (n: number, ...rs: string[]) => [...Array(n).fill(blank), ...rs];

/** One Accessory per slot; "" means none. */
export const accessories = {
  head: {
    "party-hat": { label: "Party hat", svg: pix(row(0, ".......o........", "......oyo.......", ".....oyryo......", "....oyyyyo......", "...oryyyyro....."), { y: "#ffd34d", r: "#e5484d" }) },
    crown: { label: "Crown", svg: pix(row(1, "...o.o.o.o......", "...oyoyoyo......", "...oyyyyyo......", "...ooooooo......"), { y: "#ffd34d" }) },
    beanie: { label: "Beanie", svg: pix(row(1, ".....oooooo.....", "....orrrrrro....", "...orrrrrrrro...", "...owwwwwwwwo..."), { r: "#4d7ce5" }) },
    bow: { label: "Bow", svg: pix(row(1, "........oo.oo...", ".......oppoppo..", "........oo.oo..."), {}) },
  },
  face: {
    sunglasses: { label: "Sunglasses", svg: pix(row(6, "..okkkkokkkkko..", "...okkko.okko...")) },
    glasses: { label: "Glasses", svg: pix(row(6, "..oo..ooo..oo...", "...oo.o.o.oo....")) },
    blush: { label: "Blush", svg: pix(row(8, "...pp.....pp....")) },
  },
  neck: {
    tie: { label: "Tie", svg: pix(row(11, ".......oo.......", "......orro......", ".......rr.......", "......orro......"), { r: "#e5484d" }) },
    scarf: { label: "Scarf", svg: pix(row(11, "...oggggggggo...", "...oggggggggo...", "..........ggo..."), { g: "#3fa66b" }) },
    bowtie: { label: "Bow tie", svg: pix(row(11, "......o..o......", "......oppo......", "......o..o......")) },
    bell: { label: "Bell", svg: pix(row(11, ".......oo.......", "......oyyo......", ".......oo......."), { y: "#ffd34d" }) },
  },
} as const;
export type Slot = keyof typeof accessories;

/** A 32x32 diagonal Desk top on short legs, running top-left to bottom-right. */
function diagonalDesk() {
  const g = Array.from({ length: 32 }, () => Array(32).fill("."));
  for (let x = 0; x < 32; x++) {
    const top = 3 + Math.floor(x * 0.55);
    for (let t = 0; t <= 6; t++) g[top + t][x] = x === 0 || x === 31 || t === 0 || t === 6 ? "o" : t >= 4 ? "d" : "l";
  }
  for (const x of [2, 15, 28]) for (let t = 7; t < 12; t++) g[3 + Math.floor(x * 0.55) + t][x] = "o";
  return g.map((r) => r.join(""));
}

const wood = { d: "#8a5a3b", l: "#b37a4c", m: "#3b3f58", s: "#7fd3f5" };
export const furniture = {
  // Diagonal Desks on short legs, 32x32, each with a monitor on top.
  backslash: pix(diagonalDesk(), wood),
  slash: "",
  bar: pix(
    [
      ".oooooooooooooooooooooooooooooooooooooooooooooo.",
      "ollllllllllllllllllllllllllllllllllllllllllllllo",
      "oddddddddddddddddddddddddddddddddddddddddddddddo",
      ".oooooooooooooooooooooooooooooooooooooooooooooo.",
      "..o..........................................o..",
      "..o..........................................o..",
    ],
    wood,
  ),
  monitor: pix(["oooooooo", "osssssso", "osssssso", "osssssso", "oooooooo", "...oo...", "..oooo.."], wood),
  chair: pix(["..oooo..", ".oddddo.", ".oddddo.", ".oooooo.", ".o....o."], wood),
  floor: "#2e2a40",
  floorAlt: "#332e47",
  wall: "#4a4363",
};
// The slash Desk is the backslash Desk mirrored; the renderer flips it.
furniture.slash = furniture.backslash;

export const icons = {
  phone: pix(["ooooo", "owwwo", "owwwo", "owwwo", "ooooo"].map((r) => r), {}),
  desktop: pix(["ooooooo", "owwwwwo", "owwwwwo", "ooooooo", "..ooo.."]),
  // A Mug, 7x7; its fill is drawn by CSS from the level.
  mug: pix(["o....o.", "o....oo", "o....o.o", "o....oo", "o....o.", ".oooo..", "......."]),
};

/** Glyphs for Actions and Reactions (placeholders for sprite icons). */
export const actionArt: Record<string, { glyph: string; label: string }> = {
  smile: { glyph: "☺", label: "Smile" },
  heart: { glyph: "♥", label: "Heart" },
  hug: { glyph: "⊂⊃", label: "Hug" },
  kiss: { glyph: "💋", label: "Kiss" },
  "drink-water": { glyph: "💧", label: "Drink water" },
  marshmallow: { glyph: "☁", label: "Marshmallow" },
  aww: { glyph: "🥹", label: "Aww" },
  haha: { glyph: "😆", label: "Haha" },
  thanks: { glyph: "🙏", label: "Thanks" },
  "return-it": { glyph: "↩", label: "Return it" },
};
