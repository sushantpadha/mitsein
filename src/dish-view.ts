// The Dish on a Desk, with a portion less for each bite.
import { emptyPlate, plateArt } from "./assets";
import { dishOf } from "./content/recipes";
import { propPlaces } from "./desk-layout";
import { h, svg } from "./dom";
import { onDesk } from "./room-scene";
import type { MemberView } from "./view-model";

export const dishName = (kind: string | undefined) => dishOf(kind ?? "")?.name ?? "a Dish";
export const foodColor = (kind: string) => dishOf(kind)?.food ?? "#e5a54a";

/** Whether a Dish had a bite taken since the last look; the last bite takes the plate with it. */
export const bitten = (was?: { id: string; bites: number }, now?: { id: string; bites: number }) => !!was && (now?.id === was.id ? now.bites < was.bites : was.bites === 1);

/** A plate with `bites` portions of `kind` left; none is a bare plate. */
export function plate(kind: string, bites: number) {
  const el = h("span", { class: "plate", style: { color: foodColor(kind) } });
  el.append(svg(bites > 0 ? plateArt[Math.min(3, bites) - 1] : emptyPlate));
  return el;
}

/** The plate's button for one Desk; it goes inside the Desk box, so a right-hand Desk mirrors it. */
export function deskDish(press: () => void) {
  const el = h("button", { type: "button", class: "prop dish", hidden: true, onclick: press });
  Object.assign(el.dataset, { name: "dish", prop: "dish" });
  onDesk(el, plateArt[2], propPlaces.dish);
  let shown = "";
  return {
    el,
    /** As with the Mug, a tap on mine only does something while I sit at the Desk (`canBite`): the label says so only then. */
    label(m: MemberView, canBite: boolean) {
      const d = m.dish;
      if (!d) return;
      const what = `${dishName(d.kind)}, ${d.bites} ${d.bites === 1 ? "bite" : "bites"} left`;
      el.setAttribute("aria-label", m.isMe ? `Your Dish: ${what}${canBite ? ". Take a bite" : ""}` : `${m.name}'s Dish: ${what}`);
    },
    /** `coming`: still being carried over. */
    update(m: MemberView, coming: boolean) {
      const d = m.dish;
      el.hidden = !d || coming;
      if (!d) return;
      const key = `${d.kind} ${d.bites}`;
      if (key !== shown) ((shown = key), el.replaceChildren(plate(d.kind, d.bites)));
    },
  };
}
