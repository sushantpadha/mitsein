// Cooking at the Campfire: walk there, then the pot's modal, with the Pantry's ingredients to pick, the recipes found so
// far and what was just cooked. Its own chunk: import it with `import()`.
import { client } from "../client";
import { itemOf } from "../content/items";
import { dishes, type Dish, type DishKind } from "../content/recipes";
import { h, svg } from "../dom";
import type { Popup, Popups } from "../popup";
import type { RoomView } from "../view-model";
import { cookable, dropped, goesIn, makeFrom, POT_MAX, POT_MIN, prune } from "./cooking";
import { namer } from "./names";
import { itemList } from "./ui";
import { untilThere } from "../walk-end";

export interface CookingUiOptions {
  roomId: string;
  popups: Popups;
  view(): RoomView | null;
  /** Whether a Member's Character is on its way somewhere. */
  walking(uid: string): boolean;
  hear(sound: "drop" | "ready"): void;
}
export type CookingUi = ReturnType<typeof cookingUi>;

const art = (markup: string) => h("span", { class: "item-art", "aria-hidden": "true" }, svg(markup));

export function cookingUi(o: CookingUiOptions) {
  let waiting: (() => void) | undefined;
  /** The modal under way. */
  let open: { popup: Popup; draw(force?: boolean): void } | undefined;
  const name = namer(o.view, () => open?.draw(true));
  const me = () => o.view()?.members.find((m) => m.isMe);
  const atFire = () => me()?.timer.phase === "break" && me()!.activity === "cook";
  const cancel = () => (waiting?.(), (waiting = undefined));

  function pot() {
    const body = h("div", { class: "cooking", tabindex: -1, role: "group", "aria-label": "Cooking pot" });
    const chosen = new Set<string>();
    let inPot = new Set<string>();
    /** After I pick: hears what went in. */
    const fill = () => {
      if (dropped(inPot, chosen)) o.hear("drop");
      inPot = new Set(chosen);
    };
    let note = "", busy = false, shown = "";
    let made: { kind: DishKind; first: boolean } | undefined;
    const focus = (act: string | undefined) => ((act && body.querySelector<HTMLElement>(`[data-act="${act}"]:not(:disabled)`)) || body).focus({ preventScroll: true });
    const button = (act: string, label: string, cls: string, onclick: () => void) => h("button", { type: "button", class: cls, "data-act": act, onclick }, label);

    function cook() {
      busy = true;
      note = "";
      draw(true);
      client.cook(o.roomId, [...chosen]).then(
        (r) => {
          busy = false;
          if (r.result === "cooked") ((made = r), chosen.clear(), body.isConnected && o.hear("ready"));
          else note = "Someone used that first. Nothing was cooked, and what's left is still in the Pantry.";
          draw(true);
          if (body.isConnected) focus(made ? "again" : "cook");
        },
        (e) => {
          console.warn("Not cooked:", e);
          busy = false;
          note = "That didn't save. Try again.";
          draw(true);
          if (body.isConnected) focus("cook");
        },
      );
    }

    function card({ kind, first }: { kind: DishKind; first: boolean }): Node[] {
      const dish = itemOf(kind);
      return [
        h(
          "div",
          { class: "cook-result", role: "status" },
          art(dish.art),
          ...(first ? [h("b", { class: "cook-new" }, "New!")] : []),
          h("b", {}, dish.name),
          h("span", {}, "It's in the Pantry."),
        ),
        button("again", "Cook more", "btn primary", () => ((made = undefined), draw(true), focus(undefined))),
        button("done", "Done", "btn small", () => open?.popup.close()),
      ];
    }

    function recipes(view: RoomView, items: RoomView["pantry"]): Node[] {
      // The Mystery Stew is listed once made, but is no recipe to count.
      const all = Object.keys(dishes) as DishKind[], found = all.filter((k) => Object.hasOwn(view.found, k));
      const named = all.filter((k) => (dishes[k] as Dish).of);
      const row = (kind: DishKind) => {
        const dish = itemOf(kind), from = makeFrom(kind, items);
        const words = h("span", {}, h("b", {}, dish.name), h("br", {}), goesIn(kind), ...(from ? [h("br", {}), h("em", {}, "You can make this now")] : []));
        if (!from) return h("li", {}, h("div", { class: "recipe" }, art(dish.art), words));
        const pick = () => {
          chosen.clear();
          for (const x of from) chosen.add(x.id);
          fill();
          note = "";
          draw(true);
          focus("cook");
        };
        return h("li", {}, h("button", { type: "button", class: "btn small recipe", "data-act": `recipe-${kind}`, disabled: busy, onclick: pick }, art(dish.art), words));
      };
      const left = named.filter((k) => !found.includes(k)).length;
      return [
        h("h3", {}, `Recipes, ${named.length - left} of ${named.length} found`),
        ...(found.length ? [h("ul", { class: "recipes" }, ...found.map(row))] : []),
        h("p", { class: "muted" }, left ? `${left} more ${left === 1 ? "recipe" : "recipes"} to find. Try a mix.` : "You have found every recipe."),
      ];
    }

    function choosing(view: RoomView): Node[] {
      const items = view.pantry.filter((x) => cookable(x.kind));
      // Picked, then used by someone else.
      if (prune(chosen, items, busy)) note ||= "Someone used something you had picked.";
      const picked = [...chosen].flatMap((id) => items.find((x) => x.id === id) ?? []);
      const pick = { max: POT_MAX, chosen, onChange: () => (fill(), (note = ""), draw(true)) };
      const go = button("cook", busy ? "Cooking…" : "Cook", "btn primary cook-go", cook);
      go.disabled = busy || picked.length < POT_MIN;
      return [
        h("div", { class: "cook-pick" }, items.length ? itemList(items, { view, name, pick }) : h("p", {}, "Nothing to cook with yet. Harvest a crop or catch a fish.")),
        h("p", { role: "status" }, busy ? "Cooking…" : note || (picked.length ? `In the pot: ${picked.map((x) => itemOf(x.kind, x.size).name).join(", ")}${picked.length === POT_MAX ? " (full)" : ""}` : "Pick two or three.")),
        go,
        ...recipes(view, items),
      ];
    }

    /** Redraws when what it shows changes, keeping the keyboard and the list's scroll where they were. */
    function draw(force = false) {
      const view = o.view()!;
      const key = JSON.stringify([view.day, view.pantry.map((x) => [x.id, name(x.by)]), Object.keys(view.found), made]);
      if (key === shown && !force) return;
      shown = key;
      const held = body.ownerDocument.activeElement as HTMLElement | null, inside = body.contains(held), act = held?.dataset.act;
      const scrolled = body.querySelector(".cook-pick")?.scrollTop ?? 0;
      body.replaceChildren(...(made ? card(made) : choosing(view)));
      const list = body.querySelector(".cook-pick");
      if (list) list.scrollTop = scrolled;
      if (inside) focus(act);
    }

    draw();
    let popup: Popup;
    const onclose = () => open?.popup === popup && (open = undefined);
    popup = o.popups.modal({ title: "Campfire", content: body, onclose, focus: body.querySelector<HTMLElement>(".item") ?? body });
    open = { popup, draw };
  }

  return {
    cancel,
    /** Opens the pot once my Character is at the Campfire: call it when I go there to cook. */
    use() {
      cancel();
      const since = Date.now();
      const check = () => {
        const m = me();
        if (!m || m.timer.phase === "focus" || Date.now() - since > 20_000) return cancel();
        if (!atFire() || o.walking(m.uid)) return;
        cancel();
        pot();
      };
      waiting = untilThere(check);
      check();
    },
    /** Call with each new view. The pot closes when I stop cooking. */
    update() {
      if (open && !atFire()) return open.popup.close();
      open?.draw();
    },
    dispose: cancel,
  };
}
