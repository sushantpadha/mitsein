// The Farm's sprites: what stands about. Season colours are palettes over one set of rows.
import { pix } from "../assets";

export const haystack = pix(
  [
    ".......oooo.......",
    ".....ooyyYyoo.....",
    "....oyyYyyyyYo....",
    "...oyYyyyyYyyyo...",
    "..oyyyyYyyyyyYyo..",
    ".oyyYyyyyyYyyyyyo.",
    ".oyyyyyYyyyyyYyyo.",
    "oyYyyyyyyyyYyyyyyo",
    "oyyyyYyyyYyyyyYyDo",
    "oyyYyyyyyyyyYyyyDo",
    "oDyyyyYyyyYyyyyDDo",
    ".oooooooooooooooo.",
  ],
  { y: "#f0cf6a", Y: "#d9a441", D: "#b9852f" },
);

export const trough = pix(
  [
    "oooooooooooooooooo",
    "owccccwcccccccwcco",
    "oWccwcccccwcccccWo",
    "oWWWWWWWWWWWWWWWWo",
    ".owwwwwwwwwwwwwwo.",
    ".oWWWWWWWWWWWWWWo.",
    ".ooo..........ooo.",
  ],
  { c: "#7fc4e0", w: "#c99a68", W: "#8a5f42" },
);

/** The hen over the coop's hatch, and the barn's weathercock. */
export const weathercock = pix(["..r...r", "..rr.rr", "rrrrrr.", ".rrrr..", "...o...", ".ooooo.", "...o..."], { r: "#c9443d" });
