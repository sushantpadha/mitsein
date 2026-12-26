// The small DOM builders the Room's scene is drawn with.
import { spriteSize } from "./assets";
import { floorZ } from "./desk-layout";
import { h, svg } from "./dom";

export const place = (el: HTMLElement, x: number, y: number, z?: number) =>
  Object.assign(el.style, { left: `${x}px`, top: `${y}px` }, z === undefined ? {} : { zIndex: String(Math.round(z)) });
export const sprite = (markup: string, cls = "prop") => {
  const s = h("span", { class: cls });
  s.append(svg(markup));
  return s;
};
/** A floor-standing sprite with its feet (bottom-centre) at x, y. */
export const stand = (markup: string, x: number, y: number, cls?: string) => {
  const s = sprite(markup, cls), { w, h: hh } = spriteSize(markup);
  place(s, Math.round(x - w / 2), y - hh, floorZ(y));
  return s;
};
/** Tags an item for the dev Layout Editor's notes; a Desk prop also by its `propPlaces` key. */
export const named = (el: HTMLElement, name: string, prop = false) => {
  el.dataset.name = name;
  if (prop) el.dataset.prop = name;
  return el;
};
