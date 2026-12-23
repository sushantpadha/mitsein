// Taps on the floor: a press and release of one pointer that stays put (not a drag, pinch or scroll), off every
// button and other Character, asks what it does: use a thing, or walk there with a marker where the Character will
// stand. A few times a second.
import { ROOM_W } from "./desk-layout";
import { h } from "./dom";

type Pt = { x: number; y: number };
/** A tap moves less than this, in CSS px. */
const SLOP = 8;
/** At most one walk write in this long; a later tap replaces one still waiting. */
const EVERY = 250;
const THINGS = 'button:not(.character-btn.me), a, input, [role="button"], .tappable';

export function floorTaps(
  scene: HTMLElement,
  opts: {
    /** What a tap at `at` (Room px, the scene drawn `k` times size) does, and where its marker goes; null for nothing. */
    tap(at: Pt, k: number): { mark?: Pt; run(): void } | null | undefined;
  },
) {
  let sent = 0;
  let pending: (() => void) | undefined;
  let timer: number | undefined;
  let scrolled = 0;
  /** Ends the press under way. */
  let drop: (() => void) | undefined;

  const send = () => {
    timer = undefined;
    sent = Date.now();
    const run = pending;
    pending = undefined;
    run?.();
  };
  /** Drops a tap still waiting for its turn. */
  const cancel = () => {
    clearTimeout(timer);
    timer = pending = undefined;
  };
  const tap = (at: Pt, k: number) => {
    const does = opts.tap(at, k);
    if (!does) return;
    scene.querySelector(".floor-mark")?.remove();
    const to = does.mark;
    if (to) {
      const mark = h("span", { class: "floor-mark", "aria-hidden": "true", style: { left: `${to.x + 8}px`, top: `${to.y + 15}px` } });
      scene.append(mark);
      setTimeout(() => mark.remove(), 900);
    }
    pending = does.run;
    if (timer === undefined) timer = window.setTimeout(send, Math.max(0, sent + EVERY - Date.now()));
  };

  const down = (e: PointerEvent) => {
    // A second finger makes it a pinch.
    if (!e.isPrimary) return drop?.();
    drop?.();
    if (e.button !== 0 || (e.target as Element).closest(THINGS) || Date.now() - scrolled < 100) return;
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
      tap({ x: (m.clientX - r.left) / k, y: (m.clientY - r.top) / k }, k);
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
    cancel,
    /** Forgets the press under way, so lifting it does nothing. */
    drop: () => drop?.(),
    dispose() {
      drop?.();
      clearTimeout(timer);
      scene.removeEventListener("pointerdown", down);
      scene.ownerDocument.removeEventListener("scroll", gliding, true);
    },
  };
}
