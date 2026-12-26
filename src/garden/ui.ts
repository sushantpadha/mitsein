// The Garden's popups: a Plot's bubble and the Pantry, and the Farm's (farm/ui.ts). Its own chunk: import it with `import()`.
import { dayOf, daysBetween } from "../calendar";
import { client } from "../client";
import { produce, stages } from "../content/crop-art";
import { crops, cropOf, seedsIn } from "../content/crops";
import { goodOf } from "../content/goods";
import { itemOf } from "../content/items";
import { isDish } from "../content/recipes";
import { h, svg } from "../dom";
import type { Popup, Popups } from "../popup";
import type { SoundId } from "../sound-policy";
import type { Thing } from "../things";
import type { RoomView } from "../view-model";
import { animalBubble } from "../farm/ui";
import { standsAt } from "./chores";
import { festivalPanel, gave } from "./festival-ui";
import { merchantShop } from "./merchant-ui";
import { visitDay } from "../merchant";
import { namer, signText } from "./names";
import { boosts, PANTRY_CAP, plotName, STAGES, type PantryItem, type PlotView } from "./growth";
import { untilThere } from "../walk-end";

export interface GardenUiOptions {
  roomId: string;
  popups: Popups;
  view(): RoomView | null;
  /** Whether a Member's Character is on its way somewhere. */
  walking(uid: string): boolean;
  /** The thing's element in the scene, for a bubble to point at. */
  target(id: Thing["id"]): HTMLElement;
  /** Plays a sound as mine. */
  hear(sound: SoundId, pitch?: number): void;
  /** Opens the Mailbox, once my Character is at it. */
  mailbox(): void;
  /** Opens the Decorations' list. */
  decorate(): void;
}
/** What a bubble of another file is made with. */
export interface BubbleKit extends GardenUiOptions {
  live(body: HTMLElement, key: () => string, make: () => Node[]): (force?: boolean) => void;
  show(make: (onclose: () => void) => Popup, draw: () => void): void;
  refocus(body: HTMLElement, act: string | undefined): void;
  name(uid: string): string;
}
export type GardenUi = ReturnType<typeof gardenUi>;

export const pic = (markup: string) => h("span", { class: "item-art", "aria-hidden": "true" }, svg(markup));

/** "today", "yesterday", "3 Mar". */
function when(at: number, view: RoomView) {
  const day = dayOf(at, view.tz), ago = daysBetween(day, view.day);
  return ago <= 0 ? "today" : ago === 1 ? "yesterday" : new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** What an item picker is made with. Choosing past `max` does nothing, or with `swap` lets the first choice go. */
export interface Picker {
  max: number;
  chosen: Set<string>;
  onChange(): void;
  swap?: boolean;
  /** Takes the biggest fish of a kind first, for a gift. Otherwise the smallest goes first. */
  biggest?: boolean;
}

/** Pantry items by kind, in name order. A thing with a size (a fish) is apart from one without. */
export function byKind(items: PantryItem[]) {
  const kinds = new Map<string, PantryItem[]>();
  for (const x of items) {
    const key = `${x.kind}${x.size === undefined ? "" : "-cm"}`;
    kinds.set(key, [...(kinds.get(key) ?? []), x]);
  }
  return [...kinds].map(([key, same]) => ({ key, same, ...itemOf(same[0].kind, same[0].size) })).sort((a, b) => a.name.localeCompare(b.name));
}

/** Adds the next item of one kind, or `take`s the last one chosen back. Of a kind there's one of, adding again takes it back. */
export function pickKind(same: PantryItem[], pick: Pick<Picker, "max" | "chosen" | "swap" | "biggest">, take = false) {
  const { chosen, max } = pick, order = [...same].sort((a, b) => (pick.biggest ? -1 : 1) * ((a.size ?? 0) - (b.size ?? 0)) || a.at - b.at || a.id.localeCompare(b.id));
  const mine = order.filter((x) => chosen.has(x.id));
  if (take || (mine.length && (same.length === 1 || max === 1))) return void (mine.length && chosen.delete(mine[mine.length - 1].id));
  const next = order.find((x) => !chosen.has(x.id));
  if (!next) return;
  if (pick.swap && chosen.size >= max) chosen.delete(chosen.values().next().value!);
  if (chosen.size < max) chosen.add(next.id);
}

/** "9 cm", or "9 to 14 cm". */
const sizes = (same: PantryItem[]) => {
  const all = same.map((x) => x.size!), lo = Math.min(...all), hi = Math.max(...all);
  return lo === hi ? `${lo} cm` : `${lo} to ${hi} cm`;
};

/** The item picker: a row for each kind with its count. A press on the row adds one, and "−" takes one back. */
export function itemPicker(items: PantryItem[], pick: Picker): HTMLElement {
  return h(
    "div",
    { class: "item-list" },
    h(
      "ul",
      {},
      ...byKind(items).map(({ key, same, name, art }) => {
        const n = same.filter((x) => pick.chosen.has(x.id)).length, single = same.length === 1 || pick.max === 1;
        const count = same.length > 1 ? ` ×${same.length}` : "", size = same[0].size === undefined ? "" : `, ${sizes(same)}`;
        const press = (take?: boolean) => () => (pickKind(same, pick, take), pick.onChange());
        return h(
          "li",
          {},
          h(
            "button",
            {
              type: "button",
              class: `btn small item${n ? " chosen" : ""}`,
              "data-act": `item-${key}`,
              onclick: press(),
              ...(single ? { "aria-pressed": String(n > 0) } : { "aria-label": `Add ${name}${size}: ${same.length} in the Pantry, ${n} chosen` }),
            },
            pic(art),
            h("span", {}, h("b", {}, name + count), size),
            single ? null : h("span", { class: "item-n" }, n ? String(n) : ""),
          ),
          single ? null : h("button", { type: "button", class: "btn small item-less", "data-act": `less-${key}`, "aria-label": `Take one ${name} back`, "aria-disabled": String(!n), onclick: press(true) }, "−"),
        );
      }),
    ),
  );
}

/** Pantry items grouped by kind, with picture, name, who grew them and when; alike ones are folded into a row with a count. */
export function itemList(items: PantryItem[], o: { view: RoomView; name(uid: string): string }): HTMLElement {
  const list = h("div", { class: "item-list" });
  for (const { same: mine, name, art } of byKind(items)) {
    list.append(h("h3", {}, `${name} ×${mine.length}`));
    const rows = h("ul", {});
    const origin = (item: PantryItem) => (item.gift ? "from the welcome basket" : `${isDish(item.kind) ? "cooked" : goodOf(item.kind) ? "collected" : "grown"} by ${o.name(item.by)}`);
    const row = (item: PantryItem, count: number) => [pic(art), h("span", {}, h("b", {}, count > 1 ? `${name} ×${count},` : name), item.size === undefined ? ` ${origin(item)}, ${when(item.at, o.view)}` : `, ${item.size} cm, caught by ${o.name(item.by)}, ${when(item.at, o.view)}`)];
    // Alike items, one grower's on one day, share a row.
    const alike = new Map<string, PantryItem[]>();
    for (const item of mine) {
      const key = `${item.by} ${!!item.gift} ${dayOf(item.at, o.view.tz)}`;
      alike.set(key, [...(alike.get(key) ?? []), item]);
    }
    for (const same of alike.values()) rows.append(h("li", {}, ...row(same[0], same.length)));
    list.append(rows);
  }
  return list;
}

/** How long after "Clear" before "Dig it up" listens: longer than a double tap. */
const CONFIRM_AFTER = 500;

export function gardenUi(o: GardenUiOptions) {
  let waiting: (() => void) | undefined;
  /** The popup under way, redrawn when what it shows changes. */
  let open: { popup: Popup; draw(): void } | undefined;
  const name = namer(o.view, () => open?.draw());

  /** The action a button does: what keeps the keyboard on it across a redraw. */
  const actOf = (el: Element | null) => (el as HTMLElement | null)?.dataset?.act;
  /** Focuses the button doing `act`, else `body`: never a different action. */
  const refocus = (body: HTMLElement, act: string | undefined) =>
    ((act && body.querySelector<HTMLElement>(`[data-act="${act}"]:not(:disabled)`)) || body).focus({ preventScroll: true });

  /** Redraws `body` only when `key` changes, keeping the keyboard in it. */
  function live(body: HTMLElement, key: () => string, make: () => Node[]) {
    let shown = "";
    return (force = false) => {
      const next = key();
      if (next === shown && !force) return;
      shown = next;
      const held = body.ownerDocument.activeElement, inside = body.contains(held), act = actOf(held);
      body.replaceChildren(...make());
      if (inside) refocus(body, act);
    };
  }

  function show(make: (onclose: () => void) => Popup, draw: () => void) {
    let popup: Popup;
    const onclose = () => open?.popup === popup && (open = undefined);
    popup = make(onclose);
    open = { popup, draw };
  }

  const kit = { ...o, live, show, refocus, name };

  function plotBubble(i: number) {
    const body = h("div", { class: "popup-list plot-bubble", tabindex: -1, role: "group", "aria-label": `Plot ${i + 1}` });
    /** "Clear" was pressed on this crop: asking, since `asked`. */
    let sure = "", asked = 0;
    let note = "";
    const crop = () => o.view()?.plots[i];
    const popup = () => open?.popup;
    /** Closes on success; otherwise says why not and shows what is there now. */
    const act = (run: Promise<string>, done: string) => {
      const mine = popup(), pressed = actOf(body.ownerDocument.activeElement);
      /** Says why not, and hands the keyboard back: disabling the buttons dropped it. */
      const refused = (why: string) => {
        note = why;
        draw(true);
        const now = body.ownerDocument.activeElement;
        if (body.isConnected && (!now || now === body.ownerDocument.body || body.contains(now))) refocus(body, pressed);
      };
      for (const b of body.querySelectorAll("button")) b.disabled = true;
      run.then(
        (result) => {
          if (result === done) return mine?.close();
          refused(result === "full" ? `The Pantry is full (${PANTRY_CAP}). This will wait.` : result === "unripe" ? "Not ripe yet." : "Someone got there first.");
        },
        (e) => (console.warn("Garden:", e), refused("That didn't save. Try again.")),
      );
    };
    const button = (act: string, label: string, onclick: () => void, primary = false) => h("button", { type: "button", class: primary ? "btn primary" : "btn small", "data-act": act, onclick }, label);
    const content = (view: RoomView, p: PlotView | undefined): Node[] => {
      const said = note ? [h("p", { role: "status" }, note)] : [];
      if (!p)
        return [
          h("p", {}, "Plant a seed. Seeds are free."),
          ...seedsIn(view.season).map((kind) => {
            const plant = () => act(client.plant(o.roomId, i, kind), "planted");
            return h("button", { type: "button", class: "btn small seed", "data-act": `plant-${kind}`, onclick: plant }, pic(produce[kind]), h("span", {}, h("b", {}, crops[kind].name), ` ${crops[kind].minutes} min of Focus`));
          }),
          ...said,
        ];
      const kind = cropOf(p.kind), title = kind?.name ?? p.kind;
      const head = h("div", { class: "plot-head" }, pic(stages[p.kind as keyof typeof stages]?.[STAGES.indexOf(p.stage)] ?? itemOf(p.kind).art),
        h("span", {}, h("b", {}, title), ` · ${p.stage}`, h("br", {}), `Planted by ${name(p.by)}`));
      if (p.stage === "ripe") {
        const full = view.pantry.length >= PANTRY_CAP;
        const harvest = button("harvest", "Harvest", () => act(client.harvest(o.roomId, i, p.id), "harvested"), true);
        harvest.disabled = full;
        return [head, harvest, ...(full ? [h("p", { role: "status" }, `The Pantry is full (${PANTRY_CAP}). This will wait.`)] : said)];
      }
      if (sure === p.id)
        // Line for line and button for button what was there, so the bubble stays put and "Keep it" is where "Clear"
        // was. "Dig it up" also ignores the second tap of a double tap.
        return [
          head,
          h("p", {}, "Dig it up for good?"),
          button("dig", "Dig it up", () => performance.now() - asked > CONFIRM_AFTER && act(client.clearPlot(o.roomId, i, p.id), "cleared"), true),
          button("keep", "Keep it", () => ((sure = ""), draw(true), refocus(body, "clear"))),
          ...said,
        ];
      const water = button("water", p.watered === "rain" ? "The rain watered it" : p.watered ? "Watered today" : "Water", () => act(client.water(o.roomId, i, p.id), "watered"), true);
      water.disabled = !!p.watered;
      const ask = () => ((sure = p.id), (asked = performance.now()), draw(true), refocus(body, "keep"));
      // Only the welcome basket plants below nothing. Once watered, or further off, it reads like any crop.
      const togo = p.focus < 0 && !p.watered && p.left <= boosts.other ? "One watering from a friend and this one is ready to pick." : kind ? `About ${p.left} min of Focus to go.` : "This version doesn't know this crop. Reload to see how it grows.";
      return [head, h("p", {}, togo), water, button("clear", "Clear", ask), ...said];
    };
    const draw = live(body, () => {
      const p = crop(), view = o.view()!;
      return JSON.stringify([p?.id, p?.stage, p?.left, p?.watered, p ? name(p.by) : view.season, view.pantry.length >= PANTRY_CAP]);
    }, () => content(o.view()!, crop()));
    draw();
    show((onclose) => o.popups.bubble({ target: o.target(`plot-${i + 1}`), label: `Plot ${i + 1}`, content: body, onclose, focus: body.querySelector<HTMLElement>("button:not(:disabled)") ?? body }), () => {
      draw();
      const el = body.closest(".popup");
      el?.setAttribute("aria-label", plotName(i, crop()));
    });
  }

  function pantry() {
    const body = h("div", { class: "pantry", tabindex: -1, role: "group", "aria-label": "Pantry items" });
    const draw = live(body, () => {
      const view = o.view()!;
      return JSON.stringify([view.day, view.tz, view.pantry.map((x) => [x.id, name(x.by)])]);
    }, () => {
      const view = o.view()!, items = view.pantry;
      return [
        h("p", {}, `${items.length} of ${PANTRY_CAP}`),
        // While there is still a carrot of the basket's to take to Clover.
        ...(items.some((x) => x.gift && x.kind === "carrot") ? [h("p", {}, "A little basket to start you off. Cook something together, or take a carrot to Clover at the Farm.")] : []),
        items.length ? itemList(items, { view, name }) : h("p", {}, "Nothing yet. Harvest a ripe crop to fill it."),
      ];
    });
    draw();
    show((onclose) => o.popups.modal({ title: "Pantry", content: body, onclose }), () => draw());
  }

  function sign() {
    const body = h("div", { class: "popup-list pond-sign", tabindex: -1, role: "group", "aria-label": "Pond's sign" });
    const text = () => signText(o.view()!, name);
    const draw = live(body, text, () => [h("p", {}, text())]);
    draw();
    show((onclose) => o.popups.bubble({ target: o.target("sign"), label: "Pond's sign", content: body, onclose, focus: body }), () => draw());
  }

  /** The Merchant's shop, or, while it is away, when it comes back. */
  function merchant() {
    const view = o.view()!;
    if (view.merchant.here) {
      const shop = merchantShop({ roomId: o.roomId, view: o.view, name, decorate: o.decorate, turned: () => o.hear("pageTurn") });
      return show((onclose) => o.popups.modal({ title: "Merchant", content: shop.el, onclose: () => (shop.close(), onclose()) }), shop.draw);
    }
    const body = h("div", { class: "popup-list pond-sign", tabindex: -1, role: "group", "aria-label": "Snail's trail" });
    const text = () => (o.view()!.merchant.here ? "The Merchant has arrived." : `A snail's trail. The Merchant comes Wednesday and Thursday: next on ${visitDay(o.view()!.merchant.next, o.view()!.tz, client.now())}.`);
    const draw = live(body, text, () => [h("p", {}, text())]);
    draw();
    show((onclose) => o.popups.bubble({ target: o.target("merchant"), label: "The Merchant", content: body, onclose, focus: body }), () => draw());
  }

  function festival() {
    const panel = festivalPanel({ roomId: o.roomId, view: o.view, name, decorate: o.decorate });
    show((onclose) => o.popups.modal({ title: o.view()!.festival?.name ?? "Festival", content: panel.el, onclose }), panel.draw);
  }

  const cancel = () => (waiting?.(), (waiting = undefined));

  return {
    cancel,
    /** Whose wish the lantern at `target` carries. Read from wherever I am. */
    lantern(uid: string, target: HTMLElement) {
      cancel();
      const body = h("div", { class: "popup-list pond-sign", tabindex: -1, role: "group", "aria-label": "Lantern" });
      const text = () => {
        const f = o.view()!.festival, x = f?.entries.find((e) => e.uid === uid);
        return f && x ? `${name(uid) === "you" ? "You" : name(uid)} ${gave(f, x)}` : "That lantern has drifted off.";
      };
      const draw = live(body, text, () => [h("p", {}, text())]);
      draw();
      show((onclose) => o.popups.bubble({ target, label: "A lantern's wish", content: body, onclose, focus: body }), () => draw());
    },
    /** Walks me to the animal, the Plot, the Pantry, the Mailbox, the Merchant or the festival, then opens it. */
    use(thing: Thing) {
      cancel();
      // Read from wherever I am.
      if (thing.id === "sign") return sign();
      // Away, there is nothing to walk up to.
      if (thing.id === "merchant" && !o.view()!.merchant.here) return merchant();
      if (thing.id === "festival" && !o.view()!.festival) return;
      const me = () => o.view()?.members.find((m) => m.isMe);
      // The Garden's and the Farm's spots are fixed: they need no Desk or Football to work out.
      const spot = thing.spots(null!)[0];
      // An animal that has come over to me already needs no walk.
      const near = () => !!me() && (standsAt(me()!, spot, thing.scene) || o.view()!.animals.some((a) => a.id === thing.animal && a.with === me()!.uid));
      const arrive = () => (thing.animal ? animalBubble(thing.animal, kit) : thing.id === "mailbox" ? o.mailbox() : thing.id === "merchant" ? merchant() : thing.id === "festival" ? festival() : thing.plot === undefined ? pantry() : plotBubble(thing.plot));
      if (!me()) return;
      // Already there: no write. Appearing Away, I can't walk, so it opens where I am.
      const away = me()!.manualAway;
      if (!near() && !away) void client.walkTo(o.roomId, { scene: thing.scene, ...spot }).catch((e) => console.warn("Not there:", e));
      const since = Date.now();
      const check = () => {
        const m = me();
        if (!m || m.timer.phase === "focus" || Date.now() - since > 20_000) return cancel();
        if (!away && (!near() || o.walking(m.uid))) return;
        cancel();
        arrive();
      };
      waiting = untilThere(check);
      check();
    },
    /** Call with each new view. */
    update() {
      // No chores in a Focus, even one that Following started.
      if (open && o.view()?.members.find((m) => m.isMe)?.timer.phase === "focus") return open.popup.close();
      open?.draw();
    },
    dispose: cancel,
  };
}
