// Decorate mode: drag placed Decorations anywhere in the Room, Garden or Farm, pick unplaced ones from a compact tray
// to tap or drag into the scene, put them back in the tray (or press Put away / Delete), nudge with arrow keys, and
// open the personal Desk picker from the mark on your own Desk. Its own chunk: import it with `import()`.
import { spriteSize } from "./assets";
import { onBack, OVER } from "./back";
import { client } from "./client";
import { decorArt } from "./content/decor-art";
import { decorationOf } from "./content/decorations";
import { clampSpot, deskKinds, deskMark, pieceName, trayKinds, type DecorSpot } from "./decor";
import { decorSurfaces, placePieceEl } from "./decor-scene";
import { ROOM_H, ROOM_W } from "./desk-layout";
import { h, svg } from "./dom";
import type { SceneId } from "./layout-registry";
import { visitDay } from "./merchant";
import type { Popup, Popups } from "./popup";
import { dropped, live, popupSlot, refocus } from "./popup-life";
import type { RoomView } from "./view-model";

export interface DecorUiOptions {
  roomId: string;
  popups: Popups;
  view(): RoomView | null;
  /** The scene on screen. */
  shown(): SceneId;
  /** Temporarily shows `scene` without walking while decorating, or clears the override on Done. */
  peek(scene?: SceneId): void;
  /** Ensures the Decorations renderer chunk is loaded before pieces are dropped. */
  ensureScene(): void;
  /** My Desk's element, for the Desk picker bubble to point at. */
  desk(): HTMLElement;
  /** The scene's element, where the Decorate overlay goes. */
  scene: HTMLElement;
  /** Where the Decorate bar + tray goes (below the Room on desktop and upright phone). */
  cards: HTMLElement;
}
export type DecorUi = ReturnType<typeof decorUi>;

const artIcon = (kind: string) => h("span", { class: "item-art", "aria-hidden": "true" }, decorArt[kind] ? svg(decorArt[kind]) : null);
const DRAG_SLOP = 5;
const NUDGE_DELAY_MS = 220;

export function decorUi(o: DecorUiOptions) {
  const slot = popupSlot();
  const me = () => o.view()?.members.find((m) => m.isMe);

  /** Optimistic in-flight edits keyed by kind (`false` = putting away), cleared once the write finishes. */
  const pending = new Map<string, DecorSpot | false>();
  /** Debounced keyboard nudge writes, flushed on blur, scene change, or Done. */
  const nudges = new Map<string, { spot: DecorSpot; timer: number }>();

  /** View's placed pieces overlaid with optimistic pending writes. */
  function effectiveSpots(view: RoomView): Record<string, DecorSpot> {
    const out: Record<string, DecorSpot> = { ...view.decorSpots };
    for (const [kind, val] of pending) {
      if (val === false) delete out[kind];
      else out[kind] = val;
    }
    return out;
  }

  /** Converts a pointer's viewport coordinates to scene px (not clamped). */
  function toScene(clientX: number, clientY: number) {
    const r = o.scene.getBoundingClientRect();
    const k = r.width / ROOM_W || 1;
    return { x: (clientX - r.left) / k, y: (clientY - r.top) / k, r, k };
  }

  const inRect = (r: DOMRect, x: number, y: number) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;

  function findPieceEl(kind: string) {
    return o.scene.querySelector<HTMLElement>(`[data-decor-kind="${kind}"]`);
  }

  /** Hands `kind`'s sprite back to the Room once its write is over, drawing what the store now holds. */
  function settle(kind: string) {
    const view = o.view();
    if (!view) return;
    const spot = view.decorSpots[kind];
    setPieceOptimistic(kind, spot ?? false, view);
    const el = findPieceEl(kind);
    if (el) delete el.dataset.dragging;
  }

  function setPieceOptimistic(kind: string, spot: DecorSpot | false, view: RoomView) {
    let el = findPieceEl(kind);
    if (spot === false) {
      el?.remove();
      return;
    }
    const art = decorArt[kind];
    if (!art) return;
    if (!el) {
      el = h("span", { class: `prop decor-piece decor-${kind.slice(0, kind.indexOf("-"))}`, "data-name": `decor ${kind}`, "data-decor-kind": kind, "aria-hidden": "true" }, svg(art));
      o.scene.append(el);
    }
    el.dataset.dragging = "1";
    placePieceEl(el, kind, spot.x, spot.y, spot.scene, decorSurfaces(view));
  }

  /** A popup whose content follows the Room (used for the personal Desk picker). */
  function follow(show: (content: HTMLElement, onclose: () => void) => Popup, body: (view: RoomView) => { key: unknown; els: () => HTMLElement[] }) {
    const content = h("div", { class: "decor-list", tabindex: -1, role: "group", "aria-label": "Your Desk" });
    let now: ReturnType<typeof body>;
    const draw = live(
      content,
      () => {
        const view = o.view();
        if (!view || !me()) return;
        now = body(view);
        return JSON.stringify(now.key);
      },
      () => now.els(),
      { mark: "choice" },
    );
    draw();
    const popup = slot.show((onclose) => show(content, onclose), draw);
    return { content, redraw: () => draw(), popup };
  }

  /** The personal Desk picker, opened from the mark on your own Desk. Independent of free placement. */
  function deskPicker() {
    let note = "";
    const mine = follow(
      (content, onclose) => o.popups.bubble({ target: o.desk(), label: "Your Desk", content, onclose }),
      (view) => {
        const here = view.deskDecor[me()!.uid];
        const kinds = deskKinds(view.decorations).sort();
        const choose = (kind: string | null) => {
          const pressed = kind ?? "take-down";
          const refused = (why: string) => {
            note = why;
            for (const b of mine.content.querySelectorAll("button")) b.disabled = false;
            mine.redraw();
            if (dropped(mine.content)) refocus(mine.content, pressed, { mark: "choice" });
          };
          note = "";
          for (const b of mine.content.querySelectorAll("button")) b.disabled = true;
          client.setDeskDecor(o.roomId, kind).then(
            () => mine.popup.close(),
            (e) => (console.warn("Decoration not saved:", e), refused("That didn't save. Try again.")),
          );
        };
        return {
          key: [here, kinds, note, view.merchant.here, view.merchant.next, view.tz],
          els: () => [
            ...(kinds.length
              ? [
                  h(
                    "div",
                    { class: "popup-list" },
                    ...kinds.map((kind) =>
                      h(
                        "button",
                        { type: "button", class: "btn small", "data-choice": kind, "aria-pressed": String(kind === here), onclick: () => choose(kind) },
                        artIcon(kind),
                        h("span", {}, pieceName(kind), kind === here ? h("br", {}) : null, kind === here ? h("small", {}, "Here now") : null),
                      ),
                    ),
                  ),
                ]
              : [h("p", {}, `The Room has nothing for a Desk yet. ${view.merchant.here ? "The Merchant is in the Garden today." : `The Merchant next comes on ${visitDay(view.merchant.next, view.tz, client.now())}.`}`)]),
            here && !decorationOf(here) ? h("p", {}, "Something from a newer version is here. Reload to see it.") : null,
            here ? h("button", { type: "button", class: "btn small quiet take-down", "data-choice": "take-down", onclick: () => choose(null) }, "Take down") : null,
            note ? h("p", { role: "status" }, note) : null,
          ].filter((el) => el !== null),
        };
      },
    );
  }

  interface Mode {
    layer: HTMLElement;
    deskBtn: HTMLButtonElement;
    handles: Map<string, HTMLButtonElement>;
    card: HTMLElement;
    status: HTMLElement;
    putAwayBtn: HTMLButtonElement;
    tray: HTMLElement;
    trayBtns: Map<string, HTMLButtonElement>;
    ghost: HTMLElement;
    selected?: string;
    fromTray: boolean;
    dragging?: string;
    note: string;
    trayKey: string;
    from: HTMLElement | null;
    suppressTrayClick?: string;
    offBack(): void;
  }

  let mode: Mode | undefined;

  function say(text: string) {
    if (!mode) return;
    mode.note = text;
    draw();
  }

  function saveSpot(kind: string, spot: DecorSpot) {
    const view = o.view();
    if (!view) return;
    pending.set(kind, spot);
    setPieceOptimistic(kind, spot, view);
    draw();
    client.placeDecorSpot(o.roomId, kind, spot).then(
      (res) => {
        if (pending.get(kind) === spot) {
          pending.delete(kind);
          settle(kind);
        }
        if (res === "not-owned") say("The Room doesn't have that piece.");
        else if (mode && mode.note === "That didn't save. Try again.") say("");
        draw();
      },
      (e) => {
        console.warn("Decoration not saved:", e);
        if (pending.get(kind) === spot) {
          pending.delete(kind);
          settle(kind);
        }
        say("That didn't save. Try again.");
      },
    );
  }

  function putAway(kind: string, focusBack = false) {
    flushNudge(kind);
    const view = o.view();
    if (!view) return;
    pending.set(kind, false);
    setPieceOptimistic(kind, false, view);
    if (mode?.selected === kind) {
      mode.selected = undefined;
      mode.fromTray = false;
    }
    draw();
    if (focusBack && mode) {
      (mode.trayBtns.get(kind) ?? mode.card.querySelector<HTMLElement>(".decor-done"))?.focus({ preventScroll: true });
    }
    client.putAwayDecor(o.roomId, kind).then(
      () => {
        if (pending.get(kind) === false) (pending.delete(kind), settle(kind));
        if (mode && mode.note === "That didn't save. Try again.") say("");
        draw();
      },
      (e) => {
        console.warn("Decoration not saved:", e);
        if (pending.get(kind) === false) (pending.delete(kind), settle(kind));
        say("That didn't save. Try again.");
      },
    );
  }

  function flushNudge(kind?: string) {
    const ids = kind ? (nudges.has(kind) ? [kind] : []) : [...nudges.keys()];
    for (const id of ids) {
      const n = nudges.get(id)!;
      clearTimeout(n.timer);
      nudges.delete(id);
      saveSpot(id, n.spot);
    }
  }

  function nudge(kind: string, dx: number, dy: number) {
    const view = o.view();
    const art = decorArt[kind];
    if (!view || !art) return;
    const spots = effectiveSpots(view);
    const cur = nudges.get(kind)?.spot ?? spots[kind];
    if (!cur) return;
    const clamped = clampSpot(cur.x + dx, cur.y + dy, spriteSize(art));
    const next: DecorSpot = { scene: cur.scene, x: clamped.x, y: clamped.y };
    const prev = nudges.get(kind);
    if (prev) clearTimeout(prev.timer);
    pending.set(kind, next);
    setPieceOptimistic(kind, next, view);
    const timer = window.setTimeout(() => flushNudge(kind), NUDGE_DELAY_MS);
    nudges.set(kind, { spot: next, timer });
    draw();
  }

  /** Starts dragging an already-placed piece. */
  function startPieceDrag(kind: string, e: PointerEvent) {
    if (!mode || !e.isPrimary || e.button !== 0) return;
    const view = o.view(), art = decorArt[kind];
    if (!view || !art) return;
    const spots = effectiveSpots(view);
    const startSpot = spots[kind];
    if (!startSpot) return;
    flushNudge(kind);
    const m = mode;
    m.selected = kind;
    m.fromTray = false;
    m.note = "";
    const handle = m.handles.get(kind);
    const size = spriteSize(art);
    const down = toScene(e.clientX, e.clientY);
    const grabX = down.x - startSpot.x, grabY = down.y - startSpot.y;
    const win = o.scene.ownerDocument.defaultView ?? window;
    let moved = false;
    let current: DecorSpot = startSpot;
    let overTray = false;

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId || !mode) return;
      if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < DRAG_SLOP) return;
      moved = true;
      m.dragging = kind;
      const pt = toScene(ev.clientX, ev.clientY);
      const clamped = clampSpot(pt.x - grabX, pt.y - grabY, size);
      current = { scene: startSpot.scene, x: clamped.x, y: clamped.y };
      const v = o.view();
      if (v) setPieceOptimistic(kind, current, v);
      const piece = findPieceEl(kind);
      overTray = inRect(m.card.getBoundingClientRect(), ev.clientX, ev.clientY);
      m.card.toggleAttribute("data-drop", overTray);
      if (piece) piece.classList.toggle("is-dropping", overTray);
      if (handle) {
        Object.assign(handle.style, { left: `${Math.round(current.x - size.w / 2)}px`, top: `${current.y - size.h}px` });
        handle.classList.toggle("is-dragging", true);
        handle.classList.toggle("is-dropping", overTray);
      }
    };

    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      for (const [type, fn] of listeners) win.removeEventListener(type, fn as EventListener, true);
      if (!mode) return;
      m.dragging = undefined;
      m.card.removeAttribute("data-drop");
      const piece = findPieceEl(kind);
      piece?.classList.remove("is-dropping");
      if (handle) {
        handle.classList.remove("is-dragging", "is-dropping");
      }
      if (moved) {
        if (overTray) putAway(kind, true);
        else saveSpot(kind, current);
      } else {
        draw();
        handle?.focus({ preventScroll: true });
      }
    };

    const listeners = [["pointermove", move], ["pointerup", end], ["pointercancel", end]] as const;
    for (const [type, fn] of listeners) win.addEventListener(type, fn as EventListener, true);
    draw();
  }

  /** Starts dragging an unplaced piece from the tray into the scene. */
  function startTrayDrag(kind: string, e: PointerEvent) {
    if (!mode || !e.isPrimary || e.button !== 0) return;
    const art = decorArt[kind];
    if (!art) return;
    const m = mode;
    const size = spriteSize(art);
    const win = o.scene.ownerDocument.defaultView ?? window;
    let dragging = false;
    let current: DecorSpot | undefined;

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId || !mode) return;
      const dx = ev.clientX - e.clientX, dy = ev.clientY - e.clientY;
      if (!dragging) {
        if (Math.hypot(dx, dy) < DRAG_SLOP) return;
        // Let horizontal touch swipes scroll the tray naturally.
        if (e.pointerType === "touch" && Math.abs(dx) >= Math.abs(dy)) return cleanup();
        dragging = true;
        m.dragging = kind;
        m.selected = kind;
        m.fromTray = true;
        m.ghost.replaceChildren(svg(art));
        m.ghost.hidden = false;
        draw();
      }
      const pt = toScene(ev.clientX, ev.clientY);
      const insideScene = inRect(pt.r, ev.clientX, ev.clientY) && !inRect(m.card.getBoundingClientRect(), ev.clientX, ev.clientY);
      if (insideScene) {
        const clamped = clampSpot(pt.x, pt.y + size.h / 2, size);
        current = { scene: o.shown(), x: clamped.x, y: clamped.y };
        Object.assign(m.ghost.style, { left: `${Math.round(clamped.x - size.w / 2)}px`, top: `${clamped.y - size.h}px`, width: `${size.w}px`, height: `${size.h}px` });
        m.ghost.hidden = false;
      } else {
        current = undefined;
        m.ghost.hidden = true;
      }
    };

    const cleanup = () => {
      for (const [type, fn] of listeners) win.removeEventListener(type, fn as EventListener, true);
    };

    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      cleanup();
      if (!mode) return;
      if (!dragging) return;
      m.dragging = undefined;
      m.ghost.hidden = true;
      m.ghost.replaceChildren();
      m.suppressTrayClick = kind;
      if (current) {
        m.selected = undefined;
        m.fromTray = false;
        saveSpot(kind, current);
      } else {
        draw();
      }
    };

    const listeners = [["pointermove", move], ["pointerup", end], ["pointercancel", end]] as const;
    for (const [type, fn] of listeners) win.addEventListener(type, fn as EventListener, true);
  }

  /** Clicking/tapping the scene layer drops a selected tray piece, or deselects a placed one. */
  function layerClick(e: MouseEvent) {
    if (!mode || e.target !== mode.layer) return;
    if (mode.selected && mode.fromTray) {
      const kind = mode.selected;
      const art = decorArt[kind];
      if (!art) return;
      const size = spriteSize(art);
      const pt = toScene(e.clientX, e.clientY);
      const clamped = clampSpot(pt.x, pt.y + size.h / 2, size);
      mode.selected = undefined;
      mode.fromTray = false;
      mode.note = "";
      saveSpot(kind, { scene: o.shown(), x: clamped.x, y: clamped.y });
    } else if (mode.selected) {
      mode.selected = undefined;
      mode.fromTray = false;
      draw();
    }
  }

  function handleKey(kind: string, e: KeyboardEvent) {
    if (!mode) return;
    const step = e.shiftKey ? 8 : 2;
    if (e.key === "ArrowLeft") (e.preventDefault(), nudge(kind, -step, 0));
    else if (e.key === "ArrowRight") (e.preventDefault(), nudge(kind, step, 0));
    else if (e.key === "ArrowUp") (e.preventDefault(), nudge(kind, 0, -step));
    else if (e.key === "ArrowDown") (e.preventDefault(), nudge(kind, 0, step));
    else if (e.key === "Delete" || e.key === "Backspace") (e.preventDefault(), putAway(kind, true));
    else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      mode.selected = kind;
      mode.fromTray = false;
      draw();
    }
  }

  function trayClick(kind: string, e: MouseEvent) {
    if (!mode) return;
    if (mode.suppressTrayClick === kind) {
      mode.suppressTrayClick = undefined;
      return;
    }
    const fromKeyboard = e.detail === 0;
    if (mode.fromTray && mode.selected === kind) {
      if (fromKeyboard && decorArt[kind]) {
        const size = spriteSize(decorArt[kind]);
        const clamped = clampSpot(ROOM_W / 2, ROOM_H / 2, size);
        mode.selected = undefined;
        mode.fromTray = false;
        mode.note = "";
        saveSpot(kind, { scene: o.shown(), x: clamped.x, y: clamped.y });
        mode.handles.get(kind)?.focus({ preventScroll: true });
        return;
      }
      mode.selected = undefined;
      mode.fromTray = false;
    } else {
      mode.selected = kind;
      mode.fromTray = true;
      mode.note = "";
    }
    draw();
  }

  function draw() {
    const view = o.view();
    if (!mode || !view) return;
    const m = mode;
    const shown = o.shown();
    const spots = effectiveSpots(view);
    // Drop a placed selection if it moved away or is on another scene.
    if (m.selected && !m.fromTray && (!spots[m.selected] || spots[m.selected].scene !== shown)) {
      m.selected = undefined;
    }
    // Drop a tray selection if someone else placed it.
    if (m.selected && m.fromTray && spots[m.selected]) {
      m.selected = undefined;
      m.fromTray = false;
    }

    // Placed piece handles on the active scene.
    const liveHandles = new Set<string>();
    for (const [kind, spot] of Object.entries(spots)) {
      if (spot.scene !== shown) continue;
      const art = decorArt[kind];
      if (!art || !decorationOf(kind)) continue;
      liveHandles.add(kind);
      let btn = m.handles.get(kind);
      if (!btn) {
        btn = h("button", {
          type: "button",
          class: "decor-handle",
          "data-decor-handle": kind,
          onpointerdown: (e: PointerEvent) => startPieceDrag(kind, e),
          onkeydown: (e: KeyboardEvent) => handleKey(kind, e),
          onblur: () => flushNudge(kind),
        });
        m.handles.set(kind, btn);
        m.layer.append(btn);
      }
      if (m.dragging !== kind) {
        const { w, h: hh } = spriteSize(art);
        Object.assign(btn.style, { left: `${Math.round(spot.x - w / 2)}px`, top: `${spot.y - hh}px`, width: `${w}px`, height: `${hh}px` });
      }
      const name = pieceName(kind);
      btn.setAttribute("aria-label", `${name}. Drag or use arrow keys to move, Delete to put away`);
      btn.setAttribute("aria-pressed", String(m.selected === kind && !m.fromTray));
      btn.title = name;
    }
    for (const [kind, btn] of m.handles) {
      if (liveHandles.has(kind)) continue;
      btn.remove();
      m.handles.delete(kind);
    }

    // Personal Desk mark (Room only).
    const mark = shown === "room" ? deskMark(view) : undefined;
    m.deskBtn.hidden = !mark;
    if (mark) {
      Object.assign(m.deskBtn.style, {
        left: `${mark.box.x0}px`,
        top: `${mark.box.y0}px`,
        width: `${mark.box.x1 - mark.box.x0}px`,
        height: `${mark.box.y1 - mark.box.y0}px`,
      });
      m.deskBtn.setAttribute("aria-label", mark.label);
      m.deskBtn.title = mark.label;
    }

    // Cursor / placing cue on the overlay.
    m.layer.classList.toggle("is-placing", !!(m.selected && m.fromTray));

    // Tray of unplaced pieces.
    const unplaced = trayKinds(view.decorations, spots);
    const trayKey = JSON.stringify([unplaced, m.selected, m.fromTray]);
    if (trayKey !== m.trayKey) {
      m.trayKey = trayKey;
      const focusKind = unplaced.find((k) => m.trayBtns.get(k) === m.tray.ownerDocument.activeElement);
      if (unplaced.length) {
        const next = new Map<string, HTMLButtonElement>();
        m.tray.replaceChildren(
          ...unplaced.map((kind) => {
            const name = pieceName(kind);
            const active = m.fromTray && m.selected === kind;
            const btn = h(
              "button",
              {
                type: "button",
                class: "btn small decor-tile",
                "data-tray-kind": kind,
                "aria-label": active ? `${name}, selected. Tap the scene or press Enter to place` : name,
                "aria-pressed": String(active),
                title: name,
                onpointerdown: (e: PointerEvent) => startTrayDrag(kind, e),
                onclick: (e: MouseEvent) => trayClick(kind, e),
              },
              artIcon(kind),
            );
            next.set(kind, btn);
            return btn;
          }),
        );
        m.trayBtns = next;
        if (focusKind) m.trayBtns.get(focusKind)?.focus({ preventScroll: true });
      } else {
        m.trayBtns.clear();
        m.tray.replaceChildren(h("span", { class: "decor-empty muted" }, "All pieces are placed. Drag one back here to put it away."));
      }
    }

    // Header status and Put away button.
    const placedSelected = m.selected && !m.fromTray && spots[m.selected] ? m.selected : undefined;
    m.putAwayBtn.hidden = !placedSelected;
    if (placedSelected) m.putAwayBtn.setAttribute("aria-label", `Put away ${pieceName(placedSelected)}`);
    const text =
      m.note ||
      (m.selected && m.fromTray
        ? `Tap to place the ${pieceName(m.selected)}.`
        : placedSelected
          ? pieceName(placedSelected)
          : unplaced.length
            ? "Drag a piece, or pick one below."
            : "Drag a piece to move it.");
    if (m.status.textContent !== text) m.status.textContent = text;
  }

  /** Enters Decorate mode until Done (or Focus / Escape). */
  function start() {
    if (!me() || me()!.timer.phase === "focus") return;
    o.popups.close();
    o.ensureScene();
    if (!mode) {
      const layer = h("div", { class: "decor-layer", "data-in": "both", onclick: layerClick });
      const ghost = h("span", { class: "prop decor-ghost", "aria-hidden": "true", hidden: true });
      const deskBtn = h("button", { type: "button", class: "decor-mark", "data-mark": "desk", onclick: () => deskPicker() });
      layer.append(deskBtn, ghost);
      o.scene.classList.add("decorating");
      o.scene.append(layer);

      const status = h("p", { class: "decor-status", role: "status" });
      const putAwayBtn = h("button", {
        type: "button",
        class: "btn small quiet decor-put-away",
        hidden: true,
        onclick: () => mode?.selected && !mode.fromTray && putAway(mode.selected, true),
      }, "Put away");
      const doneBtn = h("button", { type: "button", class: "btn small primary decor-done", onclick: () => done() }, "Done");
      const tray = h("div", { class: "decor-tray", role: "group", "aria-label": "Unplaced decorations" });
      const card = h("div", { class: "decor-bar frame", role: "region", "aria-label": "Decorate" }, h("div", { class: "decor-bar-head" }, status, h("div", { class: "decor-bar-actions" }, putAwayBtn, doneBtn)), tray);
      const from = o.cards.ownerDocument.activeElement as HTMLElement | null;
      o.cards.prepend(card);

      mode = {
        layer,
        deskBtn,
        handles: new Map(),
        card,
        status,
        putAwayBtn,
        tray,
        trayBtns: new Map(),
        ghost,
        fromTray: false,
        note: "",
        trayKey: "",
        from,
        offBack: onBack(() => done(), OVER.card),
      };
      draw();
    }
    mode.card.scrollIntoView({ block: "nearest" });
    (mode.trayBtns.values().next().value ?? mode.handles.values().next().value ?? mode.card.querySelector<HTMLElement>(".decor-done"))?.focus({ preventScroll: true });
  }

  /** Leaves Decorate mode, however it ended. */
  function done() {
    const was = mode;
    if (!was) return;
    flushNudge();
    mode = undefined;
    slot.close();
    const doc = was.card.ownerDocument, held = doc.activeElement;
    const mine = held === doc.body || was.card.contains(held) || was.layer.contains(held);
    was.offBack();
    was.card.remove();
    was.layer.remove();
    o.scene.classList.remove("decorating");
    o.peek(undefined);
    if (mine && was.from?.isConnected) was.from.focus({ preventScroll: true });
  }

  return {
    use: () => start(),
    active: () => !!mode,
    peek(scene: SceneId) {
      if (!mode) return;
      flushNudge();
      if (mode.selected && !mode.fromTray) mode.selected = undefined;
      o.peek(scene);
      draw();
    },
    /** Call with each new view. Decorating isn't for a Focus: what is open closes. */
    update() {
      if (me()?.timer.phase === "focus") return mode ? done() : slot.close();
      draw();
      slot.redraw();
    },
    dispose: () => done(),
  };
}
