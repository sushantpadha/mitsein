// PROTOTYPE, dev only: three masked-tyrant themes to choose between. Open `?sandbox=proto-eclipse`, `proto-moth`
// or `proto-stormglass`. Nothing here is saved or in the wardrobe; the winner becomes a real theme and the rest goes.
import { anchors, pix, scenic, type BaseName } from "./assets";
import { COUCH, ROOM_H, ROOM_W, WALL } from "./desk-layout";
import { h } from "./dom";
import { weatherSlot } from "./weather-view";

export type Proto = "eclipse" | "moth" | "stormglass";
const kinds: Proto[] = ["eclipse", "moth", "stormglass"];
/** The prototype the page asks for, if any. */
export const proto = (): Proto | undefined => kinds.find((k) => new URLSearchParams(globalThis.location?.search).get("sandbox") === `proto-${k}`);

const pad = (top: number, rows: string[]) => [...Array(top).fill("................"), ...rows];
const collar = (c: string, C: string, g: string) =>
  pix(pad(10, ["..c.........c...", "..ccc.....ccc...", "..cCccgggccCc...", "..cCCc...cCCc...", "..cCC.....CCc..."]), { c, C, g });

/** Each one's mask (drawn on the octopus, eyes at rows 6-7) and collar (drawn on the cat). */
const looks: Record<Proto, { mask: string; collar: string }> = {
  // A black sun in a gold corona, with two embers for eyes.
  eclipse: {
    mask: pix(
      pad(1, [".......y........", "....y..y..y.....", ".....yyyyy......", "...yyDDDDDyy....", "..yDDDDDDDDDy...", "..yDEEDDDEEDy...", "..yDDEDDDEDDy...", "..yDDDDDDDDDy...", "...yyDDDDDyy....", ".....yyyyy......"]),
      { y: "#f2b63d", D: "#17122b", E: "#ff6a3d" },
    ),
    collar: collar("#4a3f8f", "#2b2459", "#f2b63d"),
  },
  // An ivory moth: the wing spots are the eyes, the antennae the crown.
  moth: {
    mask: pix(
      pad(1, ["..m.........m...", "...m.m...m.m....", "....mm...mm.....", "..ooooo.ooooo...", ".oiiiiioiiiiio..", ".oitttiiitttio..", ".oitktiiitktio..", "..oitttitttio...", "...oiiiiiiio....", "....ooiiioo....."]),
      { m: "#c98a4a", i: "#f3e6cb", t: "#2fa7a0" },
    ),
    collar: collar("#a8486a", "#6d2a47", "#f3e6cb"),
  },
  // Broken porcelain mended with gold: closed eyes and one violet tear.
  stormglass: {
    mask: pix(
      pad(3, ["....ooooooo.....", "...owwwgwwwo....", "..owwwggwwwwo...", "..owkkkgwkkko...", "..owwwwggwwvo...", "..owwwwwgwwvo...", "...owwwwggwo....", "....owkkwwo.....", ".....ooooo......"]),
      { g: "#e0a83a", v: "#8f5cf0" },
    ),
    collar: collar("#3b4668", "#222a44", "#e0a83a"),
  },
};

/** What a Character wears in the prototype: collar first, mask over it. */
export function protoOutfit(p: Proto, base: BaseName): { svg: string; at: [number, number] }[] {
  const { at } = anchors[base];
  return [{ svg: looks[p].collar, at: at.neck }, { svg: looks[p].mask, at: at.face }];
}

/** Two corner props a theme, standing where the tall plants do and no wider, so no walk changes. */
export const protoProps: Record<Proto, [{ name: string; svg: string }, { name: string; svg: string }]> = {
  eclipse: [
    {
      name: "orrery",
      svg: scenic(
        ["....yy......", "..yy..yy..r.", ".y......y...", "y..oooo..y..", "y.oSSSSo..y.", "b.oSLSSo..y.", "y.oSSSSo..y.", "y..oooo..y..", ".y......yy..", "..yy..yy.b..", "....yy......", ".....y......", ".....y......", "....yyy.....", ".....y......", ".....y......", "...ooooo....", "..oBBBBBo...", ".oBBBBBBBo..", ".ooooooooo.."],
        { y: "#d9a441", S: "#f08a3c", L: "#ffe0a0", r: "#d84f5f", b: "#6fb3e8", B: "#5a4391" },
      ),
    },
    {
      name: "telescope",
      svg: scenic(
        [".........oo.", ".......ooyyo", ".....ooyyyyo", "...ooYYYyyo.", ".ooyyYYYoo..", "oyyyyyoo....", "oyyyoo......", ".ooooto.....", "....oto.....", "....oto.....", "...ottto....", "...oto.to...", "..oto.oto...", "..ot...to...", ".oto...oto..", ".oo.....oo.."],
        { y: "#d9a441", Y: "#6b52b0", t: "#8a5a3b" },
      ),
    },
  ],
  moth: [
    {
      name: "moth lantern",
      svg: scenic(
        ["....oooo....", "...o....o...", "..oooooooo..", "..oBBBBBBo..", ".oggggggggo.", ".ogmggggmgo.", ".ogmmggmmgo.", ".oggmkkmggo.", ".ogmmkkmmgo.", ".ogmgkkgmgo.", ".oggggggggo.", "..oBBBBBBo..", "...oooooo...", ".....BB.....", ".....BB.....", ".....BB.....", "....oBBo....", "...oBBBBo...", "..oooooooo.."],
        { B: "#8a5a3b", g: "#ffd98a", m: "#c0587c" },
      ),
    },
    {
      name: "cocoon",
      svg: scenic(
        ["...oooooo...", "..oBo..oBo..", "..oBo...ooo.", "..oBo..oiio.", "..oBo..oIio.", "..oBo.oiiiio", "..oBo.oIIiio", "..oBo.oiitio", "..oBo.oiIIio", "..oBo.oiiiio", "..oBo..oIio.", "..oBo..oiio.", "..oBo...oo..", "..oBo.......", "..oBo.......", ".oBBBo......", "oBBBBBo.....", "ooooooo....."],
        { B: "#8a5a3b", i: "#f3e6cb", I: "#cdb78f", t: "#2fa7a0" },
      ),
    },
  ],
  stormglass: [
    {
      name: "mended urn",
      svg: scenic(
        [".....v......", "....vVv.....", "...vVVVv....", "....vVv.....", "..oooooooo..", "..owwgwwwo..", "...owgwwo...", "...owwgwo...", "..owwwgwwo..", ".owwwggwwwo.", ".owwggwwwWo.", ".owwgwwwWWo.", ".owwggwwWWo.", "..owwgwWWo..", "...owgWWo...", "....oggo....", "...owwWWo...", "..oooooooo.."],
        { v: "#8f5cf0", V: "#d9c2ff", g: "#e0a83a", W: "#c6c3d6" },
      ),
    },
    {
      name: "stopped clock",
      svg: scenic(
        [".....oo.....", "....osso....", "...osssso...", "..osssssso..", "..oswwwwso..", "..owwwgwwo..", "..owwggwwo..", "..owwwwwwo..", "..oswwwwso..", "..osssssso..", "..osgssgso..", "..ossggsso..", "..ossggsso..", "..ossvvsso..", "..ossvvsso..", "..osssssso..", ".osssssssso.", ".oooooooooo."],
        { s: "#46527a", g: "#e0a83a", v: "#8f5cf0" },
      ),
    },
  ],
};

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

const WIN = { x: 52, y: 4, w: 72, h: 28 };

/** The Eclipse Observatory: a domed window on a black sun, and a star chart inlaid in the floor. */
function eclipse() {
  const dome = { borderRadius: "36px 36px 0 0" };
  return [
    bg({ inset: "0", background: "repeating-conic-gradient(#2d2750 0 25%,#332c5a 0 50%) 0 0/24px 24px" }),
    dots(0, 0, "#8d7fd0", [[14, 60], [38, 84], [66, 58], [88, 74], [112, 60], [140, 86], [160, 66], [20, 108], [156, 112], [88, 98], [48, 138], [120, 138]]),
    wall("repeating-linear-gradient(90deg,#221c44 0 21px,#3a3070 21px 22px)", "#d9a441"),
    at(WIN.x, WIN.y, WIN.w, WIN.h, { ...dome, background: "radial-gradient(circle at 50% 55%,#ffb04a 0 11px,#c0483f 16px,#5a2352 25px,#1a1236 38px)" }),
    halftone(WIN.x, WIN.y, WIN.w, WIN.h, "rgba(20,12,40,.55)", dome),
    inked("#120e26"),
    weatherSlot("sky", WIN, "lofi"),
    // The sun's rays, then the moon over it.
    at(WIN.x, WIN.y, WIN.w, WIN.h, { ...dome, background: "repeating-conic-gradient(from 4deg at 50% 55%,rgba(255,226,150,.4) 0 5deg,transparent 5deg 30deg)" }),
    at(78, 9, 20, 20, { borderRadius: "50%", background: "#0d0a1c", boxShadow: "0 0 0 1px #ffe6a8, 0 0 6px 1px #ffb04a" }),
    weatherSlot("air", WIN, "lofi"),
    at(WIN.x - 2, WIN.y - 2, WIN.w + 4, WIN.h + 4, { borderRadius: "38px 38px 0 0", border: "2px solid #d9a441" }),
    weatherSlot("sill", { x: WIN.x, y: 30, w: WIN.w, h: 4 }, "lofi"),
    weatherSlot("label", WIN, "lofi"),
    rug(96, 34, { borderRadius: "50%", background: "#1f1940", boxShadow: "inset 0 0 0 1px #d9a441, inset 0 0 0 4px #1f1940, inset 0 0 0 5px #6b52b0" }),
    light("radial-gradient(circle at 50% 14%,rgba(255,150,70,.3),transparent 50%)"),
  ];
}

/** The Moth Archive: shelves of drawers and glowing jars round a crescent window, on a plum and ochre floor. */
function moth() {
  const win = { x: 74, y: 4, w: 28, h: 28 };
  const shelf = (x: number) => [
    at(x, 4, 28, 29, { background: "#3a1f2b", boxShadow: "0 0 0 1px #8a5a3b" }),
    ...[12, 22, 32].map((y) => at(x, y, 28, 1, { background: "#8a5a3b" })),
    ...[6, 16, 26].flatMap((y, r) =>
      [2, 7, 12, 17, 22].map((dx, i) => {
        const lit = (i + r * 2 + (x > 90 ? 1 : 0)) % 3;
        return at(x + dx, y, 4, 6, lit === 0 ? { background: "#ffd98a", boxShadow: "0 0 3px #ffb84a", borderRadius: "1px 1px 0 0" } : { background: lit === 1 ? "#2f7f7c" : "#b0647c" });
      }),
    ),
  ];
  return [
    bg({ inset: "0", background: "repeating-linear-gradient(45deg,#6a3a4a 0 8px,#613343 8px 16px)" }),
    wall("linear-gradient(#55293c 75%,#43202f 75%)", "#2b1420"),
    inked("#1f0e17"),
    ...shelf(43),
    ...shelf(105),
    at(win.x, win.y, win.w, win.h, { borderRadius: "50%", background: "linear-gradient(#1d3b52,#3f7f86)" }),
    halftone(win.x, win.y, win.w, win.h, "rgba(251,238,196,.35)", { borderRadius: "50%" }),
    weatherSlot("sky", win, "lofi"),
    at(80, 9, 15, 15, { borderRadius: "50%", boxShadow: "inset 4px -2px 0 0 #fbeec4" }),
    weatherSlot("air", win, "lofi"),
    at(win.x - 2, win.y - 2, win.w + 4, win.h + 4, { borderRadius: "50%", border: "2px solid #c98a4a" }),
    weatherSlot("label", win, "lofi"),
    // A moth-wing rug: four soft wings with an eyespot on each side.
    rug(100, 32, {
      background:
        "radial-gradient(circle at 12% 45%,#1d1a2b 0 2px,#2fa7a0 2px 5px,transparent 5px),radial-gradient(circle at 88% 45%,#1d1a2b 0 2px,#2fa7a0 2px 5px,transparent 5px),linear-gradient(90deg,#e6cf9f,#c98a4a 50%,#e6cf9f)",
      clipPath: "polygon(0 12%,28% 0,50% 22%,72% 0,100% 12%,95% 62%,76% 100%,50% 82%,24% 100%,5% 62%)",
    }),
    light("radial-gradient(circle at 34% 14%,rgba(255,190,100,.24),transparent 36%),radial-gradient(circle at 68% 14%,rgba(255,190,100,.24),transparent 36%)"),
  ];
}

/** The Stormglass Court: three tall windows on a violet storm, over pale stone mended with gold. */
function stormglass() {
  const crack = (points: string) => bg({ left: "0", top: `${WALL}px`, width: `${ROOM_W}px`, height: `${ROOM_H - WALL}px`, background: "#d9a441", clipPath: `polygon(${points})` });
  const panes = [46, 76, 106].map((x) => ({ x, y: 4, w: 24, h: 29 }));
  const arch = { borderRadius: "12px 12px 0 0" };
  return [
    bg({ inset: "0", background: "repeating-linear-gradient(0deg,transparent 0 21px,#a5a6bd 21px 22px),repeating-linear-gradient(90deg,#bfc0d2 0 21px,#a5a6bd 21px 22px)" }),
    crack("0 30%,18% 38%,30% 33%,46% 47%,45% 49%,30% 35%,18% 40%,0 32%"),
    crack("100% 18%,86% 30%,78% 28%,64% 44%,65% 46%,78% 30%,86% 32%,100% 20%"),
    crack("44% 47%,48% 62%,45% 76%,46.5% 76%,49.5% 62%,45.5% 47%"),
    wall("linear-gradient(#2a3352,#1f2740)", "#d9a441"),
    inked("#10152a"),
    ...panes.flatMap((p) => [
      at(p.x, p.y, p.w, p.h, { ...arch, background: "linear-gradient(#251a4d,#6a42a8 60%,#c08be0)" }),
      halftone(p.x, p.y, p.w, p.h, "rgba(37,26,77,.6)", arch),
      weatherSlot("sky", p, "lofi"),
    ]),
    at(84, 5, 9, 26, { background: "#fff3c4", clipPath: "polygon(55% 0,80% 0,55% 38%,90% 38%,25% 100%,42% 52%,10% 52%)" }),
    at(52, 7, 6, 16, { background: "#d9c2ff", clipPath: "polygon(55% 0,80% 0,55% 38%,90% 38%,25% 100%,42% 52%,10% 52%)" }),
    ...panes.flatMap((p) => [
      weatherSlot("air", p, "lofi"),
      at(p.x - 1, p.y - 1, p.w + 2, p.h + 2, { borderRadius: "13px 13px 0 0", border: "1px solid #e8e2f2" }),
      at(p.x + 11.5, p.y, 1, p.h, { background: "#e8e2f2" }),
    ]),
    weatherSlot("label", { x: 46, y: 4, w: 84, h: 29 }, "lofi"),
    rug(92, 28, { background: "#3b2a6b", boxShadow: "inset 0 0 0 1px #2a1d4f, inset 0 0 0 2px #d9a441" }),
    light("radial-gradient(circle at 50% 0%,rgba(170,120,255,.28),transparent 55%)"),
  ];
}

export const protoBackdrops: Record<Proto, () => HTMLElement[]> = { eclipse, moth, stormglass };
