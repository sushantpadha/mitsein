// Taps on the floor: a press and release of one pointer that stays put (not a drag, pinch or scroll), off every
// button and other Character, shows a marker where the Character will stand and asks to walk there, a few times a second.
import { ROOM_W } from "./desk-layout";
import { h } from "./dom";
import type { SceneId } from "./layout-registry";

type Pt = { x: number; y: number };
/** A tap moves less than this, in CSS px. */
const SLOP = 8;
/** At most one walk write in this long; a later tap replaces one still waiting. */
const EVERY = 250;
const THINGS = 'button:not(.character-btn.me), a, input, [role="button"], .tappable';

export function floorTaps<To extends Pt & { scene: SceneId }>(
  scene: HTMLElement,
  opts: {
    /** Where a tap at `at` (Room px) would send my Character; null for nowhere. */
    landing(at: Pt): To | null | undefined;
    walk(to: To): void;
    /** Asked as the pointer goes down: true leaves this tap alone. */
    blocked?(): boolean;
  },
) {
  let sent = 0;
  let pending: To | undefined;
  let timer: number | undefined;
  let scrolled = 0;
  /** Ends the press under way. */
  let drop: (() => void) | undefined;

  const send = () => {
    timer = undefined;
    sent = Date.now();
    if (pending) opts.walk(pending);
    pending = undefined;
  };
  const tap = (at: Pt) => {
    const to = opts.landing(at);
    if (!to) return;
    const mark = h("span", { class: "floor-mark", "aria-hidden": "true", style: { left: `${to.x + 8}px`, top: `${to.y + 15}px` } });
    scene.querySelector(".floor-mark")?.remove();
    scene.append(mark);
    setTimeout(() => mark.remove(), 900);
    pending = to;
    if (timer === undefined) timer = window.setTimeout(send, Math.max(0, sent + EVERY - Date.now()));
  };

  const down = (e: PointerEvent) => {
    // A second finger makes it a pinch.
    if (!e.isPrimary) return drop?.();
    drop?.();
    if (e.button !== 0 || (e.target as Element).closest(THINGS) || opts.blocked?.() || Date.now() - scrolled < 100) return;
    // The scene moves into the Pop out window and back, so listen wherever it is now.
    const win = scene.ownerDocument.defaultView ?? window;
    const moved = (m: PointerEvent) => Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) >= SLOP;
    const on = (m: PointerEvent) => m.pointerId === e.pointerId && moved(m) && end();
    const up = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      end();
      if (moved(m)) return;
      // The scene is scaled by CSS.
      const r = scene.getBoundingClientRect(), k = r.width / ROOM_W;
      tap({ x: (m.clientX - r.left) / k, y: (m.clientY - r.top) / k });
    };
    const second = (m: PointerEvent) => m.pointerId !== e.pointerId && end();
    const scroll = () => ((scrolled = Date.now()), end());
    const listeners = [["pointermove", on], ["pointerup", up], ["pointercancel", end], ["pointerdown", second], ["scroll", scroll], ["wheel", end]] as const;
    function end() {
      for (const [type, f] of listeners) win.removeEventListener(type, f as EventListener, true);
      drop = undefined;
    }
    for (const [type, f] of listeners) win.addEventListener(type, f as EventListener, true);
    drop = end;
  };
  // A scroll that is still gliding when the finger lands is stopped by it, not tapped through.
  const gliding = () => (scrolled = Date.now());
  scene.ownerDocument.addEventListener("scroll", gliding, true);
  scene.addEventListener("pointerdown", down);

  return {
    dispose() {
      drop?.();
      clearTimeout(timer);
      scene.removeEventListener("pointerdown", down);
      scene.ownerDocument.removeEventListener("scroll", gliding, true);
    },
  };
}
