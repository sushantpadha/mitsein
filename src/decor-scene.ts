// Draws the Decorations: non-interactive sprites placed anywhere in the Room, Garden or Farm (`decorSpots`), and the
// personal piece on each Desk (`deskDecor`). Its own chunk: import it with `import()`. Unknown kinds draw nothing.
import { furniture, spriteSize } from "./assets";
import { decorArt } from "./content/decor-art";
import { decorationOf, slotOf } from "./content/decorations";
import { decorZ, type Surface } from "./decor";
import { ARCADE, BOOK, COUCH, DESK_H, DESK_W, floorZ, GAMES_TABLE, propPlaces, RADIO, REFILL_MACHINE, WATER_STATION } from "./desk-layout";
import { h, svg } from "./dom";
import { BARN, COOP, HAY, TROUGH } from "./farm/layout";
import { BUSH as GARDEN_BUSH, CAMPFIRE, MAILBOX, PANTRY, SIGN, TREE as GARDEN_TREE } from "./garden/layout";
import type { SceneId } from "./layout-registry";
import { onDesk } from "./room-scene";
import type { RoomView } from "./view-model";

const artOf = (kind: string | undefined) => (kind && decorationOf(kind) ? decorArt[kind] : undefined);

const standBox = (p: { x: number; y: number }, size: { w: number; h: number }): Surface => ({
  x0: p.x - size.w / 2,
  y0: p.y - size.h,
  x1: p.x + size.w / 2,
  y1: p.y,
  z: floorZ(p.y),
});

// Sizes of sprites kept in the lazy Garden/Farm art chunks (garden-art.ts, farm-art.ts, farm/scene.ts).
const TREE_SIZE = { w: 20, h: 17 };
const BUSH_SIZE = { w: 14, h: 8 };
const HAY_SIZE = { w: 18, h: 12 };
const TROUGH_SIZE = { w: 18, h: 7 };
const BARN_SIZE = { w: 60, h: 52 };
const COOP_SIZE = { w: 44, h: 36 };
const FARM_BUSH = { x: 167, y: 134 };

/** Furniture and building rects with their z-indices, so pieces placed on top of them draw above them. */
export function decorSurfaces(view: RoomView): Record<SceneId, Surface[]> {
  const desks: Surface[] = view.members.map((m) => ({
    x0: m.spot.desk.x,
    y0: m.spot.desk.y,
    x1: m.spot.desk.x + DESK_W,
    y1: m.spot.desk.y + DESK_H,
    z: m.spot.desk.y + 20,
  }));
  return {
    room: [
      ...desks,
      { x0: COUCH.x, y0: COUCH.y, x1: COUCH.x + COUCH.w, y1: COUCH.y + COUCH.h, z: COUCH.feet },
      standBox(REFILL_MACHINE, spriteSize(furniture.refillMachine)),
      standBox(WATER_STATION, spriteSize(furniture.waterStation)),
      standBox(ARCADE, spriteSize(furniture.arcade)),
      standBox(GAMES_TABLE, spriteSize(furniture.gamesTable)),
      standBox(RADIO, spriteSize(furniture.radio)),
      { x0: BOOK.x - 11, y0: BOOK.y - 24, x1: BOOK.x + 11, y1: BOOK.y, z: floorZ(BOOK.y) },
    ],
    garden: [
      standBox(CAMPFIRE, spriteSize(furniture.campfire)),
      standBox(SIGN, spriteSize(furniture.pondSign)),
      standBox(MAILBOX, spriteSize(furniture.mailbox)),
      standBox(PANTRY, spriteSize(furniture.pantryCrate)),
      standBox(GARDEN_TREE, TREE_SIZE),
      standBox(GARDEN_BUSH, BUSH_SIZE),
    ],
    farm: [
      standBox(BARN, BARN_SIZE),
      standBox(COOP, COOP_SIZE),
      standBox(HAY, HAY_SIZE),
      standBox(TROUGH, TROUGH_SIZE),
      standBox(FARM_BUSH, BUSH_SIZE),
    ],
  };
}

/** Positions a `.decor-piece` element at `spot` in `scene` with proper depth and furniture stacking. */
export function placePieceEl(el: HTMLElement, kind: string, x: number, y: number, scene: SceneId, surfaces: Record<SceneId, Surface[]>) {
  const art = artOf(kind);
  if (!art) return;
  const { w, h: hh } = spriteSize(art);
  if (scene === "room") delete el.dataset.in;
  else el.dataset.in = scene;
  const z = decorZ(kind, x, y, surfaces[scene]);
  Object.assign(el.style, { left: `${Math.round(x - w / 2) || 0}px`, top: `${y - hh}px`, zIndex: String(z) });
}

export function decorScene(host: HTMLElement) {
  return {
    update(view: RoomView) {
      const surfaces = decorSurfaces(view);
      // The DOM is the only record: Decorate mode adds and removes sprites too, ahead of the store.
      const pieces = new Map([...host.querySelectorAll<HTMLElement>(".decor-piece")].map((el) => [el.dataset.decorKind!, el]));
      const keep = new Set<string>();
      for (const [kind, spot] of Object.entries(view.decorSpots)) {
        const art = artOf(kind);
        if (!art) continue;
        keep.add(kind);
        let el = pieces.get(kind);
        if (!el) {
          el = h("span", { class: `prop decor-piece decor-${slotOf(kind)}`, "data-name": `decor ${kind}`, "data-decor-kind": kind, "aria-hidden": "true" }, svg(art));
          host.append(el);
        }
        // Leave elements currently being dragged or awaiting a save where the user put them.
        if (el.dataset.dragging) continue;
        placePieceEl(el, kind, spot.x, spot.y, spot.scene, surfaces);
      }
      for (const [kind, el] of pieces) {
        if (keep.has(kind) || el.dataset.dragging) continue;
        el.remove();
      }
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
