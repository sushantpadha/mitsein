// The Decorations' popups: the list of every place, and the picker of one, opened once my Character is at it. Its own
// chunk: import it with `import()`, as it draws every piece.
import { client } from "./client";
import { decorArt } from "./content/decor-art";
import { decorationOf, type Slot } from "./content/decorations";
import { visitDay } from "./merchant";
import { decorPlaces, fitting, inSight, placeBox, standsAtPlace } from "./decor";
import { h, svg } from "./dom";
import type { Popup, Popups } from "./popup";
import type { SceneId } from "./layout-registry";
import type { RoomView } from "./view-model";
import { untilThere } from "./walk-end";

export interface DecorUiOptions {
  roomId: string;
  popups: Popups;
  view(): RoomView | null;
  walking(uid: string): boolean;
  /** The scene on screen. */
  shown(): SceneId;
  /** My Desk's element, for the picker to point at. */
  desk(): HTMLElement;
}
export type DecorUi = ReturnType<typeof decorUi>;

/** The Desk's place, in the list and the picker; the shared ones are in decor.ts. */
const DESK = "desk";

const art = (kind: string) => h("span", { class: "item-art", "aria-hidden": "true" }, decorArt[kind] ? svg(decorArt[kind]) : null);

export function decorUi(o: DecorUiOptions) {
  let waiting: (() => void) | undefined;
  let open: { popup: Popup; draw(): void } | undefined;
  const cancel = () => (waiting?.(), (waiting = undefined));
  const me = () => o.view()?.members.find((m) => m.isMe);

  /** What stands in place `id` now. */
  const at = (view: RoomView, id: string) => (id === DESK ? view.deskDecor[me()!.uid] : view.decor[id]);
  const nameOf = (kind: string | undefined) => (!kind ? "empty" : (decorationOf(kind)?.name ?? "something newer (reload to see it)"));
  const labelOf = (id: string) => decorPlaces.find((p) => p.id === id)?.label ?? "Your Desk";

  /** Keeps the keyboard in `content`: on the button for `choice`, else on the list itself. */
  const refocus = (content: HTMLElement, choice: string | undefined) =>
    ((choice && content.querySelector<HTMLElement>(`[data-choice="${choice}"]:not(:disabled)`)) || content).focus({ preventScroll: true });

  /** A popup whose content follows the Room. */
  function live(show: (content: HTMLElement) => Popup, body: (view: RoomView) => { key: unknown; els: () => HTMLElement[] }) {
    const content = h("div", { class: "decor-list", tabindex: -1, role: "group", "aria-label": "Decorations" });
    let shown = "";
    const draw = () => {
      const view = o.view();
      if (!view || !me()) return;
      const { key, els } = body(view);
      const next = JSON.stringify(key);
      if (next === shown) return;
      const held = content.ownerDocument.activeElement as HTMLElement | null, inside = content.contains(held);
      shown = next;
      content.replaceChildren(...els());
      if (inside) refocus(content, held!.dataset.choice);
    };
    draw();
    const mine = { popup: show(content), draw: () => draw() };
    open = mine;
    return { content, redraw: () => draw(), popup: mine.popup };
  }

  /** The pieces that fit place `id`, in a bubble by it, or in a modal when it is out of sight. */
  function picker(id: string) {
    const place = decorPlaces.find((p) => p.id === id);
    const slot: Slot = place?.slot ?? "desk";
    /** Why the last choice didn't happen. */
    let note = "";
    const mine = live(
      (content) => {
        const label = labelOf(id), onclose = () => (open = undefined);
        if (!inSight(place, o.shown())) return o.popups.modal({ title: label, content, onclose });
        const b = place && placeBox(place);
        return o.popups.bubble({ target: b ? { x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 } : o.desk(), label, content, onclose });
      },
      (view) => {
        const here = at(view, id);
        const kinds = fitting(view.decorations, slot).sort();
        const elsewhere = (kind: string) => place && decorPlaces.find((p) => p.id !== id && view.decor[p.id] === kind);
        /** Closes once it is saved; otherwise says why not. */
        const choose = (kind: string | null) => {
          const pressed = kind ?? "take-down";
          const refused = (why: string) => {
            note = why;
            mine.redraw();
            const now = mine.content.ownerDocument.activeElement;
            // Disabling the buttons dropped the keyboard.
            if (mine.content.isConnected && (!now || now === mine.content.ownerDocument.body || mine.content.contains(now))) refocus(mine.content, pressed);
          };
          note = "";
          for (const b of mine.content.querySelectorAll("button")) b.disabled = true;
          const saved = !place ? client.setDeskDecor(o.roomId, kind) : kind ? client.placeDecoration(o.roomId, id, kind) : client.takeDown(o.roomId, id);
          saved.then(
            (result) => (result === "not-owned" ? refused("The Room doesn't have that piece.") : mine.popup.close()),
            (e) => (console.warn("Decoration not saved:", e), refused("That didn't save. Try again.")),
          );
        };
        return {
          key: [here, kinds, kinds.map((k) => elsewhere(k)?.id), note],
          els: () => [
            ...(kinds.length
              ? [
                  h(
                    "div",
                    { class: "popup-list" },
                    ...kinds.map((kind) => {
                      const other = elsewhere(kind);
                      const note = kind === here ? "Here now" : other ? `Moves from ${other.label.toLowerCase()}` : "";
                      return h(
                        "button",
                        { type: "button", class: "btn small", "data-choice": kind, "aria-pressed": String(kind === here), onclick: () => choose(kind) },
                        art(kind),
                        h("span", {}, nameOf(kind), note ? h("br", {}) : null, note ? h("small", {}, note) : null),
                      );
                    }),
                  ),
                ]
              : [h("p", {}, "The Room has nothing for this place yet.")]),
            here && !decorationOf(here) ? h("p", {}, "Something from a newer version is here. Reload to see it.") : null,
            here ? h("button", { type: "button", class: "btn small quiet take-down", "data-choice": "take-down", onclick: () => choose(null) }, "Take down") : null,
            note ? h("p", { role: "status" }, note) : null,
          ].filter((el) => el !== null),
        };
      },
    );
  }

  /** Every place, by scene, and what's in it. */
  function list() {
    const groups: [string, string[]][] = [
      ["Room", decorPlaces.filter((p) => p.scene === "room").map((p) => p.id)],
      ["Garden", decorPlaces.filter((p) => p.scene === "garden").map((p) => p.id)],
      ["Yours", [DESK]],
    ];
    live(
      (content) => o.popups.modal({ title: "Decorate", content, onclose: () => (open = undefined) }),
      (view) => ({
        key: [view.merchant.here, view.merchant.next, view.tz, groups.map(([, ids]) => ids.map((id) => at(view, id)))],
        els: () => [
          ...groups.flatMap(([title, ids]) => [
            h("h3", {}, title),
            h(
              "div",
              { class: "popup-list" },
              ...ids.map((id) => {
                const kind = at(view, id);
                return h("button", { type: "button", class: "btn small", "data-choice": id, onclick: () => (open?.popup.close(), use(id)) }, art(kind ?? ""), h("span", {}, `${labelOf(id)}: ${nameOf(kind)}`));
              }),
            ),
          ]),
          h("p", {}, view.merchant.here ? "The Merchant is in the Garden today." : `The Merchant next comes on ${visitDay(view.merchant.next, view.tz, client.now())}.`),
        ],
      }),
    );
  }

  /** Opens the list, or walks me to place `id` and opens its picker. My own Desk needs no walk. */
  function use(id?: string) {
    cancel();
    const m = me();
    if (!m) return;
    if (!id) return list();
    const place = decorPlaces.find((p) => p.id === id);
    // Appearing Away, I can't walk, so it opens where I am.
    if (!place || m.manualAway) return picker(id);
    const { scene, spot } = place;
    const there = () => standsAtPlace(me()!, place);
    if (!there()) void client.walkTo(o.roomId, { scene, ...spot }).catch((e) => console.warn("Not there:", e));
    const since = Date.now();
    const check = () => {
      const m = me();
      if (!m || m.timer.phase === "focus" || Date.now() - since > 20_000) return cancel();
      if (!there() || o.shown() !== scene || o.walking(m.uid)) return;
      cancel();
      picker(id);
    };
    waiting = untilThere(check);
    check();
  }

  return {
    use,
    cancel,
    /** Call with each new view. Decorating isn't for a Focus: what is open closes. */
    update() {
      if (open && me()?.timer.phase === "focus") return open.popup.close();
      open?.draw();
    },
    dispose: cancel,
  };
}
