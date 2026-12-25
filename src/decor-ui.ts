// Decorating: the marks over every place with their Done card, and the picker of one place, opened once my Character is
// at it. Its own chunk: import it with `import()`, as it draws every piece.
import { onBack, OVER } from "./back";
import { client } from "./client";
import { decorArt } from "./content/decor-art";
import { decorationOf, type Slot } from "./content/decorations";
import { visitDay } from "./merchant";
import { DESK, decorMarks, decorPlaces, fitting, inSight, pieceName, placeBox, standsAtPlace } from "./decor";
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
  /** The scene's element, where the marks go. */
  scene: HTMLElement;
  /** Where the card with "Done" goes. */
  cards: HTMLElement;
  /** A mark was pressed. */
  pick(place: string): void;
}
export type DecorUi = ReturnType<typeof decorUi>;

const art = (kind: string) => h("span", { class: "item-art", "aria-hidden": "true" }, decorArt[kind] ? svg(decorArt[kind]) : null);

export function decorUi(o: DecorUiOptions) {
  let waiting: (() => void) | undefined;
  let open: { popup: Popup; draw(): void } | undefined;
  const cancel = () => (waiting?.(), (waiting = undefined));
  const me = () => o.view()?.members.find((m) => m.isMe);

  /** What stands in place `id` now. */
  const at = (view: RoomView, id: string) => (id === DESK ? view.deskDecor[me()!.uid] : view.decor[id]);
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
            // The same refusal twice draws nothing new, so free the buttons here.
            for (const b of mine.content.querySelectorAll("button")) b.disabled = false;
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
          key: [here, kinds, kinds.map((k) => elsewhere(k)?.id), note, view.merchant.here, view.merchant.next, view.tz],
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
                        h("span", {}, pieceName(kind), note ? h("br", {}) : null, note ? h("small", {}, note) : null),
                      );
                    }),
                  ),
                ]
              : [h("p", {}, `The Room has nothing for this place yet. ${view.merchant.here ? "The Merchant is in the Garden today." : `The Merchant next comes on ${visitDay(view.merchant.next, view.tz, client.now())}.`}`)]),
            here && !decorationOf(here) ? h("p", {}, "Something from a newer version is here. Reload to see it.") : null,
            here ? h("button", { type: "button", class: "btn small quiet take-down", "data-choice": "take-down", onclick: () => choose(null) }, "Take down") : null,
            note ? h("p", { role: "status" }, note) : null,
          ].filter((el) => el !== null),
        };
      },
    );
  }

  /** The marks and the card, while decorating. */
  let mode: { marks: Map<string, HTMLElement>; card: HTMLElement; text: HTMLElement; from: HTMLElement | null; offBack(): void } | undefined;

  function drawMarks() {
    const view = o.view();
    if (!mode || !view) return;
    for (const { id, scene, label, box } of decorMarks(view)) {
      let el = mode.marks.get(id);
      if (!el) {
        el = h("button", { type: "button", class: "decor-mark", "data-mark": id, onclick: () => o.pick(id) });
        if (scene === "garden") el.dataset.in = "garden";
        mode.marks.set(id, el);
        o.scene.append(el);
      }
      Object.assign(el.style, { left: `${box.x0}px`, top: `${box.y0}px`, width: `${box.x1 - box.x0}px`, height: `${box.y1 - box.y0}px` });
      el.setAttribute("aria-label", label);
      el.title = label;
    }
    const shown = o.shown();
    const text = shown === "room" ? "Tap a dashed place to decorate it. The Garden has a few more." : shown === "garden" ? "Tap a dashed place to decorate it. The Room has more." : "Decorate in the Room or the Garden.";
    if (mode.text.textContent !== text) mode.text.textContent = text;
  }

  /** Puts a mark on every place until `done`; the keyboard goes to the first one in sight. */
  function start() {
    if (!me() || me()!.timer.phase === "focus") return;
    o.popups.close();
    if (!mode) {
      const text = h("p", { role: "status" });
      const from = o.cards.ownerDocument.activeElement as HTMLElement | null;
      const card = h("div", { class: "seat-cards decor-bar" }, h("div", { class: "seat-card frame" }, text, h("div", { class: "seat-card-row" }, h("button", { type: "button", class: "btn primary", onclick: () => done() }, "Done"))));
      o.cards.prepend(card);
      mode = { marks: new Map(), card, text, from, offBack: onBack(() => done(), OVER.card) };
      drawMarks();
    }
    mode.card.scrollIntoView({ block: "nearest" });
    [...mode.marks.values()].find((el) => el.getClientRects().length)?.focus({ preventScroll: true });
  }

  /** Ends decorating, however it was ended. */
  function done() {
    const was = mode;
    if (!was) return;
    mode = undefined;
    cancel();
    open?.popup.close();
    const doc = was.card.ownerDocument, held = doc.activeElement;
    const mine = held === doc.body || was.card.contains(held) || [...was.marks.values()].includes(held as HTMLElement);
    was.offBack();
    was.card.remove();
    for (const el of was.marks.values()) el.remove();
    if (mine && was.from?.isConnected) was.from.focus({ preventScroll: true });
  }

  /** Starts decorating, or walks me to place `id` and opens its picker. My own Desk needs no walk. */
  function use(id?: string) {
    cancel();
    const m = me();
    if (!m) return;
    if (!id) return start();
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
      if (me()?.timer.phase === "focus") return mode ? done() : open?.popup.close();
      drawMarks();
      open?.draw();
    },
    dispose: () => (done(), cancel()),
  };
}
