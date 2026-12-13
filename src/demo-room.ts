// A demo Room for the signed-out home page: two mock Members sitting at their
// Desks in the real Room scene, bobbing their heads, with no Firebase. It
// feeds a made-up RoomState through the same roomView and createScene the
// Room uses.
import { createScene, fitScale, ROOM_H, ROOM_W } from "./room-scene";
import { h } from "./dom";
import type { RoomState } from "./room-client";
import { roomView } from "./view-model";

const ANA = "demo-ana";
const KAI = "demo-kai";
const VISITOR = "demo-visitor";

export function demoRoom() {
  const start = Date.now();
  const state: RoomState = {
    profiles: {
      [ANA]: { name: "Ana", character: { base: "cat", tint: "#f2c48d", head: "bow", face: "", neck: "" } },
      [KAI]: { name: "Kai", character: { base: "octopus", tint: "#5fb7e5", head: "", face: "glasses", neck: "scarf" } },
    },
    room: {
      meta: { name: "Ana & Kai", createdAt: start, joinKey: "demo", theme: "lofi" },
      desks: { 0: ANA, 1: KAI },
      members: { [ANA]: { desk: "0", joinedAt: start }, [KAI]: { desk: "1", joinedAt: start } },
      connections: {},
      mugs: { [ANA]: { level: 6, refilledAt: start }, [KAI]: { level: 5, refilledAt: start } },
      bottles: { [ANA]: { level: 4, refilledAt: start }, [KAI]: { level: 5, refilledAt: start } },
      events: {},
    },
  };
  const room = state.room!;
  const noop = () => {};
  const scene = createScene({ onSelect: noop, onRefill: noop, onBubble: noop });
  scene.el.setAttribute("aria-label", "Ana the cat and Kai the octopus sitting at their Desks");
  const box = h("div", { class: "scene-box demo-scene" }, scene.el);

  function refresh() {
    const now = Date.now();
    // Both stay Online, so they stay seated and awake.
    for (const uid of [ANA, KAI]) room.connections![uid] = { demo: { device: "desktop", lastActive: now } };
    scene.update(roomView(state, VISITOR, now), null, now);
    // Out of step, so the two heads don't bob in unison.
    scene.el.querySelectorAll<HTMLElement>(".character-btn").forEach((c, i) => c.style.setProperty("--bob-delay", `${i * -0.45}s`));
  }

  const fit = () => {
    // Whole-number scales stay crisp; on a narrow phone, fill the width instead of dropping to 1x.
    const parent = box.parentElement;
    const pad = parent ? parseFloat(getComputedStyle(parent).paddingLeft) + parseFloat(getComputedStyle(parent).paddingRight) : 0;
    const w = parent ? parent.clientWidth - pad : ROOM_W * 2;
    const k = w >= ROOM_W * 2 ? fitScale(w, Infinity) : Math.max(1, w / ROOM_W);
    box.style.setProperty("--scene-w", `${ROOM_W * k}px`);
    box.style.setProperty("--scene-h", `${ROOM_H * k}px`);
    scene.el.style.transform = `scale(${k})`;
  };
  const ro = new ResizeObserver(fit);
  queueMicrotask(() => box.parentElement && ro.observe(box.parentElement));

  refresh();
  const tick = window.setInterval(refresh, 1000);
  return {
    el: box,
    stop() {
      clearInterval(tick);
      ro.disconnect();
    },
  };
}
