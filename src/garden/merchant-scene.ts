// The Merchant in the Garden: the snail while it visits, and only its trail on the grass while it is away. Both are
// the one button. Part of the Garden's drawing chunk.
import { furniture, spriteSize } from "../assets";
import { floorZ } from "../desk-layout";
import { h, svg } from "../dom";
import { client } from "../client";
import { visitDay } from "../merchant";
import type { RoomView } from "../view-model";
import { MERCHANT } from "./layout";

/** The trail's press height in scene px: about 24 CSS px on a 360px phone. */
const TRAIL_PRESS = 13;

export function merchantSpot(use: () => void) {
  const part = (cls: string, art: string) => h("span", { class: cls }, svg(art));
  const el = h(
    "button",
    { type: "button", class: "prop merchant", "data-name": "merchant", "data-thing": "merchant", onclick: use },
    part("merchant-trail", furniture.snailTrail),
    h("span", { class: "merchant-snail" }, svg(furniture.merchant), part("merchant-eyes", furniture.merchantEyes)),
  );
  return {
    el,
    update(view: RoomView) {
      const { here, next } = view.merchant;
      const { w, h: hh } = spriteSize(here ? furniture.merchant : furniture.snailTrail);
      const wide = spriteSize(furniture.merchant).w;
      // The trail alone would be too small to press; taller, it still ends above where its customer stands.
      const tall = here ? hh : TRAIL_PRESS;
      Object.assign(el.style, { left: `${Math.round(MERCHANT.x - wide / 2)}px`, top: `${MERCHANT.y - tall}px`, width: `${w}px`, height: `${tall}px`, zIndex: String(here ? floorZ(MERCHANT.y) : 1) });
      el.classList.toggle("here", here);
      el.classList.toggle("snow", view.season === "winter");
      el.setAttribute("aria-label", here ? "The Merchant, a snail with a shop on its shell" : `A snail's trail. The Merchant comes back ${visitDay(next, view.tz, client.now())}`);
    },
  };
}
