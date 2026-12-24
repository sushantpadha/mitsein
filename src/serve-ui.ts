// The Send panel's Serve: to the chosen Member or to myself, saying why not, and which Dish when there are several.
// The keyboard is never left on a button that has gone or been disabled.
import { client } from "./client";
import { isDish } from "./content/recipes";
import { dishName } from "./dish-view";
import { h } from "./dom";
import type { RoomContext } from "./panels";
import type { MemberView, RoomView } from "./view-model";

export function serveControls(ctx: RoomContext) {
  let view: RoomView | undefined;
  let to: string | null = null;
  /** Whom the list of Dishes is open for. */
  let picking: string | null = null;
  const reason = h("p", { class: "muted serve-why" });
  const status = h("p", { class: "muted", role: "status", tabindex: -1, "aria-label": "Serving" });
  /** A serve is being written: more presses are ignored, or the second would find the Dish gone. */
  let sending = false;
  const picker = h("div", { class: "row serve-pick", role: "group", "aria-label": "Which Dish?", hidden: true });
  const press = (who: string | null) => {
    if (!who || !view || sending) return;
    status.textContent = "";
    const kinds = dishes(view);
    if (kinds.size === 1) return send(who, [...kinds.values()][0]);
    picking = picking === who ? null : who;
    draw();
    (picker.querySelector("button") as HTMLElement | null)?.focus();
  };
  const button = h("button", { class: "btn small", "data-kind": "serve", onclick: () => press(to) });
  const self = h("button", { class: "btn small", "data-serve": "self", onclick: () => press(view?.members.find((m) => m.isMe)?.uid ?? null) }, "Serve yourself");

  /** The Pantry's Dishes by kind, each the longest there. */
  const dishes = (v: RoomView) => new Map(v.pantry.filter((x) => isDish(x.kind)).map((x) => [x.kind, x.id]));
  /** Why `m` can't be served now. */
  const why = (v: RoomView, m: MemberView) =>
    !dishes(v).size ? "No Dish in the Pantry. Cook one at the Campfire." : m.dish ? (m.isMe ? "Your Desk still has a Dish." : `${m.name}'s Desk still has a Dish.`) : "";

  function send(who: string, id: string) {
    if (sending || !view) return;
    sending = true;
    picking = null;
    draw();
    const target = view.members.find((m) => m.uid === who);
    const served = `Served ${dishName([...dishes(view)].find(([, x]) => x === id)?.[0])} to ${target?.isMe ? "yourself" : (target?.name ?? "them")}.`;
    client
      .serve(ctx.roomId, who, id)
      .then(
        (r) => (status.textContent = r === "served" ? served : r === "gone" ? "Not served: someone used that Dish first." : "Not served: that Desk already has a Dish."),
        (e) => (console.warn("Not served:", e), (status.textContent = "Not served. Try again.")),
      )
      .finally(() => (sending = false));
  }

  let shown = "";
  function draw() {
    if (!view) return;
    // Read before anything is disabled or replaced.
    const held = button.ownerDocument.activeElement as HTMLElement | null;
    const inPicker = !!held && picker.contains(held);
    const origin = inPicker ? (picker.dataset.for === "self" ? self : button) : held === button ? button : held === self ? self : null;
    const v = view, me = v.members.find((m) => m.isMe), them = v.members.find((m) => m.uid === to);
    const kinds = dishes(v);
    const free = (m: MemberView) => !ctx.busy(m.uid) && (!me || !ctx.busy(me.uid));
    const whyThem = them ? why(v, them) : "";
    const label = kinds.size === 1 ? `Serve ${dishName([...kinds.keys()][0])}` : "Serve a Dish";
    button.textContent = label;
    button.disabled = !them || !!whyThem || !free(them);
    button.setAttribute("aria-label", them ? `${label} to ${them.name}${whyThem ? `: ${whyThem}` : button.disabled ? ": walk over, not now" : ": walk over"}` : label);
    const whyMe = me ? why(v, me) : "";
    self.disabled = !me || !!whyMe;
    self.setAttribute("aria-label", whyMe ? `Serve yourself: ${whyMe}` : "Serve yourself");
    self.title = whyMe;
    // Why a button is off, in words; the same sentence once.
    const waiting = them && !whyThem && !free(them) ? "Not now: wait for the walk to finish." : "";
    reason.textContent = [...new Set([whyThem || waiting, whyMe])].filter(Boolean).join(" ");
    reason.hidden = !reason.textContent;
    const target = v.members.find((m) => m.uid === picking);
    if (!target || why(v, target) || kinds.size < 2 || (!target.isMe && picking !== to)) picking = null;
    picker.hidden = !picking;
    // Rebuilt only on a change, so the keyboard stays on its button.
    const key = picking ? JSON.stringify([picking, [...kinds]]) : "";
    if (key !== shown) fill(key, kinds);
    if (!origin) return;
    if (inPicker && !picker.hidden) {
      if (!held!.isConnected) picker.querySelector("button")?.focus();
    } else if (inPicker || origin.disabled) (origin.disabled ? status : origin).focus({ preventScroll: true });
  }

  function fill(key: string, kinds: Map<string, string>) {
    shown = key;
    const who = picking, target = view!.members.find((m) => m.uid === who);
    picker.dataset.for = target?.isMe ? "self" : "them";
    picker.replaceChildren(
      ...(who
        ? [
            h("span", { class: "label" }, target!.isMe ? "For yourself:" : `For ${target!.name}:`),
            ...[...kinds].map(([kind, id]) => h("button", { class: "btn small", "data-dish": kind, onclick: () => send(who, id) }, dishName(kind))),
            h("button", { class: "btn small quiet", onclick: () => ((picking = null), draw()) }, "Cancel"),
          ]
        : []),
    );
  }

  return {
    button,
    self,
    els: [reason, picker, status],
    update(v: RoomView, target: string | null) {
      if (target !== to) status.textContent = "";
      view = v;
      to = target;
      draw();
    },
  };
}
