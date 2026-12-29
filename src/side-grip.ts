// Phone bottom-panel resize handle (side grip).
import { h } from "./dom";
import type { Shape } from "./screen-shape";

const SIDE_KEY = "mitsein:side-height";

export interface SideGripOpts {
  screen: () => HTMLElement;
  side: () => HTMLElement;
  shape: () => Shape;
  store: { get(k: string): string | null; set(k: string, v: string): void };
  onResize: () => void;
  onDrag: () => void;
}

export function createSideGrip({ screen, side, shape, store, onResize, onDrag }: SideGripOpts) {
  let sideH = Number(store.get(SIDE_KEY)) || 0;
  function apply() {
    const el = screen();
    if (shape() !== "tall" || !sideH) {
      el.classList.remove("sized");
      el.style.removeProperty("--side-h");
      return;
    }
    const max = Math.max(140, el.clientHeight - 130);
    const clamped = Math.max(110, Math.min(max, Math.round(sideH)));
    el.classList.add("sized");
    el.style.setProperty("--side-h", `${clamped}px`);
  }
  const el = h("div", {
    class: "side-grip",
    role: "separator",
    tabIndex: 0,
    "aria-orientation": "horizontal",
    "aria-label": "Resize bottom panel",
    title: "Drag to resize (double-tap to reset)",
    ondblclick: () => ((sideH = 0), store.set(SIDE_KEY, ""), apply(), onResize()),
    onkeydown: (e: KeyboardEvent) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      const base = sideH || side().getBoundingClientRect().height;
      sideH = base + (e.key === "ArrowUp" ? 24 : -24);
      apply();
      store.set(SIDE_KEY, String(Math.round(side().getBoundingClientRect().height)));
      onResize();
    },
  });
  let dragging = false, dragY = 0, dragH = 0;
  el.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || shape() !== "tall") return;
    dragging = true;
    dragY = e.clientY;
    dragH = side().getBoundingClientRect().height;
    el.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  el.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    sideH = dragH + (dragY - e.clientY);
    apply();
    onDrag();
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    store.set(SIDE_KEY, String(Math.round(side().getBoundingClientRect().height)));
    onResize();
  };
  el.addEventListener("pointerup", endDrag);
  el.addEventListener("pointercancel", endDrag);
  return { el, apply };
}
