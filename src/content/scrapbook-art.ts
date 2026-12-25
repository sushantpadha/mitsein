// The scrapbook's small sprites, 9 wide: a mark for each Season's goals, and what a moment is drawn with.
import { pix } from "../assets";
import type { Season } from "./weather";

const colors = { y: "#ffc93a", r: "#e5643a", h: "#e5484d", g: "#7fbf6a", i: "#cfe4ff", l: "#f2d5a8", d: "#8a5a3b" };
const art = (rows: string[]) => pix(rows, colors);

/** A blossom, a sun, a leaf and a snowflake. */
export const seasonMarks: Record<Season, string> = {
  spring: art(["...ooo...", "..opppo..", ".oopppoo.", "opppypppo", "oppyyyppo", "opppypppo", ".oopppoo.", "..opppo..", "...ooo..."]),
  summer: art(["....o....", ".o.oyo.o.", "..ooyoo..", ".ooyyyoo.", "oyyywyyyo", ".ooyyyoo.", "..ooyoo..", ".o.oyo.o.", "....o...."]),
  autumn: art(["....o....", "...oro...", ".oorrroo.", "orrryrrro", ".orryrro.", "..oryro..", ".orryrro.", "..ooyoo..", "....o...."]),
  winter: art(["....o....", ".o.oio.o.", "oiooiooio", ".oioioio.", "..oiiio..", ".oioioio.", "oiooiooio", ".o.oio.o.", "....o...."]),
};

export const momentArt = {
  hours: art([".oo...oo.", "ohho.ohho", "ohwhohhho", "ohhhhhhho", ".ohhhhho.", "..ohhho..", "...oho...", "....o...."]),
  longest: art(["....o....", "...oyo...", "...oyo...", "oooyyyooo", "oyyyyyyyo", ".oyyyyyo.", "..oyyyo..", ".oyyoyyo.", ".ooo.ooo."]),
  home: art(["....o....", "...oro...", "..orrro..", ".orrrrro.", "ooooooooo", ".olllllo.", ".oylodlo.", ".ollodlo.", ".ooooooo."]),
  joined: art([".o.......", ".ooooooo.", ".ogggggo.", ".oggggo..", ".ogggggo.", ".ooooooo.", ".o.......", ".o.......", "ooo......"]),
};
