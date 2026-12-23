// The Garden's sprites. Season colours are palettes over one set of rows.
import { pix } from "../assets";
import type { Season } from "../content/weather";

const bySeason = <T,>(f: (s: Season) => T) => ({ spring: f("spring"), summer: f("summer"), autumn: f("autumn"), winter: f("winter") });

/** Leaves: light, mid, dark, and what dots them (blossom, fruit, snow). */
const leaves: Record<Season, Record<string, string>> = {
  spring: { l: "#a8d86a", m: "#72b24e", d: "#47813f", s: "#f9b6cd" },
  summer: { l: "#7fbf52", m: "#4f9440", d: "#336b38", s: "#e5484d" },
  autumn: { l: "#f0b04a", m: "#d9742f", d: "#9c4527", s: "#ffd34d" },
  winter: { l: "#f4f8ff", m: "#9db8a8", d: "#56766a", s: "#ffffff" },
};

export const trees = bySeason((season) =>
  pix(
    [
      ".......dddddd.......",
      ".....ddllllmmdd.....",
      "....dlllsllmmmmd....",
      "..ddllllllmmmmmmdd..",
      ".dllllmllmmmsmmmmmd.",
      ".dlslmmlmmmmmmmmddd.",
      "dllmmmmmmmmmmdmmmmmd",
      "dlmmmmsmmmmmmmmmsmmd",
      "dmmmmmmmmdmmmmmmmddd",
      ".dmmdmmmmmmmsmdmmdd.",
      ".ddmmmmsmmmmmmmmddd.",
      "..dddmmmmmdmmmddd...",
      "....dddddtdddddd....",
      "........ttTt........",
      "........ttTT........",
      ".......tttTT........",
      ".......ttTTTt.......",
    ],
    { ...leaves[season], t: "#8a5a3a", T: "#65402c" },
  ),
);

export const bushes = bySeason((season) =>
  pix(
    [
      ".....dddd.....",
      "...ddllmmdd...",
      "..dllslmmmmd..",
      ".dlllmmmmsmmd.",
      "dlsmmmmmmmmmmd",
      "dmmmmsmmmdmsmd",
      "dmmdmmmmmmmmdd",
      ".dddddddddddd.",
    ],
    leaves[season],
  ),
);

/** A round crown for the far treeline, over the fence. */
export const treeline = bySeason((season) =>
  pix(
    [
      "....mmmm....",
      "..mmllmmmm..",
      ".mllmmmmmmm.",
      ".mlmmmmmmmm.",
      "mmmmmmmmmmmd",
      "mmmmmmmmmmdd",
      "dmmmmmmmmddd",
      "ddmmmmmddddd",
    ],
    { l: leaves[season].m, m: leaves[season].d, d: season === "autumn" ? "#75362b" : season === "winter" ? "#42605a" : "#285233" },
  ),
);

/** Flag down, until there is a Letter. */
export const mailbox = pix(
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
);

/** Unlit: a ring of stones round stacked logs. */
export const campfire = pix(
  [
    ".....oo..oo.....",
    "....olLooLlo....",
    "..oo.olLLlo.oo..",
    ".osSo.oLLo.osSo.",
    ".oSSoolLLloosSo.",
    "osSolLloolLloSSo",
    "osSoooossooooSSo",
    ".oosSoosSoosSoo.",
    "...oooooooooo...",
  ],
  { l: "#b07b4f", L: "#7c5236", s: "#c3bdb4", S: "#8b8690" },
);

export const flowers = {
  pink: pix([".p.p.", "ppypp", ".p.p.", "..g..", ".gg.."], { p: "#f58fa8", y: "#ffd34d", g: "#47813f" }),
  white: pix([".w.w.", "wwyww", ".w.w.", "..g..", "..gg."], { w: "#fbf5ef", y: "#f0a63a", g: "#47813f" }),
  gold: pix([".y.y.", "yyoyy", ".y.y.", "..g..", ".gg.."], { y: "#ffd34d", o: "#a8632c", g: "#3d7038" }),
  mushroom: pix([".rrr.", "rwrrr", "rrrwr", ".www.", ".www."], { r: "#c0443d", w: "#f3e9d2" }),
};

export const tufts = bySeason((season) => pix(["d...d", ".d.d.", ".ddd."], { d: season === "winter" ? "#c4d4e8" : season === "autumn" ? "#8a7a34" : "#5a8c3c" }));

export const reeds = pix(["..t...", "..t.t.", "g.t.t.", "g.g.g.", ".gg.g.", ".gg.g.", "..ggg."], { t: "#8a5a3a", g: "#4f8a45" });
export const lilypad = pix([".gggg..", "gggGg..", "ggGgggg", ".ggggg."], { g: "#5fa352", G: "#8fc46a" });

export const houseWindow = pix(
  [
    "oooooooooooo",
    "offffffffffo",
    "ofccccffccfo",
    "ofcwccffcwfo",
    "ofccccffccfo",
    "offffffffffo",
    "ofccccffccfo",
    "ofccccffccfo",
    "offffffffffo",
    "oooooooooooo",
    "bggpggygpggb",
    "bbbbbbbbbbbb",
  ],
  { f: "#8a5a3a", c: "#8fc4e0", w: "#e8f6ff", g: "#47813f", p: "#f58fa8", y: "#ffd34d", b: "#9a5b3c" },
);

/** The float on a fishing line, and the splash round it when something bites. */
export const bobber = pix([".o.", "orr", "orr", "www"], { r: "#e5484d" });
export const splash = pix(["..w...w..", "w..w.w..w", ".........", ".www.www."], { w: "#eafaff" });
