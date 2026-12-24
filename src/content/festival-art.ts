// The festivals' sprites. Plain rows, so the pixel painter can open each one.
import { pix, scenic } from "../assets";
import type { Season } from "./weather";

/** A length of bunting, 13 wide, hung end to end along the fence and the Room's back wall. */
export const garlands: Record<Season, string> = {
  // Blossom.
  spring: scenic(["m...........m", ".mm.......mm.", "..wpmmmmmpw..", ".pyp.gpg.pyp.", "..p..pyp..p..", "......p......"], { m: "#6b8f4a", g: "#8fbf5a", p: "#f78fb3", w: "#ffd9e6", y: "#ffe27a" }),
  // Little lanterns.
  summer: scenic(["m...........m", ".mm.......mm.", "..ommmmmmmo..", ".rrr.ooo.yyy.", ".ryr.oyo.ywy.", ".rrr.ooo.yyy."], { m: "#5a3a2a", r: "#e5484d", o: "#2a1c12", y: "#ffd34d", w: "#fff3c4" }),
  // Leaves.
  autumn: scenic(["m...........m", ".mm.......mm.", ".oommmmmmmrr.", "ooyo.yy..rrrr", ".oo.yyyy..rr.", "..m..yy...m.."], { m: "#7a5236", o: "#e0782f", y: "#f2b33d", r: "#a8452c" }),
  // Pennants in red and blue, with snow along the string.
  winter: scenic(["w...........w", ".ww.......ww.", ".rrrwwwwwbbb.", ".rrr.www.bbb.", "..r..www..b..", "......w......"], { w: "#f4f8ff", r: "#d8454f", b: "#4f86c6" }),
};

/** What stands on the Room's window ledge. */
export const ornaments: Record<Season, string> = {
  spring: scenic(["..p...p.", ".pyp.pwp", "..p.g.p.", "...ggg..", "..obbbo.", "..obbbo.", "...ooo.."], { p: "#f78fb3", w: "#ffd9e6", y: "#ffe27a", g: "#5fae5a", b: "#8fc4e0" }),
  summer: scenic(["..ooo..", ".orrro.", "oryyyro", "orywyro", "oryyyro", ".orrro.", "..ooo..", "...y..."], { r: "#e5484d", y: "#ffd34d", w: "#fff3c4" }),
  autumn: scenic(["....gg..", "...g....", "..oooo..", ".oyddyo.", "oyydyydo", "oyydyydo", ".oyddyo.", "..oooo.."], { y: "#f2a03d", d: "#d9742f", g: "#5fae5a" }),
  winter: scenic(["..ooo..", ".oooooo", "..www..", "..wkw..", "..rrr..", ".wwwww.", "wwwkwww", ".wwwww."], { w: "#f4f8ff", k: "#2a2238", r: "#d8454f" }),
};

export const basket = pix(["...oooo...", "..o....o..", "oooooooooo", "obybybybyo", "oybybybybo", ".oooooooo."], { b: "#a8754a", y: "#d9a86a" });
export const pumpkin = scenic(["....gg....", "...g......", "..oooooo..", ".oyddyddo.", "oyydyyddyo", "oyydyyddyo", ".oyddyddo.", "..oooooo.."], { y: "#f2a03d", d: "#d9742f", g: "#5fae5a" });
/** Where lanterns are lit from, on the lawn. */
export const lanternStand = pix(
  ["..o......o......o..", ".oro....oyo....oro.", "orrro..oyyyo..orrro", "orrro..oyyyo..orrro", ".ooo....ooo....ooo.", "ooooooooooooooooooo", ".o...............o.", ".o...............o."],
  { r: "#c9605a", y: "#d9b45c" },
);
/** A wish on its way up. */
export const skyLantern = pix(["..oooo..", ".orrrro.", "orryyrro", "oryyyyro", "oryywyro", "oryyyyro", ".oryyro.", "..oooo..", "...oo..."], { r: "#e8743b", y: "#ffd34d", w: "#fff3c4" });

/** The snow at the festival's sides, with no edge of its own: scenery. */
export const snowMound = pix(["......wwww......", "...wwwwwwwwww...", "..wwwwwwwwwwsw..", ".wwwwwwwwwwwsww.", "wwwswwwwwwwsswww", ".sssssssssssss.."], { w: "#f9fcff", s: "#b9cbe4" });
/** The same snow in the middle, before there is a snowman to build: the one thing there to use, so it has the bold edge. */
export const snowPile = pix(["......oooo......", "...ooowwwwooo...", "..owwwwwwwwwso..", ".owwwwwwwwwwsso.", "owwwswwwwwwssso.", ".ooooooooooooo.."], { w: "#f9fcff", s: "#b9cbe4" });

// The snowman and its parts, all 20x24 so that each lands in its place over him.
const blank = "....................";
const part = (top: number, rows: string[], colors: Record<string, string>) =>
  pix([...Array<string>(top).fill(blank), ...rows, ...Array<string>(24 - top - rows.length).fill(blank)], colors);
export const snowman = part(
  4,
  [
    ".......oooooo.......",
    "......owwwwwwo......",
    ".....owwwwwwwwo.....",
    ".....owwkwwkwwo.....",
    ".....owwwwwwwwo.....",
    ".....owwwwwwwso.....",
    "......owwwwwso......",
    ".....oowwwwwwoo.....",
    "....owwwwwwwwwwo....",
    "...owwwwwwwwwwwwo...",
    "...owwwwwwwwwwwso...",
    "...owwwwwwwwwwwso...",
    "...owwwwwwwwwwsso...",
    "...owwwwwwwwwwsso...",
    "....owwwwwwwssso....",
    ".....oossssssoo.....",
    ".......oooooo.......",
  ],
  { w: "#f9fcff", s: "#c3d3ea", k: "#2a2238" },
);
export const snowPartArt = {
  hat: part(0, [".......kkkkkk.......", ".......kkkkkk.......", ".......kkkkkk.......", "......krrrrrrk......", ".....kkkkkkkkkk....."], { k: "#2a2238", r: "#d8454f" }),
  scarf: part(11, [".....krrrrrrrrk.....", "......rrrrrrrr......", "...........rrr......", "...........rrr......", "...........r.r......"], { r: "#d8454f" }),
  nose: part(8, [".........nnnn.......", ".........nn........."], { n: "#f28c28" }),
  arms: part(9, ["m..................m", ".m................m.", "mmm..............mmm", "..mm............mm..", "...mm..........mm...", "....m..........m...."], { m: "#3a2418" }),
  buttons: part(15, [".........kk.........", "....................", ".........kk.........", "....................", ".........kk........."], { k: "#2a2238" }),
};
