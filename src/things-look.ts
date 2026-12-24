// How what can be used looks beside the rest, apart from its outline: a gentle lift in brightness and colour (the
// `vivid` class on `.scene`, one rule in style.css). One switch; flip it here once the look is settled.

/** Usable things a little brighter and more saturated than the scenery. */
export const VIVID = false;

/** Whether the scene is vivid. On the dev server `?vivid` turns it on and `?vivid=0` off, with or without `?sandbox=...`. */
export function vivid(): boolean {
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search).get("vivid");
    if (q !== null) return q !== "0";
  }
  return VIVID;
}
