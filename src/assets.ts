// The asset manifest: every sprite the Room draws. Placeholder pixel art for
// now; swapping in real art means changing only this file.
//
// Sprites are 16x16 pixel grids. Palette letters: o outline, b body (the
// Character's tint, via currentColor), w white, k dark, p pink, plus the
// per-sprite colours passed in.
import { DESK_H, DESK_L, DESK_SHORT, DESK_W, iso } from "./desk-layout";
import { hasBoldEdge, INK, thinRects } from "./outline";
import { current, drawn, record } from "./sprites";

const ink = INK;
/** The palette letters every sprite has. */
export const basePalette: Record<string, string> = { o: ink, b: "currentColor", w: "#fbf5ef", k: ink, p: "#f58fa8" };
/** A sprite with a bold outline: what can be used (see `scenic` for the rest). */
export function pix(rows: string[], colors: Record<string, string> = {}): string {
  const markup = render(rows, colors);
  // The dev pixel painter keeps the rows, to draw the sprite again from an edit.
  if (import.meta.env.DEV) return record(markup, rows, colors);
  return markup;
}
/** Scenery: the same rows and size as `pix`, but the outline is a thin grey one (half a scene pixel, `THIN`). */
export function scenic(rows: string[], colors: Record<string, string> = {}): string {
  const markup = render(rows, colors, true);
  if (import.meta.env.DEV) return record(markup, rows, colors, true);
  return markup;
}
/** `data-edge` says what the outline is, for check:sandbox: "bold" (near-black `o` round it) or "thin". */
export function render(rows: string[], colors: Record<string, string>, thin = false): string {
  const pal: Record<string, string> = { ...basePalette, ...colors };
  const solid = (c: string) => !!pal[c];
  let rects = "";
  rows.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (solid(c) && !(thin && c === "o")) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${pal[c]}"/>`;
    }),
  );
  if (thin) rects += thinRects(rows, solid);
  const w = Math.max(...rows.map((r) => r.length));
  const edge = thin ? ' data-edge="thin"' : hasBoldEdge(rows, solid, pal.o) ? ' data-edge="bold"' : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${rows.length}" width="${w}" height="${rows.length}"${edge} shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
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

/** One Accessory per place on the body; "" means none. */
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
    blush: { label: "Blush", svg: "" }, // drawn per Base by `blushSprite`
  },
  neck: {
    tie: { label: "Tie", svg: pix(row(11, ".......oo.......", "......orro......", ".......rr.......", "......orro......"), { r: "#e5484d" }) },
    scarf: { label: "Scarf", svg: pix(row(11, "...oggggggggo...", "...oggggggggo...", "..........ggo..."), { g: "#3fa66b" }) },
    bowtie: { label: "Bow tie", svg: pix(row(11, "......o..o......", "......oppo......", "......o..o......")) },
    bell: { label: "Bell", svg: pix(row(11, ".......oo.......", "......oyyo......", ".......oo......."), { y: "#ffd34d" }) },
  },
} as const;
export type AccessoryPlace = keyof typeof accessories;

/**
 * Where each Base's features sit, so Accessories can follow. The art above is drawn once: face on the
 * octopus (eyes at rows 6-7), head and neck on the cat and dog. `at` is each place's (x, y) shift for a
 * Base. `cheek` is the blush row and the left x of each 2px cheek, on the row under the eyes.
 */
export const anchors: Record<BaseName, { at: Record<AccessoryPlace, [number, number]>; cheek: { y: number; x: [number, number] } }> = {
  cat: { at: { head: [0, 0], face: [0, 1], neck: [0, 0] }, cheek: { y: 9, x: [3, 10] } },
  dog: { at: { head: [0, 0], face: [0, 1], neck: [0, 0] }, cheek: { y: 9, x: [4, 11] } },
  octopus: { at: { head: [0, -1], face: [0, 0], neck: [0, -1] }, cheek: { y: 8, x: [4, 10] } },
};

/** The blush for a Base, on its cheek anchor: the face Accessory and the Kiss and Hug overlay. */
export const blushSprite = (base: BaseName, color: string) => {
  const { y, x } = anchors[base].cheek;
  const line = [...blank].map((_, i) => (x.some((c) => i === c || i === c + 1) ? "r" : ".")).join("");
  return pix(drawn(row(y, line)), { r: color });
};

/** An Accessory's art for a Base, with its shift. Undefined for "" or an unknown id. */
export function accessoryArt(place: AccessoryPlace, id: string, base: BaseName): { svg: string; at: [number, number] } | undefined {
  // The id is a Member's stored text, so only the table's own keys count, not "constructor".
  if (!Object.hasOwn(accessories[place], id)) return undefined;
  const item = (accessories[place] as Record<string, { svg: string }>)[id];
  if (place === "face" && id === "blush") return { svg: blushSprite(base, "#f58fa8"), at: [0, 0] };
  return { svg: item.svg, at: anchors[base].at[place] };
}

/**
 * Accessories seen side-on, for the giver's profile in a Kiss or Hug. Drawn on the cat's profile, facing
 * right like it; `sideAt` shifts them for the other Bases. Every profile shares the eye, so face needs none.
 */
export const sideAccessories: Record<AccessoryPlace, Record<string, string>> = {
  head: {
    "party-hat": pix(row(0, ".........o......", "........oyo.....", ".......oyryo....", "......oyyyyo....", ".....oryyyyro..."), { y: "#ffd34d", r: "#e5484d" }),
    crown: pix(row(1, ".....o.o.o.o....", ".....oyoyoyo....", ".....oyyyyyo....", ".....ooooooo...."), { y: "#ffd34d" }),
    beanie: pix(row(1, "......ooooo.....", ".....orrrrro....", "....orrrrrrro...", "....owwwwwwwo..."), { r: "#4d7ce5" }),
    bow: pix(row(2, "....oo..........", "...oppo.........", "....oo..........")),
  },
  face: {
    sunglasses: pix(row(7, "......ooookkk...", "..........kkk...")),
    glasses: pix(row(6, "..........oo....", "......oooo..o...", ".........o..o...", "..........oo....")),
    blush: pix(row(9, ".........rr....."), { r: "#f58fa8" }),
  },
  neck: {
    tie: pix(row(11, "..........oro...", "...........ro...", "...........ro..."), { r: "#e5484d" }),
    scarf: pix(row(11, "....oggggggggo..", "....oggggggggo..", "....ggo........."), { g: "#3fa66b" }),
    bowtie: pix(row(11, "...........o....", "..........opo...", "...........o....")),
    bell: pix(row(11, "...........oo...", "..........oyyo..", "...........oo..."), { y: "#ffd34d" }),
  },
};
const sideAt: Record<BaseName, Record<AccessoryPlace, [number, number]>> = {
  cat: { head: [0, 0], face: [0, 0], neck: [0, 0] },
  dog: { head: [0, -1], face: [0, 0], neck: [0, 0] },
  octopus: { head: [-1, -2], face: [0, 0], neck: [1, -1] },
};

/** An Accessory's side view for a Base, with its shift. Undefined for "" or an unknown id. */
export function sideAccessoryArt(place: AccessoryPlace, id: string, base: BaseName): { svg: string; at: [number, number] } | undefined {
  return Object.hasOwn(sideAccessories[place], id) ? { svg: sideAccessories[place][id], at: sideAt[base][place] } : undefined;
}

/**
 * The giver's side view during a Kiss or Hug, facing right (mirrored to face left). Every profile puts its
 * eye at (10-11, 7-8), its cheek at (9-10, 9) and its mouth at the right edge of rows 9-10, so the
 * overlays in `profileArt` fit them all.
 */
export const profiles: Record<BaseName, string> = {
  cat: pix([
    "................",
    "................",
    ".........o......",
    "........obo.....",
    ".....oooobbo....",
    "....obbbbbbbo...",
    "...obbbbbbbbbo..",
    "...obbbbbbwkbo..",
    "...obbbbbbkkbbo.",
    "...obbbbbbbbbpo.",
    "....obbbbbbbbo..",
    "....oobbbbbooo..",
    ".o.obbbbbbbbo...",
    ".obobbbbbbbbo...",
    "..oobobbbbobo...",
    "....o.oooo.o....",
  ]),
  dog: pix([
    "................",
    "................",
    "................",
    "......ooooo.....",
    ".....obbbbbo....",
    "....okkbbbbbo...",
    "...okkkbbbbbbo..",
    "...okkkbbbwkbo..",
    "...okkkbbbkkbbk.",
    "....okobbbbbbbo.",
    ".....obbbbbbpo..",
    "....oobbbbbooo..",
    ".o.obbbbbbbbo...",
    ".obobbbbbbbbo...",
    "..oobobbbbobo...",
    "....o.oooo.o....",
  ]),
  octopus: pix([
    "................",
    "................",
    ".....ooooo......",
    "...oobbbbbo.....",
    "..obbbbbbbbo....",
    "..obbbbbbbbbo...",
    "..obbbbbbbbbbo..",
    "..obbbbbbbwkbo..",
    "..obbbbbbbkkbbo.",
    "...obbbbbbbbbbo.",
    "....obbbbbbbbbo.",
    "....obobobobbo..",
    "...obobobobobo..",
    "..obo.obo.obo.o.",
    "..oo..oo..oo....",
    "................",
  ]),
};
const blushPink = { r: "#ff7a9c" };
/** Overlays for the profiles. `hugPaws` is 32 wide, centred on the giver, so it reaches over the receiver's body. */
export const profileArt = {
  eyeClosed: pix(row(7, "..........bb....", "..........kk....")),
  blush: pix(row(9, ".........rr....."), blushPink),
  lips: pix(row(9, "..............bo", "..............bp")),
  hugPaws: pix(row(10,
    "....................oooooooooo..",
    "...................bbbbbbbbbbbo.",
    "....................oooooooooo..",
    "................................",
    "................................",
    "................................",
    "................................", // 16 rows, so the Hug's squash scales it from the same bottom as the body
  )),
};

/** Width and height of a sprite, from its markup. */
export const spriteSize = (markup: string) => {
  if (import.meta.env.DEV) markup = current(markup);
  return { w: Number(markup.match(/width="(\d+)"/)![1]), h: Number(markup.match(/height="(\d+)"/)![1]) };
};

/** The Desk top: an iso rectangle, long edge "\" DESK_L and short edge "/" DESK_SHORT, on four legs. */
function deskRows() {
  const L = DESK_L, W = DESK_SHORT, gw = DESK_W, gh = DESK_H;
  const g = Array.from({ length: gh }, () => Array(gw).fill("."));
  const top = new Set<string>();
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++) {
      const u = y + (x - W) / 2, v = y - (x - W) / 2;
      if (u >= 0 && u <= L && v >= 0 && v <= W) top.add(`${x},${y}`);
    }
  for (const [u, v] of [[0, W], [L, W], [L, 0], [1, 1]]) {
    const { x, y } = iso(u, v);
    const [lx, ly] = [Math.round(x), Math.round(y)];
    for (let t = 1; t < 9; t++) if (g[ly + t]) g[ly + t][lx] = "o";
  }
  const SIDE = 2; // px of visible side under the top
  for (const k of top) {
    const [x, y] = k.split(",").map(Number);
    for (let t = 1; t <= SIDE + 1; t++) if (!top.has(`${x},${y + t}`) && g[y + t]) g[y + t][x] = t === SIDE + 1 ? "o" : "d";
  }
  for (const k of top) {
    const [x, y] = k.split(",").map(Number);
    const edge = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dy]) => !top.has(`${x + dx},${y + dy}`));
    g[y][x] = edge ? "o" : "l";
  }
  // A side that ends the Desk is part of its edge.
  const empty = (x: number, y: number) => (g[y]?.[x] ?? ".") === ".";
  const sides = g.map((r, y) => r.map((c, x) => (c === "d" && ([[-1, 0], [1, 0], [0, -1], [0, 1]] as const).some(([dx, dy]) => empty(x + dx, y + dy)) ? "o" : c)));
  return drawn(sides.map((r) => r.join("")));
}
/** A small flat iso rectangle on the Desk, parallel to its long edge: `l` along it, `w` across. `fill` picks each inside pixel. */
function isoRect(l: number, w: number, fill: (u: number, v: number, x: number, y: number) => string) {
  const gw = l + w + 1, gh = Math.ceil((l + w) / 2) + 2;
  const rows: string[] = [];
  for (let y = 0; y < gh; y++) {
    let r = "";
    for (let x = 0; x < gw; x++) {
      const u = y + (x - w) / 2, v = y - (x - w) / 2;
      const inside = u >= 0 && u <= l && v >= 0 && v <= w;
      const edge = inside && (u < 1 || u > l - 1 || v < 1 || v > w - 1);
      r += !inside ? "." : edge ? "o" : fill(u, v, x, y);
    }
    rows.push(r);
  }
  return drawn(rows);
}
/** A monitor standing upright, its screen parallel to the Desk's long edge, on a stand. */
function isoMonitor() {
  const w = 14, h = 8, c = 7, g = Array.from({ length: h + w / 2 + 5 }, () => Array(w).fill("."));
  for (let x = 0; x < w; x++) {
    const top = Math.floor(x / 2);
    for (let y = top; y < top + h; y++) g[y][x] = x === 0 || x === w - 1 || y === top || y === top + h - 1 ? "o" : x + y - top === 5 || x + y - top === 6 ? "S" : "s";
  }
  const foot = Math.floor(c / 2) + h;
  g[foot][c] = g[foot + 1][c] = "o";
  for (let x = c - 3; x <= c + 3; x++) g[foot + 2 + Math.round((x - c) / 2)][x] = "o";
  return drawn(g.map((r) => r.join("")).filter((r) => r.includes("o") || r.includes("s")));
}

/** The Couch: back, seat, arms, two cushions' seams and feet (bottom at row 22). */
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
  for (const x of [8, w - 9]) for (let y = 20; y < 23; y++) out[y][x] = "o";
  return drawn(out.map((r) => r.join("")));
}

// Cold Christmas corners, from the Room themes prototype.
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
  return drawn(rows.map((r) => r.join("")));
}
export const xmasTree = scenic(xmasTreeRows(), { G: "#2f7a46", g: "#358a50", y: "#ffd34d", r: "#e5484d", b: "#7fd3f5", t: "#8a5a3b" });
export const gifts = scenic([
  "....oo.oo.............", ".....oyo..............", "..oooooyoooo..........", "..orrrryrrro..........", "..orrrryrrro...oo.oo..",
  "..oyyyyyyyyo....oyo...", "..orrrryrrro.ooooyoooo", "oooooorrrrro.obbbybbbo", "oggyggo.rrro.oyyyyyyyo", "oggyggoooooo.obbbybbbo",
  "oyyyyyo.......obbbybbbo", "oggyggo.......ooooooooo", "oggyggo...............", "ooooooo...............",
].map((r) => r.padEnd(23, ".")), { r: "#e5484d", y: "#ffd34d", g: "#3fa66b", b: "#7fd3f5" });

/** Lofi-night Room furniture. */
export const furniture = {
  /** The flag on its side is down; `mailFlag` goes up over it when a Letter has arrived. */
  mailbox: pix(
    [
      "..oooooo..",
      ".obbbbbbo.",
      "obbbbbbbbo",
      "obkkkbbbbo",
      "obbbbbbbbo",
      "obbbbbbbbo",
      "oBBBBBrrro",
      "oooooooooo",
      "...owwo...",
      "...owwo...",
      "...owwo...",
      "...oooo...",
    ],
    { b: "#5b86b5", B: "#3f6290", w: "#a8754a", r: "#c0443d" },
  ),
  /** A small envelope, by the Door while a Letter waits unread. */
  envelope: pix(["ooooooooo", "ookkkkkoo", "okokkkoko", "okkororko", "okkkkkkko", "ooooooooo"], { k: "#fbf5ef", r: "#e5484d" }),
  /** The Pantry's crate, by the house wall in the Garden. */
  pantryCrate: pix([
    "..ooo..oo...",
    ".orrroogGoo.",
    "oooooooooooo",
    "owwwwwwwwwwo",
    "oWWWWWWWWWWo",
    "owwwwoowwwwo",
    "oWWWWWWWWWWo",
    "owwwwwwwwwwo",
    "oooooooooooo",
  ], { r: "#e5484d", g: "#6fbf4a", G: "#f68a2b", w: "#c99a68", W: "#a8754a" }),
  /** The Merchant: a snail, facing into the Garden, with a shop under an awning on its shell. */
  merchant: pix([
    ".....ooooooooooo............",
    "....orrrwwwrrrwwo...........",
    "...orrrwwwrrrwwwro..........",
    "..orrrwwwrrrwwwrrro.........",
    "..orrowwwowrrowwwoo.........",
    "..oooooooooooooooo..........",
    "...oWkkkkkkkkkkWo...........",
    "...oWkkykkgkkppWo...........",
    "...oWkyyykgkpppWo...........",
    "...oWkyyykggkppWo...........",
    "..owwwwwwwwwwwwwwo...ooooo..",
    "..oooooooooooooooo..ossssso.",
    "....ohhhhhhhhhhoo...osssssso",
    "..oohhHHHHHHHhhhho..ossssmso",
    ".ohhhHhhhhhhhHHhhho.ossssso.",
    ".ohhHhhHHHHHhhhHhhhoosssso..",
    "ohhhHhHhhhhhHhhHhhhossssso..",
    "ohhhHhHhhHHhHhhHhhhosssso...",
    "ohhhHhHhhhHhHhhHhhossssso...",
    ".ohhhHhHHHhhHhHhhosssssso...",
    "..ohhhHhhhhHhhhhosssssssoo..",
    "..oooohHHHHhhhoosssssssssso.",
    ".osssssooooooosssssssssssSo.",
    "..ooooooooooooooooooooooooo..",
  ], { r: "#c0443d", w: "#fbf5ef", W: "#a8754a", k: "#4a3040", y: "#ffd34d", g: "#6fbf4a", p: "#f58fa8", h: "#e8a85c", H: "#a8632c", s: "#c9dc8a", S: "#8fa858", m: "#5a3520" }),
  /** Its eyestalks, over the head; they nod. */
  merchantEyes: pix([
    ".oo.oo.",
    "owkowko",
    "owwowwo",
    ".oo.oo.",
    ".osooso",
    ".osooso",
    ".osooso",
    ".ooooo.",
  ], { w: "#ffffff", k: "#2e1f2e", s: "#c9dc8a" }),
  /** What shows where it stops, while it is away. */
  snailTrail: pix([
    "...ttt.......ttt....",
    ".tt...tt...tt...tt.t",
    "t.......ttt.......t.",
  ], { t: "#a6cbdc" }),
  /** The Garden's Campfire, unlit: a ring of stones round stacked logs. */
  campfire: pix([
    ".....oo..oo.....",
    "....olLooLlo....",
    "..oo.olLLlo.oo..",
    ".osSo.oLLo.osSo.",
    ".oSSoolLLLloosSo.",
    "osSolLloolLloSSo",
    "osSoooossooooSSo",
    ".oosSoosSoosSoo.",
    "...oooooooooo...",
  ], { l: "#b07b4f", L: "#7c5236", s: "#c3bdb4", S: "#8b8690" }),
  /** The sign by the Pond, with a fish on it. */
  pondSign: pix([
    "oooooooooooo",
    "owwwwwwwwwwo",
    "owwkkkkwwkwo",
    "owkwkkkkkkwo",
    "owwkkkkwwkwo",
    "owwwwwwwwwwo",
    "oooooooooooo",
    ".....oWo....",
    ".....oWo....",
    ".....ooo....",
  ], { w: "#e3bd86", W: "#8a5f42", k: "#4a6d86" }),
  /** The arcade cabinet in the lower-left: where Members off playing a game stand. */
  arcade: pix(
    [
      ".oooooooooo.", ".oyyyyyyyyo.", ".oyyyyyyyyo.", ".oooooooooo.", ".oakkkkkkao.", ".oakgggkkao.", ".oakkgggkao.", ".oakkkkkkao.", ".oooooooooo.",
      "oaaaaaaaaaao", "oaaraaauaaao", "oooooooooooo", ".oaaaaaaaao.", ".oaaayyaaao.", ".oaaaaaaaao.", ".oaaaaaaaao.", ".oaaaaaaaao.", ".oooooooooo.",
    ],
    { a: "#6a4c9c", y: "#f2c14e", g: "#7fd6c2", r: "#e0605a", u: "#5aa0e0" },
  ),
  desk: pix(deskRows(), { l: "#c98d5c", d: "#8a5a3b" }),
  chair: pix(["..oooo..", ".oddddo.", ".oddddo.", ".oooooo.", ".o....o."], { d: "#8a5a3b" }),
  couch: pix(couchRows(), { c: "#d98c6a", C: "#b56d50" }),
  // The Door, both sides: the Room's back wall and the house in the Garden.
  /** The Gate between the Garden and the Farm, the same from both sides. */
  gate: pix([
    ".oo..........oo.",
    "oppo........oppo",
    "oppo........oppo",
    "oppoooooooooopPo",
    "oppwwwwwwwwwwpPo",
    "oppoowoowoowopPo",
    "opPowWowWowWopPo",
    "opPowWowWowWopPo",
    "opPwwwwwwwwwwpPo",
    "opPowWowWowWopPo",
    "opPowWowWoykopPo",
    "opPowWowWowWopPo",
    "opPwwwwwwwwwwpPo",
    "opPoowoowoowopPo",
    "opPo.oo.oo.oopPo",
    "oooo........oooo",
  ], { p: "#a8754a", P: "#7c5236", w: "#e3bd86", W: "#c99a68", y: "#ffd34d" }),
  door: pix([
    "ooooooooooooo",
    "offfffffffffo",
    "ofooooooooofo",
    "ofodddddddofo",
    "ofodcccccdofo",
    "ofodcwccsdofo",
    "ofodccccsdofo",
    "ofodsssssdofo",
    "ofodddddddofo",
    "ofodDdDdDdofo",
    "ofodDdDdDdofo",
    "ofodDdDdDdofo",
    "ofodDdDdykofo",
    "ofodDdDdDdofo",
    "ofodDdDdDdofo",
    "ofodDdDdDdofo",
    "ofodDdDdDdofo",
    "ofodDdDdDdofo",
    "ofodDdDdDdofo",
    "ofodDdDdDdofo",
    "ofodddddddofo",
    "ooooooooooooo",
  ], { f: "#d9b98c", d: "#9a5b3c", D: "#83492f", c: "#8fc4e0", s: "#5f93b8", y: "#ffd34d" }),
  refillMachine: pix([
    "..oooooooooo..", ".obbbbbbbbbbo.", ".obkkkkkkkkbo.", ".obkrkkgkkkbo.", ".obkkkkkkkkbo.", ".obbbbbbbbbbo.", ".obbbbBBbbbbo.",
    ".obbboooobbbo.", ".obbbo..obbbo.", ".obbbo..obbbo.", ".obbbowwobbbo.", ".obbbowwobbbo.", ".obbbooooobbo.", ".obbbbbbbbbbo.",
    ".oBBBBBBBBBBo.", ".oooooooooooo.",
  ], { b: "#c9583c", B: "#9b3f2a", r: "#ff6b6b", g: "#8fd18a" }),
  waterStation: pix([
    // The jug: a neck, then tall straight sides, so it reads as a bottle, not a ball.
    "....oo....", "...oooo...", "..osssso..", ".osswssso.", ".osswssso.", ".osssssso.", ".osssssso.", ".osssssso.", "..osssso..", "..oooooo..",
    ".oggggggo.", ".ogoooogo.",
    ".ogobbogo.", ".ogoooogo.", ".oggggggo.", ".oggggggo.", ".oggggggo.", ".oggggggo.", ".oooooooo.",
  ], { s: "#9ad8f2", g: "#e8e2d6", b: "#4d7ce5" }),
  tallPlant: scenic([
    "...g..g.....", "..ggg.gg..g.", ".gGgggGgggg.", "ggGggggGgg..", ".gggGgggGgg.", "..gggggggg..", ".gGgg.ggGgg.", "gggg..gggggg",
    ".g...gg..gg.", "......g.....", "......g.....", ".....g......", "..oooooooo..", "..otttttto..", "...otttttto.", "...otttttto.",
    "....otttto..", "....oooooo..",
  ].map((r) => r.padEnd(12, ".")), { g: "#5fae5a", G: "#3d7f3f", t: "#c9724a" }),
  // The Collection's tome, floating: a violet-black cover with gold corners and a clasp plate (12x14).
  book: pix([
    "oooooooooooo", "oGPPPPPPPPGo", "oPQQQQQQQQPo", "oPQPPPPPPQPo", "oPQPPGGPPQPo", "oPQPGGGGPQPo", "oPQPPGGPPQPo",
    "oPQPPPPPPQPo", "oPQQQQQQQQPo", "oPPPPGGPPPPo", "oGPPGggGPPGo", "oWWWWWWWWWWo", "osssssssssso", "oooooooooooo",
  ], { P: "#2e2147", Q: "#4d3a78", G: "#e0b83c", g: "#8a6416", W: "#e6dccb", s: "#b8a98c" }),
  // The tome's effects, with no outline: the rune circle under it (bright when there is a new find), and its sparks.
  tomeRunes: pix([
    "......rrrrrRrrrr......", "...rRr..........rrr...", ".rrr..qqq....qqq..rrr.", "rrr..q..........q..rrr", "Rr..qq..........qq..rR",
    "rrr..q..........q..rrr", ".rrr..qqq....qqq..rrr.", "...rrr..........rRr...", "......rrrrrRrrrr......",
  ], { r: "rgba(150,120,255,.42)", q: "rgba(150,120,255,.22)", R: "rgba(200,180,255,.7)" }),
  tomeRunesNew: pix([
    "......rrrrrRrrrr......", "...rRr..........rrr...", ".rrr..qqq....qqq..rrr.", "rrr..q..........q..rrr", "Rr..qq..........qq..rR",
    "rrr..q..........q..rrr", ".rrr..qqq....qqq..rrr.", "...rrr..........rRr...", "......rrrrrRrrrr......",
  ], { r: "rgba(190,150,255,.8)", q: "rgba(190,150,255,.5)", R: "#f3e7ff" }),
  tomeSpark: pix([".y.", "yYy", ".y."], { y: "rgba(255,226,122,.55)", Y: "#fff2b0" }),
  tomeSparkDot: pix(["y"], { y: "#ffe27a" }),
  // The Radio Break Activity's radio, a boombox: handle, two speakers, and a tuning dial over the tape deck.
  radio: pix([
    "...ooooooooooo...", "...o.........o...",
    "ooooooooooooooooo", "ossssyyyryyysssso", "osskkssssssskksso", "oskggkoooookggkso", "oskggkowkwokggkso", "osskksooooosskkso", "oSSSSSSSSSSSSSSSo", "ooooooooooooooooo",
  ], { s: "#b9c0cc", S: "#7f8896", k: "#33303f", g: "#6f7787", y: "#ffc65c", r: "#e5484d" }),
  football: pix(["..ooo..", ".owwwo.", "owkwkwo", "owwkwwo", "owkwkwo", ".owwwo.", "..ooo.."]),
  // The Games table: a green board with a few pieces on it, on a low wooden table.
  gamesTable: pix([
    "..oooooooooooooo..",
    "..ogGgkgGgGgGgGo..",
    ".oGgGgGkwkgGgGgGo.",
    ".ogGgGgGkwGgwgGgo.",
    "oooooooooooooooooo",
    "owwwwwwwwwwwwwwwwo",
    "oooooooooooooooooo",
    ".oWo..........oWo.",
    ".oWo..........oWo.",
    ".ooo..........ooo.",
  ], { g: "#3f9b6a", G: "#358459", k: "#33303f", w: "#fff6e0", W: "#8a5f42" }),
};

/** What sits on every Desk besides the Mug and Water Bottle (those are drawn with a CSS fill). */
export const deskProps = {
  monitor: pix(isoMonitor(), { s: "#7fd3f5", S: "#d4f3ff" }),
  keyboard: pix(isoRect(11, 4, (_u, _v, x, y) => ((x + y) % 2 ? "k" : "w"))),
  mouse: pix(["ooo", "owo", "ooo"]),
  // An open notebook lying flat: two pages either side of the spine, with a few written lines.
  notebook: pix(isoRect(9, 6, (u, v) => (Math.abs(u - 4.5) < 0.6 ? "o" : Math.round(v) % 2 === 0 && Math.abs(u - 4.5) > 1.5 ? "g" : "w")), { w: "#e6c99a", g: "#a8794e" }),
  plant: pix(["..g.g..", ".ggggg.", "ggGgGgg", ".ggggg.", "..ggg..", "...g...", "ooooooo", ".ottto.", ".ottto.", "..ooo.."], { g: "#5fae5a", G: "#3d7f3f", t: "#c9724a" }),
};

/**
 * A birthday: the cake on the Desk, and the bunting strung under its front edge and right end, drawn for the
 * left-hand Desk over the Desk drawing (a right-hand Desk mirrors both).
 */
export const partyArt = {
  cake: pix(["...y...", "...r...", ".oorooo", "owwwwwo", "opwpwpo", "occccco", "oqqqqqo", ".ooooo."], { y: "#ffd34d", r: "#e5484d", c: "#e2ae6e", q: "#f58fa8" }),
  banner: pix(bannerRows(), { y: "#ffd34d", r: "#e5484d", u: "#5fb7e5", g: "#5fae5a" }),
};
/** Two strings of flags, tied leg to leg just under the Desk top's side. */
function bannerRows() {
  const g = Array.from({ length: DESK_H }, () => Array(DESK_W).fill("."));
  const set = (x: number, y: number, c: string) => g[y]?.[x] !== undefined && (g[y][x] = c);
  const [left, mid, right] = [iso(0, DESK_SHORT), iso(DESK_L, DESK_SHORT), iso(DESK_L, 0)];
  let flag = 0;
  for (const [a, b] of [[left, mid], [mid, right]]) {
    const at = (x: number) => {
      const t = (x - a.x) / (b.x - a.x);
      // 4px under the top's edge, sagging 2px more in the middle.
      return Math.round(a.y + (b.y - a.y) * t + 4 + 8 * t * (1 - t));
    };
    for (let x = Math.ceil(a.x); x <= Math.floor(b.x); x++) set(x, at(x), "o");
    for (let x = Math.ceil(a.x) + 1; x + 2 < b.x; x += 5) {
      const c = "ryug"[flag++ % 4];
      for (let i = 0; i < 3; i++) set(x + i, at(x + i) + 1, c), set(x + i, at(x + i) + 2, c);
      set(x + 1, at(x + 1) + 3, c);
    }
  }
  return drawn(g.map((r) => r.join("")));
}

/**
 * Working motions at the Desk (C1): one paw overlay shared by every Base (b is the Base colour), as a 2-frame
 * loop, plus prop frames. Drawn for the left-hand Desk; a right-hand Desk's overlay is mirrored.
 */
// A Dish on a Desk, by the portions left (1 to 3), seen a little from above. The food takes the Dish's own colour, with some greens.
const greens = { g: "#5fae57", G: "#3f8a45" };
export const plateArt = [
  pix(["..oooooo..", ".obbgGwwo.", "owbbGgwwwo", "owwgwwwwwo", ".owwwwwwo.", "..oooooo.."], greens),
  pix(["..oooooo..", ".obbgGbbo.", "owbbGgbbwo", "owwgwwgwwo", ".owwwwwwo.", "..oooooo.."], greens),
  pix(["..oooooo..", ".obbgGbbo.", "owbbGgbbwo", "owwgbbgwwo", ".owwbbwwo.", "..oooooo.."], greens),
];
export const emptyPlate = pix(["..oooooo..", ".owwwwwwo.", "owwwwwwwwo", "owwwwwwwwo", ".owwwwwwo.", "..oooooo.."]);
export const motionArt = {
  spoon: pix([".obbo.", "obwbbo", "osssso", ".osso.", ".so...", "so...."], { s: "#dfe8f0" }),
  // Facing right, toward the Desk (mirrored on a right-hand Desk): one paw forward, then the other.
  /** One paw, wrist on the left. The scene draws two (far and near) in a 5x4 box; CSS bobs them out of step (see .wrist in style.css). */
  paw: pix(["bbbo", "ooo."]),
  page: [pix(["..o", ".ow", "oww"]), pix(["o..", "wo.", "wwo"])],
  // The watering can, its spout toward the plant; the second frame pours.
  can: [
    pix(["....oo..", "...o..o.", "o.oSSSSo", "ooSSSSSo", "..oSSSSo", "...oooo."], { S: "#7fa8b8" }),
    pix(["....oo..", "oo.o..o.", ".ooSSSSo", "..oSSSSo", "u.oSSSSo", "u..oooo."], { S: "#7fa8b8", u: "#5fb7e5" }),
  ],
};

const bell = ["................", ".......oo.......", "......oyyo......", ".....oyyyyo.....", "....oywyyyyo....", "....oywyyyyo....", "....oywyyyyo....", "....oyyyyyyo....", "...oywyyyyyYo...", "...oyyyyyyyYo...", "..oyyyyyyyyYYo..", ".oYYYYYYYYYYYYo.", ".oooooooooooooo.", "......oYYo......", ".......oo.......", "................"];

export const icons = {
  // The top bar's bell, 16x16: dull with nothing new, gold with something.
  bell: pix(bell, { y: "#a39c93", Y: "#7d766e", w: "#bdb6ac" }),
  bellNew: pix(bell, { y: "#ffd34d", Y: "#e0a92a" }),
  // The music button's beamed eighth notes, 12x15, and what is drawn over them on the same grid: a strike for off,
  // three dots for loading, a "!" for a track that didn't load.
  notes: pix(["........bbbb", ".....bbbbbbb", "...bbbbbbbbb", "...bbbbbb..b", "...bbb.....b", "...b.......b", "...b.......b", "...b.......b", "...b.......b", "...b.......b", ".bbb.....bbb", "bbbb....bbbb", "bbbb....bbbb", ".bb......bb.", "............"]),
  notesStrike: pix(["..........bb", ".........bb.", ".........bb.", "........bb..", ".......bb...", ".......bb...", "......bb....", ".....bb.....", ".....bb.....", "....bb......", "....bb......", "...bb.......", "..bb........", "..bb........", ".bb........."]),
  notesDots: pix(["............", "............", "............", "............", "............", "............", "............", ".....b.b.b..", "............", "............", "............", "............", "............", "............", "............"]),
  notesFail: pix(["............", "............", "............", "............", "............", ".....rr.....", ".....rr.....", ".....rr.....", ".....rr.....", "............", ".....rr.....", ".....rr.....", "............", "............", "............"], { r: "#e5484d" }),
  // The sound button's speaker, on the notes' grid.
  speaker: pix(["............", "............", ".....b......", "....bb...b..", "...bbb....b.", "bbbbbb.b..b.", "bbbbbb..b.b.", "bbbbbb..b.b.", "bbbbbb..b.b.", "bbbbbb.b..b.", "...bbb....b.", "....bb...b..", ".....b......", "............", "............"]),
  // The game bar's speech bubble, 16x14.
  chat: pix([
    "..oooooooooooo..", ".owwwwwwwwwwwwo.", "owwwwwwwwwwwwwwo", "owwwwwwwwwwwwwwo", "owwwoowwoowwoowo", "owwwoowwoowwoowo", "owwwwwwwwwwwwwwo", "owwwwwwwwwwwwwwo",
    ".owwwwwwwwwwwwo.", "..ooowwwoooooo..", "....owwo........", "....owo.........", "....oo..........", "................",
  ]),
  // A small phone, 4x6: screen and a chin.
  phone: pix(["oooo", "osso", "osso", "osso", "oooo", "oooo"], { s: "#8fd3ff" }),
  // A desktop, 11x7: monitor on a stand, and a CPU tower with a power light.
  desktop: pix(["ooooooo.ooo", "ossssso.ogo", "ossssso.olo", "ossssso.ogo", "ooooooo.ogo", "...o....ogo", "..ooo...ooo"], { s: "#8fd3ff", g: "#9babb2", l: "#1ebc73" }),
  // A Mug, 7x7; its fill is drawn by CSS from the level.
  mug: pix(["o....o.", "o....oo", "o....o.o", "o....oo", "o....o.", ".oooo..", "......."]),
  // A Water Bottle, 4x8; its fill is drawn by CSS from the level.
  bottle: pix([".oo.", "oooo", "o..o", "o..o", "o..o", "o..o", "o..o", "oooo"]),
  // Small chrome icons (currentColor via `b`).
  gear: pix(["..b.b..", ".bbbbb.", "bb...bb", ".b...b.", "bb...bb", ".bbbbb.", "..b.b.."]),
  moreVert: pix([".b.", ".b.", "...", ".b.", ".b.", "...", ".b.", ".b."]),
  help: pix([".bbb.", "b...b", "...b.", "..b..", "..b..", ".....", "..b.."]),
  close: pix(["b...b", ".b.b.", "..b..", ".b.b.", "b...b"]),
  resetZoom: pix(["bbb.bbb", "b.....b", "b.b.b.b", ".......", "b.b.b.b", "b.....b", "bbb.bbb"]),
  zzz: pix(["bbbb..", "..b...", ".b....", "bbbb..", "...bbb", "....b.", "...bbb"]),
  // Pixelated Spotify badge, 10x10.
  spotify: pix(
    [
      "..oooooo..",
      ".oggggggo.",
      "ogggbbgggo",
      "oggbbbbggo",
      "ogggbbgggo",
      "oggbbbbbgo",
      "oggggggggo",
      "ogggbbbggo",
      ".oggggggo.",
      "..oooooo..",
    ],
    { g: "#1ed760", b: "#15111a" },
  ),
};

// Action and Reaction icons, 16x16, drawn like the usual emoji. b is currentColor, so a Reaction's
// arrow takes the CSS colour. Heart, water, marshmallow and the hug's face are the first 8x8 drawings
// doubled. Faces share one disc (y) and draw their features over it.
const face = { y: "#ffd34d", Y: "#e0a92a", u: "#5fb7e5" };
const skin = { h: "#f5c06a", H: "#c98b3a" };
const lips = { r: "#e5484d", R: "#a8303a" };

/** Each pixel doubled: an 8x8 drawing as 16x16. */
const x2 = (rows: string[]) => rows.flatMap((r) => [[...r].map((c) => c + c).join(""), [...r].map((c) => c + c).join("")]);
/** `layer` drawn over `base`; "." in the layer keeps the base pixel. */
const over = (base: string[], layer: string[]) => base.map((r, y) => [...r].map((c, x) => (layer[y]?.[x] && layer[y][x] !== "." ? layer[y][x] : c)).join(""));
/** A round yellow face, shaded at the lower right. */
const disc = [
  ".....oooooo.....", "...ooyyyyyyoo...", "..oyywyyyyyyyo..", ".oyywyyyyyyyyyo.", ".oyyyyyyyyyyyyo.", "oyyyyyyyyyyyyyyo",
  "oyyyyyyyyyyyyyyo", "oyyyyyyyyyyyyyyo", "oyyyyyyyyyyyyyyo", "oyyyyyyyyyyyyyYo", "oyyyyyyyyyyyyyYo", ".oyyyyyyyyyyyYo.",
  ".oyyyyyyyyyyYYo.", "..oyyyyyyyyYYo..", "...ooyyyyYYoo...", ".....oooooo.....",
];
const _ = "................";
/** An open hand, fingers up, 7 wide; the right one is mirrored. */
const hand = [".o.o.o.", "ohohoho", "ohHhHho", "ohhhhho", "ohhhhho", "ohhhhho", ".ohhho.", "..ooo.."];
const hands = [...Array(8).fill(_), ...hand.map((r) => r + ".." + [...r].reverse().join(""))];

/** Icons and labels for Virtual Actions and Reactions. */
export const actionArt: Record<string, { icon: string; label: string }> = {
  smile: { label: "Smile", icon: pix(over(disc, [_, _, _, _, _, "....kk....kk....", "....kk....kk....", "....kk....kk....", _, "..pp........pp..", "...k........k...", "....k......k....", ".....kkkkkk.....", _, _, _]), face) },
  heart: { label: "Heart", icon: pix(x2([".oo..oo.", "owroorro", "orrrrrro", "orrrrrro", ".orrrro.", "..orro..", "...oo...", "........"]), lips) },
  hug: {
    label: "Hug",
    icon: pix(over(x2(["..oooo..", ".oyyyyo.", "oyoyyoyo", "oyyyyyyo", "oyyooyyo", "oyyyyyyo", ".oyyyyo.", "..oooo.."]), hands), { ...face, ...skin }),
  },
  kiss: {
    label: "Kiss",
    icon: pix([
      _, _, _, "...oooo..oooo...", "..orrrroorrrro..", ".orwrrrrrrrrrro.", "orwrrrrrrrrrrrro", "oRRRRRRRRRRRRRRo",
      ".oooooooooooooo.", "orrrrrrrrrrrrrro", "orrrrrrrrrrrrrro", ".orrrrrrrrrrrro.", "..oRRrrrrrrRRo..", "...oooooooooo...", _, _,
    ], lips),
  },
  "drink-water": { label: "Drink water", icon: pix(x2(["...oo...", "..ouuo..", ".ouuuuo.", "ouuuuuuo", "ouwuuuuo", "ouwuuuuo", ".ouuuuo.", "..oooo.."]), face) },
  marshmallow: { label: "Marshmallow", icon: pix(x2(["........", "..oooo..", ".owwwwo.", "oggwwggo", "owwwwwwo", "owwwwwwo", ".owwwwo.", "..oooo.."]), { g: "#e8d0dc" }) },
  aww: { label: "Aww", icon: pix(over(disc, [_, _, _, "...kk......kk...", _, "...kkk....kkk...", "...kwk....kwk...", "...kkk....kkk...", "...uuu....uuu...", "....u......u....", "....u......u....", "......kkkk......", ".....k....k.....", _, _, _]), face) },
  haha: { label: "Haha", icon: pix(over(disc, [_, _, _, _, "...k........k...", "....kk....kk....", "...k........k...", _, "...kkkkkkkkkk...", "...kwwwwwwwwk...", "....kkkkkkkk....", ".....kppppk.....", "......kkkk......", _, _, _]), face) },
  thanks: {
    label: "Thanks",
    icon: pix([
      _, ".......oo.......", "......ohHo......", "......ohHo......", ".....ohhHho.....", ".....ohhHho.....", "....ohhhHhho....", "....ohhhHhho....",
      "...ohhhhHhhho...", "...ohhhhHhhho...", "..ohhhhhHhhhho..", "..ohhhhoohhhho..", "..oSSSSooSSSSo..", "..oSSSSooSSSSo..", "..oooooooooooo..", _,
    ], { ...skin, S: "#4d7ce5" }),
  },
  "return-it": {
    label: "Return it",
    icon: pix([
      _, _, "....b...........", "...bb...........", "..bbbbbbbbbb....", ".bbbbbbbbbbbb...", "..bbbbbbbbbbbb..", "...bb.......bbb.",
      "....b........bb.", ".............bb.", ".............bb.", "............bbb.", "....bbbbbbbbbb..", "....bbbbbbbbb...", _, _,
    ]),
  },
};

/** Tower wood: light top edge and body for blocks seen end-on and side-on, a dark seam, and the shadow in a pulled block's hole. */
export const TOWER_WOOD = { endTop: "#f0c890", end: "#d39a5c", sideTop: "#f6d6a4", side: "#e2ae6e", seam: "#8a5a32", hole: "#3b2618" };
/** One Tower layer is 2px tall; a block is 3px wide. */
export const TOWER_BLOCK = { w: 3, h: 2 };
/**
 * The Tower from the front, from its layers string (bottom first, a bitmask per layer: 4 left, 2 middle, 1 right).
 * Even layers show three block ends, odd layers the long sides, so it reads as a crisscross stack.
 */
export function towerArt(layers: string): string {
  const { w, h } = TOWER_BLOCK, W = w * 3 + 2, H = layers.length * h + 1, c = TOWER_WOOD;
  let rects = "";
  const rect = (x: number, y: number, ww: number, hh: number, fill: string) => (rects += `<rect x="${x}" y="${y}" width="${ww}" height="${hh}" fill="${fill}"/>`);
  [...layers].forEach((d, i) => {
    const m = Number(d), y = H - 1 - (i + 1) * h, end = i % 2 === 0;
    for (let s = 0; s < 3; s++) {
      const x = 1 + s * w;
      if (!(m & (4 >> s))) {
        rect(x, y, w, h, c.hole);
        continue;
      }
      rect(x, y, w, h, end ? c.end : c.side);
      rect(x, y, w, 1, end ? c.endTop : c.sideTop);
      if (end) rect(x + w - 1, y + 1, 1, 1, c.seam);
    }
    // Ink sides.
    rect(0, y, 1, h, ink);
    rect(W - 1, y, 1, h, ink);
  });
  rect(0, H - 1, W, 1, ink);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}
/** One loose block on the floor after a fall. */
export const towerBlockArt = pix(["ooooo", "oyyyo", "oxxxo", "ooooo"], { y: TOWER_WOOD.sideTop, x: TOWER_WOOD.side });

/** The game icon over a Character off playing a game. */
export const gameBadges = {
  tower: pix(["ooooooo", "oyyyyyo", "ooooooo", "oxoxoxo", "ooooooo", "oyyyyyo", "ooooooo"], { y: "#f6d6a4", x: "#d39a5c" }),
  hop: pix(["..ooo..", ".orrro.", "..ooo..", "...o...", "ooooooo", "oaaaaao", "ooooooo"], { r: "#e0605a", a: "#6a4c9c" }),
  flick: pix(["..ooo..", ".owwwo.", "owwowwo", "owooowo", "owwowwo", ".owwwo.", "..ooo.."], { w: "#f4f1e8" }),
  pool: pix(["..ooo..", ".ooooo.", "oooowoo", "ooowwwo", "oooowoo", ".ooooo.", "..ooo.."], { w: "#f4f1e8" }),
};
