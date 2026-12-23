// Draws the Decorations: a button for each shared place that holds one, and the piece on a Desk. Its own chunk: import
// it with `import()`. A kind this build doesn't know draws nothing.
import { spriteSize } from "./assets";
import { decorArt } from "./content/decor-art";
import { decorationOf, slotOf } from "./content/decorations";
import { decorPlaces } from "./decor";
import { floorZ, propPlaces } from "./desk-layout";
import { h, svg } from "./dom";
import { onDesk } from "./room-scene";
import type { RoomView } from "./view-model";

const artOf = (kind: string | undefined) => (kind && decorationOf(kind) ? decorArt[kind] : undefined);

export function decorScene(use: (place: string) => void) {
  const pieces = decorPlaces.map((p) => {
    const el = h("button", { type: "button", class: `prop decor-piece decor-${p.slot}`, "data-name": `decor ${p.id}`, "data-decor": p.id, hidden: true, onclick: () => use(p.id) });
    if (p.scene === "garden") el.dataset.in = "garden";
    return el;
  });
  const shown: (string | undefined)[] = [];
  return {
    els: pieces,
    update(view: RoomView) {
      const focus = view.members.find((m) => m.isMe)?.timer.phase === "focus";
      decorPlaces.forEach((p, i) => {
        const el = pieces[i], kind = view.decor[p.id], art = artOf(kind);
        el.hidden = !art;
        if (!art) return;
        if (shown[i] !== kind) ((shown[i] = kind), el.replaceChildren(svg(art)));
        // Where it is follows the layout, which `?edit` can move.
        const { w, h: hh } = spriteSize(art);
        // Rugs and what hangs lie under everyone; the rest stacks by its feet.
        const z = p.slot === "rug" || p.slot === "wall" ? 1 : floorZ(p.at.y);
        Object.assign(el.style, { left: `${Math.round(p.at.x - w / 2)}px`, top: `${p.at.y - hh}px`, zIndex: String(z) });
        el.setAttribute("aria-label", `${decorationOf(kind)!.name}, ${p.label.toLowerCase()}. Change it`);
        el.setAttribute("aria-disabled", String(focus));
      });
    },
    /** `kind` on the Desk drawn by `deskTop`; returns its name, or undefined with nothing to show. */
    desk(deskTop: HTMLElement, kind: string | undefined) {
      let el = deskTop.querySelector<HTMLElement>(".decor-desk");
      const art = artOf(kind);
      if (!art || slotOf(kind!) !== "desk") return void el?.remove();
      if (el?.dataset.kind !== kind) {
        el?.remove();
        el = h("span", { class: "prop decor-desk", "data-name": "decor", "data-prop": "decor", "data-kind": kind }, svg(art));
        deskTop.append(el);
      }
      onDesk(el!, art, propPlaces.decor);
      return decorationOf(kind!)!.name;
    },
  };
}
export type DecorScene = ReturnType<typeof decorScene>;
