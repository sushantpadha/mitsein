// Dev-only Effects section of the Layout Editor: play every sound and show every visual effect on a picked
// Character. It drives the real scene and sound code (held effects go through applyHolds into the
// scene's own update), so it can't drift from the Room.
import { DESK_H, footballFloor, kickTarget, roll } from "./desk-layout";
import { h } from "./dom";
import { drinkInfo, drinkKinds, drinkName, type DrinkKind } from "./drinks";
import type { Holds } from "./effect-holds";
import type { createScene } from "./room-scene";
import { soundIds, soundLabels } from "./sound-policy";
import { sounds } from "./sounds";
import type { Presence, RoomView } from "./view-model";

export interface EffectsHost {
  scene: ReturnType<typeof createScene>;
  view(): RoomView | undefined;
  now(): number;
  /** Lays `holds` over the view on every refresh, and refreshes now. */
  hold(holds: Holds): void;
}

export function effectsSection(host: EffectsHost): HTMLElement {
  const holds: Holds = {};
  const set = (patch: Partial<Holds>) => (Object.assign(holds, patch), host.hold({ ...holds }));
  const who = h("select", { "aria-label": "Character" });
  const to = h("select", { "aria-label": "Kiss or Hug receiver" });
  const uid = () => who.value;
  let key = "";
  const fillPeople = () => {
    const ms = host.view()?.members ?? [];
    const k = ms.map((m) => m.uid + m.name).join();
    if (k === key) return;
    key = k;
    for (const [sel, prev] of [[who, who.value], [to, to.value]] as const) {
      sel.replaceChildren(...ms.map((m) => h("option", { value: m.uid }, m.name)));
      if (ms.some((m) => m.uid === prev)) sel.value = prev;
    }
    if (to.value === who.value && ms.length > 1) to.value = ms.find((m) => m.uid !== who.value)!.uid;
    set({ uid: uid() });
  };
  fillPeople();
  // Stops once the section leaves the page.
  const poll = setInterval(() => (section.isConnected ? fillPeople() : clearInterval(poll)), 1000);
  who.addEventListener("change", () => set({ uid: uid() }));

  const btn = (label: string, onclick: () => void) => h("button", { type: "button", onclick }, label);
  const physical = (kind: "kiss" | "hug") => () => {
    const view = host.view();
    if (view) host.scene.physical({ id: `fx-${Date.now()}`, type: "physical", kind, from: uid(), to: to.value, at: host.now() }, view, host.now);
  };
  const kick = () => {
    const view = host.view();
    if (!view?.members.length) return;
    const from = holds.football ?? view.football;
    const path = roll(from, kickTarget(from), footballFloor(Math.max(...view.members.map((m) => m.spot.desk.y + DESK_H))));
    const end = path[path.length - 1];
    set({ football: { x: end.x, y: end.y, via: path.slice(0, -1) } });
  };

  const drink = h("select", { "aria-label": "Held Drink" }, h("option", { value: "" }, "Drink: real"), ...drinkKinds.map((d) => h("option", { value: d }, `${drinkName(d)} (${drinkInfo[d].hot ? "steam" : "condensation"})`)));
  drink.addEventListener("change", () => set({ drink: (drink.value || undefined) as DrinkKind | undefined }));
  const presence = h("select", { "aria-label": "Held presence" }, ...["", "online", "away", "offline"].map((p) => h("option", { value: p }, p ? p[0].toUpperCase() + p.slice(1) : "Presence: real")));
  presence.addEventListener("change", () => set({ presence: (presence.value || undefined) as Presence | undefined }));
  const check = (label: string, on: (v: boolean) => void) => {
    const c = h("input", { type: "checkbox" });
    c.addEventListener("change", () => on(c.checked));
    return h("label", { style: { display: "block" } }, c, ` ${label}`);
  };
  const cooled = check("Cooled", (v) => set({ cooled: v || undefined }));
  /** Who is held blushing, so the blush follows the pick and Clear finds it. */
  let blushed = "";
  const setBlush = (on: boolean) => {
    if (blushed) host.scene.blush(blushed, false);
    blushed = on ? uid() : "";
    if (blushed) host.scene.blush(blushed, true);
  };
  const blush = check("Blushing", setBlush);
  who.addEventListener("change", () => blushed && setBlush(true));
  const clear = () => {
    for (const k of ["drink", "cooled", "presence", "football"] as const) delete holds[k];
    drink.value = presence.value = "";
    for (const c of [cooled, blush]) c.querySelector("input")!.checked = false;
    setBlush(false);
    host.hold({ ...holds });
  };

  const row = (...kids: (Node | string)[]) => h("div", { style: { margin: "4px 0", display: "flex", flexWrap: "wrap", gap: "2px" } }, ...kids);
  const section = h(
    "div",
    { class: "effects-viewer", style: { marginTop: "8px", borderTop: "1px solid #fff4", paddingTop: "4px" } },
    h("strong", {}, "Effects"),
    row("On ", who, " to ", to),
    row(...soundIds.map((s) => btn(`♪ ${soundLabels[s]}`, () => sounds.preview(s)))),
    row(
      btn("Drinking", () => host.scene.oneShot(uid(), "drinking")),
      btn("Tilting", () => host.scene.oneShot(uid(), "tilting")),
      btn("Kiss", physical("kiss")),
      btn("Hug", physical("hug")),
      btn("Kick", kick),
    ),
    row(drink, presence),
    cooled,
    blush,
    btn("Clear holds", clear),
  );
  return section;
}
