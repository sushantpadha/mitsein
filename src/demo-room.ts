// A live demo Room for the signed-out home page: two mock Members in the real
// Room scene, no Firebase. It feeds a made-up RoomState through the same
// roomView and createScene the Room uses, and every few seconds one of them
// sends the other an Action (and now and then walks over for a Hug).
import { createScene, fitScale, ROOM_H, ROOM_W } from "./room-scene";
import { h } from "./dom";
import { reactionKey, type ActionKind, type RawEvent, type RoomState } from "./room-client";
import { roomView, type EventView } from "./view-model";

const ANA = "demo-ana";
const KAI = "demo-kai";
const VISITOR = "demo-visitor";

/** What happens next, in order, one beat every BEAT_MS. Loops. */
const SCRIPT: ({ from: string; kind: ActionKind } | { from: string; physical: "hug" | "kiss" } | null)[] = [
  null,
  { from: KAI, kind: "heart" },
  null,
  { from: ANA, kind: "smile" },
  null,
  { from: KAI, kind: "marshmallow" },
  null,
  { from: ANA, physical: "hug" },
  null,
  null,
  { from: ANA, kind: "heart" },
  null,
  { from: KAI, kind: "smile" },
  null,
  { from: KAI, physical: "kiss" },
  null,
  null,
];
const BEAT_MS = 3500;
/** A sent Action is Reacted to after this long, so its bubble clears. */
const REACT_AFTER_MS = 4000;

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
      mugs: { [ANA]: { level: 6, refilledAt: start }, [KAI]: { level: 3, refilledAt: start } },
      bottles: { [ANA]: { level: 4, refilledAt: start }, [KAI]: { level: 5, refilledAt: start } },
      events: {},
    },
  };
  const room = state.room!;
  const noop = () => {};
  const scene = createScene({ onSelect: noop, onRefill: noop, onBubble: noop });
  scene.el.setAttribute("aria-label", "A demo Room: Ana the cat and Kai the octopus working side by side");
  const box = h("div", { class: "scene-box demo-scene" }, scene.el);

  let n = 0;
  const other = (uid: string) => (uid === ANA ? KAI : ANA);
  function send(e: RawEvent) {
    const id = `demo-${n++}`;
    room.events![id] = e;
    return id;
  }

  let view = roomView(state, VISITOR, Date.now());
  function refresh() {
    const now = Date.now();
    for (const uid of [ANA, KAI]) room.connections![uid] = { demo: { device: "desktop", lastActive: now } };
    // Keep only the last minute of events, so the demo can run all day.
    for (const [id, e] of Object.entries(room.events!)) if (now - e.at > 60_000) delete room.events![id];
    view = roomView(state, VISITOR, now);
    scene.update(view, null, now);
  }

  function animate(id: string) {
    refresh();
    const e = view.events.find((x) => x.id === id) as EventView | undefined;
    if (!e) return;
    if (e.type === "physical") scene.physical(e, view, Date.now);
    else scene.fly(e, view);
  }

  let beat = 0;
  const timers: number[] = [];
  function next() {
    const step = SCRIPT[beat++ % SCRIPT.length];
    if (!step) return;
    const at = Date.now();
    const to = other(step.from);
    if ("physical" in step) return animate(send({ type: "physical", from: step.from, to, kind: step.physical, at }));
    const actionId = send({ type: "action", from: step.from, to, kind: step.kind, at });
    animate(actionId);
    timers.push(
      window.setTimeout(() => {
        const reply: RawEvent = { type: "reaction", from: to, to: step.from, kind: "aww", at: Date.now(), replyTo: actionId };
        room.events![reactionKey(actionId)] = reply;
        animate(reactionKey(actionId));
      }, REACT_AFTER_MS),
    );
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
  const beats = window.setInterval(next, BEAT_MS);
  return {
    el: box,
    stop() {
      clearInterval(tick);
      clearInterval(beats);
      timers.forEach(clearTimeout);
      ro.disconnect();
    },
  };
}
