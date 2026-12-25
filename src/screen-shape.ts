// Which layout the Room screen gets (#132). Wide is the laptop's: Room beside the panels. Tall (phones, and any screen
// taller than wide) has a drawer under the Room. Side (a phone on its side) has one column beside it.
// style.css writes the wide query out too.
export type Shape = "wide" | "tall" | "side";
const TALL = "(orientation: portrait), (max-width: 599.98px) and (min-height: 500.02px)";
const SIDE = "(orientation: landscape) and (max-height: 500px) and (max-width: 999.98px)";
/** Under this height a tall screen drops the band above the Room. */
export const SHORT = 600;

export const shapeOf = (w: Window): Shape => (w.matchMedia(SIDE).matches ? "side" : w.matchMedia(TALL).matches ? "tall" : "wide");
