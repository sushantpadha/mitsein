// The Room dressed for a festival: bunting along the back wall and something on the window ledge. Its own chunk,
// fetched on a festival weekend: import it with `import()`.
import { spriteSize } from "./assets";
import { garlands, ornaments } from "./content/festival-art";
import { h, svg } from "./dom";
import { LEDGES, ROOM_BUNTING } from "./garden/layout";
import type { RoomView } from "./view-model";

/** Lengths of bunting, from the Door to the Focus Plant. */
const LENGTHS = 8;

export function festivalRoom() {
  const bunting = h("span", { class: "prop bunting", "data-name": "room bunting", "aria-hidden": "true", hidden: true });
  const ledges = [0, 1].map(() => h("span", { class: "prop ledge-piece", "aria-hidden": "true", hidden: true }));
  let shown = "";
  return {
    els: [bunting, ...ledges],
    update(view: RoomView) {
      const season = view.festival?.season;
      const spots = LEDGES[view.theme];
      const key = JSON.stringify([season, view.theme, ROOM_BUNTING, spots]);
      if (key === shown) return;
      shown = key;
      // An inline `display` would beat `hidden`, so it is set only while there is something to show.
      bunting.hidden = !season;
      bunting.style.display = season ? "flex" : "";
      for (const el of ledges) el.hidden = !season;
      if (!season) return;
      Object.assign(bunting.style, { left: `${ROOM_BUNTING.x}px`, top: `${ROOM_BUNTING.y}px`, zIndex: "1" });
      bunting.replaceChildren(...Array.from({ length: LENGTHS }, () => svg(garlands[season])));
      const art = ornaments[season], { w, h: hh } = spriteSize(art);
      ledges.forEach((el, i) => {
        el.dataset.name = `${view.theme} ledge ${i + 1}`;
        el.dataset.season = season;
        Object.assign(el.style, { left: `${Math.round(spots[i].x - w / 2)}px`, top: `${spots[i].y - hh}px`, zIndex: "1" });
        // Against the back of the Room: a Desk or a Character there is drawn over it.
        el.replaceChildren(svg(art));
      });
    },
  };
}
export type FestivalRoom = ReturnType<typeof festivalRoom>;
