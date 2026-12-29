// The two popup styles: an attached bubble, with a wedge pointing at its target, and a detached modal with a title.
// One is open at a time. A close button, Escape, the phone's Back or a tap outside closes it and focus goes back to what opened it.
// A `quiet` modal is a card nobody asked for: it blocks nothing, and waits out of sight while another popup is open.
import { onBack, OVER } from "./back";
import { h, svg } from "./dom";

export type Box = { x: number; y: number; w: number; h: number };
type Size = { w: number; h: number };
/** Which side of its target a bubble sits on. */
export type Side = "above" | "below" | "right" | "left";

/** How far the wedge sticks out, the gap kept to the screen's edges, and the closest the wedge gets to a corner. */
export const WEDGE = 6;
export const MARGIN = 4;
export const INSET = 16;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));

/**
 * Where a bubble of `size` goes so it stays inside `bounds` beside `target` (all px in the same space): the first side it
 * fits on, `prefer` first, else the one with most room. `tip` is where the wedge points, along the edge facing the target.
 */
export function placeBubble(target: Box, size: Size, bounds: Size, prefer: Side = "above") {
  const room: Record<Side, number> = {
    above: target.y - size.h - WEDGE - MARGIN,
    below: bounds.h - target.y - target.h - size.h - WEDGE - MARGIN,
    right: bounds.w - target.x - target.w - size.w - WEDGE - MARGIN,
    left: target.x - size.w - WEDGE - MARGIN,
  };
  const order: Side[] = [prefer, "above", "below", "right", "left"];
  const side = order.find((s) => room[s] >= 0) ?? order.reduce((a, b) => (room[b] > room[a] ? b : a));
  const cx = target.x + target.w / 2;
  const cy = target.y + target.h / 2;
  const flat = side === "above" || side === "below";
  const x = clamp(flat ? cx - size.w / 2 : side === "right" ? target.x + target.w + WEDGE : target.x - size.w - WEDGE, MARGIN, bounds.w - size.w - MARGIN);
  const y = clamp(!flat ? cy - size.h / 2 : side === "below" ? target.y + target.h + WEDGE : target.y - size.h - WEDGE, MARGIN, bounds.h - size.h - MARGIN);
  const tip = flat ? clamp(cx - x, INSET, size.w - INSET) : clamp(cy - y, INSET, size.h - INSET);
  return { side, x, y, tip };
}

// The wedge, pointing up, at 2 css px per pixel like the frames: 3 rows stick out and 2 cover the frame's edge.
const ROWS = ["....OO....", "...OPPO...", "..OPPPPO..", ".OPPPPPPO.", "OPPPPPPPPO"];
const WEDGE_SVG = `<svg class="popup-wedge" aria-hidden="true" viewBox="0 0 10 5" width="20" height="10" shape-rendering="crispEdges">${ROWS.flatMap((row, y) =>
  [...row].map((c, x) => (c === "." ? "" : `<rect class="${c === "O" ? "edge" : "fill"}" x="${x}" y="${y}" width="1" height="1"/>`)),
).join("")}</svg>`;
const POINT: Record<Side, { turn: number; at(tip: number, w: number, h: number): [number, number] }> = {
  below: { turn: 0, at: (t) => [t, -1] },
  above: { turn: 180, at: (t, _, h) => [t, h + 1] },
  right: { turn: 270, at: (t) => [-1, t] },
  left: { turn: 90, at: (t, w) => [w + 1, t] },
};

export interface Popup {
  /** The popup's box. */
  el: HTMLElement;
  close(): void;
  /** Changes its title, as its content turns to something else. */
  rename(title: string): void;
}
interface Common {
  content: HTMLElement;
  /** Runs once, however it closed, including when another popup took its place. */
  onclose?(): void;
  /** Takes the focus on opening. */
  focus?: HTMLElement | null;
}
export interface BubbleOptions extends Common {
  /** A box in scene px, or an element. */
  target: Box | HTMLElement;
  /** Its name, shown over the content. */
  label: string;
  side?: Side;
  /** A tour's bubble: no backdrop, so what it points at can still be tapped, and no tap outside closes it. The panel stays as it is. */
  loose?: boolean;
}
export interface ModalOptions extends Common {
  title: string;
  /** No backdrop, no focus taken and no closing on a tap outside; it sits at the top of the `area`. */
  quiet?: boolean;
}
export type Popups = ReturnType<typeof createPopups>;

/**
 * The popups of one screen, drawn over all of `root`, quiet ones inside `area`. `scene` is the scaled scene that
 * scene-px targets refer to; `home` takes the focus when what opened a popup is gone. `onopen` hears whether one is up (a quiet
 * card doesn't count), before the focus goes back.
 */
export function createPopups(
  root: HTMLElement,
  o: {
    scene: HTMLElement;
    area: HTMLElement;
    home(): HTMLElement | null;
    onopen?(open: boolean): void;
    /** Where a quiet card sits, if not inside `area`. */
    quiet?: HTMLElement;
    /** Set where popups keep off the Room: the part of the screen they open in, else null. */
    dock?(): DOMRect | null;
  },
) {
  const layer = h("div", { class: "popups" });
  root.append(layer);
  type Open = { popup: Popup; box: HTMLElement; from: HTMLElement | null; dispose(restore: boolean): void; place(): void };
  let open: Open | undefined;
  let card: Open | undefined;

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    e.preventDefault();
    (open ?? card)?.popup.close();
  };
  // Keys go to the document the screen is in, which Pop out changes.
  let keys: Document | undefined;
  const listen = () => {
    const doc = open || card ? layer.ownerDocument : undefined;
    if (keys === doc) return;
    keys?.removeEventListener("keydown", onKey);
    doc?.addEventListener("keydown", onKey);
    keys = doc;
  };
  const place = () => (listen(), open?.place());
  root.addEventListener("scroll", place, true);

  function restore(els: (HTMLElement | null)[]) {
    for (const el of els) {
      if (!el?.isConnected) continue;
      el.focus({ preventScroll: true });
      if (el.ownerDocument.activeElement === el) return;
    }
  }

  function show(kind: "bubble" | "modal", name: string, c: Common, target?: Box | HTMLElement, side?: Side, quiet?: boolean, loose?: boolean): Popup {
    const active = layer.ownerDocument.activeElement as HTMLElement | null;
    // Replacing a popup from inside it: the new one hands focus back to what opened the first.
    const from = open?.box.contains(active) ? open.from : active === layer.ownerDocument.body ? null : active;
    (quiet ? card : open)?.dispose(false);

    const popup: Popup = {
      el: null!,
      rename(next) {
        box.setAttribute("aria-label", next);
        box.querySelector(".popup-title")!.textContent = next;
      },
      close: () => (open?.popup === popup ? open : card?.popup === popup ? card : undefined)?.dispose(true),
    };
    const x = h("button", { class: "btn small popup-close", "aria-label": "Close", onclick: () => popup.close() }, "✕");
    const wedge = kind === "bubble" ? (svg(WEDGE_SVG) as SVGElement) : null;
    const scroll = h("div", { class: "popup-scroll" }, h("div", { class: "popup-head" }, h(kind === "modal" ? "h2" : "span", { class: "popup-title" }, name), x), c.content);
    const box = (popup.el = h("div", { class: `popup frame popup-${kind}${quiet ? " popup-quiet" : ""}`, role: "dialog", "aria-label": name, tabindex: -1 }, scroll));
    if (wedge) box.prepend(wedge);
    const backdrop = quiet || loose ? null : h("div", { class: `popup-backdrop${kind === "modal" ? " dim" : ""}`, onclick: () => popup.close() });

    let last: Box | undefined;
    const locate = () => {
      const base = layer.getBoundingClientRect();
      if (target && "nodeType" in target) {
        // A target that left the page keeps the bubble where it was.
        if (!target.isConnected) return last;
        const r = target.getBoundingClientRect();
        return (last = { x: r.x - base.x, y: r.y - base.y, w: r.width, h: r.height });
      }
      const r = o.scene.getBoundingClientRect();
      const k = r.width / o.scene.offsetWidth;
      return target && { x: r.x - base.x + target.x * k, y: r.y - base.y + target.y * k, w: target.w * k, h: target.h * k };
    };
    /** Docked, a popup is a sheet at the top of the dock; a tour's bubble still points, but from inside it. */
    const dock = (d: DOMRect) => {
      const base = layer.getBoundingClientRect();
      const area = { x: d.x - base.x, y: d.y - base.y, w: d.width, h: d.height };
      const top = Math.max(MARGIN, Math.round(area.y + MARGIN));
      // Never overflow below the screen's bottom edge, even on short phones or when the content grows.
      const room = layer.clientHeight > 0 ? Math.min(area.h - 2 * MARGIN, layer.clientHeight - top - MARGIN) : area.h - 2 * MARGIN;
      const maxH = Math.max(80, room);
      box.style.right = "auto";
      box.style.maxHeight = `${maxH}px`;
      if (!loose) {
        const w = Math.min(area.w - 2 * MARGIN, 520);
        box.style.width = `${w}px`;
        box.style.left = `${Math.round(area.x + (area.w - w) / 2)}px`;
        box.style.top = `${top}px`;
        if (wedge) wedge.style.display = "none";
        return;
      }
      const at = locate();
      if (!at || !wedge) return;
      const size = { w: box.offsetWidth, h: Math.min(box.offsetHeight, maxH) };
      point(placeBubble({ ...at, x: at.x - area.x, y: at.y - area.y }, size, area, side), size, area.x, area.y);
    };
    const point = (p: ReturnType<typeof placeBubble>, size: Size, dx = 0, dy = 0) => {
      box.style.left = `${Math.round(p.x + dx)}px`;
      box.style.top = `${Math.round(p.y + dy)}px`;
      box.dataset.side = p.side;
      const [cx, cy] = POINT[p.side].at(p.tip, size.w, size.h);
      wedge!.style.left = `${Math.round(cx - 10 - box.clientLeft)}px`;
      wedge!.style.top = `${Math.round(cy - 5 - box.clientTop)}px`;
      wedge!.style.rotate = `${POINT[p.side].turn}deg`;
    };
    // A modal sits in the middle of the `area` (the Room, beside the side panel), or of the whole screen where it is too wide for that.
    const centre = () => {
      box.style.left = box.style.right = "";
      const base = layer.getBoundingClientRect(), r = o.area.getBoundingClientRect();
      if (!r.width || box.offsetWidth + 2 * MARGIN > r.width) return;
      box.style.left = `${r.left - base.left}px`;
      box.style.right = `${base.right - r.right}px`;
    };
    const position = () => {
      if (quiet) return;
      // Cleared for a screen that has changed shape under it.
      box.style.width = box.style.maxHeight = box.style.top = box.style.right = "";
      if (wedge) wedge.style.display = "";
      const d = o.dock?.();
      box.classList.toggle("popup-docked", !!d && !loose);
      if (d) return dock(d);
      if (kind === "modal") return centre();
      if (!wedge) return;
      const at = locate();
      if (!at) return;
      const size = { w: box.offsetWidth, h: box.offsetHeight };
      point(placeBubble(at, size, { w: layer.clientWidth, h: layer.clientHeight }, side), size);
    };
    const resized = quiet ? null : new ResizeObserver(position);

    const offBack = onBack(() => popup.close(), quiet ? OVER.card : OVER.popup);

    const entry: Open = {
      popup,
      box,
      from: quiet ? null : from,
      place: position,
      dispose(back) {
        // Only take the focus back if it hasn't gone somewhere else meanwhile. A quiet card never had it unless given.
        const now = box.ownerDocument.activeElement;
        const held = box.contains(now) || (!quiet && (!now || now === box.ownerDocument.body || !!backdrop?.contains(now)));
        if (quiet) card = undefined;
        else open = undefined;
        offBack();
        resized?.disconnect();
        backdrop?.remove();
        box.remove();
        if (card) card.box.hidden = !!open;
        listen();
        if (!quiet && !loose) o.onopen?.(false);
        if (back && held) restore([entry.from, target && "nodeType" in target ? target : null, o.home()]);
        c.onclose?.();
      },
    };
    if (quiet) {
      card = entry;
      box.hidden = !!open;
      (o.quiet ?? o.area).append(box);
    } else {
      open = entry;
      if (card) card.box.hidden = true;
      layer.append(...(backdrop ? [backdrop] : []), box);
      if (!loose) o.onopen?.(true);
    }
    listen();
    position();
    if (resized) for (const el of [layer, box, o.area, o.scene.parentElement!]) resized.observe(el);
    if (!quiet) (c.focus ?? c.content.querySelector<HTMLElement>("button, a[href], input, [tabindex]") ?? box).focus({ preventScroll: true });
    return popup;
  }

  return {
    bubble: (b: BubbleOptions) => show("bubble", b.label, b, b.target, b.side, false, b.loose),
    modal: (m: ModalOptions) => show("modal", m.title, m, undefined, undefined, m.quiet),
    /** Whether any popup is up, a quiet card included. */
    busy: () => !!(open || card),
    /** Closes the popup in front, leaving a quiet card: that one is closed by its own handle. */
    close: () => open?.popup.close(),
    /** The screen is going: closes both. */
    dispose: () => (open?.popup.close(), card?.popup.close()),
    /** Call when the scene rescales or the screen moves to another window. */
    place,
  };
}
