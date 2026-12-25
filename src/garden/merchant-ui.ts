// The Merchant's offers, inside the Garden's popup. It follows the Room; what is picked, and a trade under way, live
// here, so a redraw (or a write Firebase takes back) doesn't lose them. Part of the Garden's popups chunk.
import { chapter, chapters, chunk, createBook, type Page } from "../book";
import { client } from "../client";
import { decorArt } from "../content/decor-art";
import { decorationOf, slotOf, type Slot } from "../content/decorations";
import { cropOf } from "../content/crops";
import { goodOf } from "../content/goods";
import { itemOf } from "../content/items";
import type { Want } from "../content/offers";
import { h, svg } from "../dom";
import { gives, onOffer, picks, visitDay, type Offer } from "../merchant";
import type { RoomView } from "../view-model";
import type { PantryItem } from "./growth";
import type { Trade } from "./merchant-client";
import { itemList } from "./ui";

const slotNames: Record<Slot, string> = { wall: "for a wall", rug: "a rug", lamp: "a lamp", garden: "for the Garden", desk: "for a Desk" };
const named = (w: Want) => cropOf(w)?.name ?? goodOf(w)?.name;
const noun = (w: Want) => named(w) ?? (w === "dish" ? "Dish" : w);
const wantName = (w: Want) => (named(w) ? noun(w) : `any ${noun(w)}`);
const and = (list: string[]) => new Intl.ListFormat("en-GB").format(list);
/** Each different want and how many of it. */
const counted = (wants: Want[]) => [...new Set(wants)].map((want) => ({ want, n: wants.filter((w) => w === want).length }));
const art = (markup: string | undefined) => h("span", { class: "item-art", "aria-hidden": "true" }, markup ? svg(markup) : null);

/** Pantry items to choose from on one page. */
const ITEMS_PER_PAGE = 5;

export function merchantShop(o: { roomId: string; view(): RoomView | null; name(uid: string): string; decorate(): void; turned?(): void }) {
  const book = createBook("The Merchant's offers", "merchant-shop", o.turned), el = book.el;
  /** Items the Member chose, by offer and want; unset, the default is taken. */
  const picked = new Map<string, Set<string>>();
  const choosing = new Set<string>();
  const notes = new Map<string, string>();
  /** The offer being traded for, drawn as it was until the write lands or is refused. */
  let pending = "";
  let shown = "";

  /** What fits `want`: oldest first, fish the smallest first. */
  const fitting = (pantry: PantryItem[], want: Want) => pantry.filter((x) => gives(want, x)).sort((a, b) => (a.size ?? 0) - (b.size ?? 0) || a.at - b.at || a.id.localeCompare(b.id));

  const button = (act: string, label: string, onclick: () => void, cls = "btn small", more: Record<string, string> = {}) =>
    h("button", { type: "button", class: cls, "data-act": act, onclick, ...more }, label);
  /** Turns to a button's page and puts the focus on it. */
  const focus = (act: string) => {
    const to = el.querySelector<HTMLElement>(`[data-act="${act}"]:not(:disabled)`);
    if (to) book.find(to);
    (to ?? el).focus({ preventScroll: true });
  };

  async function trade(kind: string, ids: string[]) {
    const view = o.view()!;
    pending = kind;
    notes.delete(kind);
    draw();
    let result: Trade | "failed";
    try {
      result = await client.trade(o.roomId, kind, ids, import.meta.env.DEV && view.merchant.held ? view.day : undefined);
    } catch (e) {
      console.warn("Not traded:", e);
      result = "failed";
    }
    pending = "";
    const name = decorationOf(kind)!.name;
    const why: Record<typeof result, string> = {
      traded: `The ${name} is the Room's now. Put it out from Decorate.`,
      sold: "Someone got there first. Your things are still in the Pantry.",
      gone: "One of those things was just used, so nothing was traded. Choose again.",
      unfit: "Those aren't what the Merchant asks. Choose again.",
      away: "The Merchant has gone.",
      failed: "That didn't save. Try again.",
    };
    notes.set(kind, why[result]);
    if (result === "gone" || result === "unfit") for (const key of picked.keys()) if (key.startsWith(`${kind} `)) picked.delete(key);
    const doc = el.ownerDocument, now = doc.activeElement;
    const lost = el.isConnected && (!now || now === doc.body || el.contains(now));
    draw();
    if (lost) focus(result === "traded" ? "decorate" : `trade-${kind}`);
  }

  const asks = (wants: Want[]) => and(counted(wants).map(({ want, n }) => `${wantName(want)} ×${n}`));

  /** One offer's page: the piece, what it asks, whether that can be had, and the Trade. Choosing what to give adds pages after it. */
  function offer(view: RoomView, { kind, wants, owner }: Offer): Page[] {
    const piece = decorationOf(kind)!;
    const busy = pending === kind;
    // While trading, what Firebase shows early (and may take back) isn't believed.
    const sold = !busy && owner;
    const note = notes.get(kind);
    const rows = counted(wants).map(({ want, n }) => {
      const cands = fitting(view.pantry, want);
      return { want, n, cands, ids: picks(cands, picked.get(`${kind} ${want}`), n) };
    });
    const ids = rows.flatMap((r) => [...r.ids]);
    const missing = rows.filter((r) => r.cands.length < r.n).map((r) => `${r.n - r.cands.length} more ${noun(r.want)}`);
    const short = rows.filter((r) => r.ids.size < r.n).map((r) => `${r.n - r.ids.size} more ${noun(r.want)}`);
    const ready = !missing.length && !short.length;
    const me = view.members.find((m) => m.isMe)?.uid;
    const given = ids.map((id) => view.pantry.find((x) => x.id === id)!).map((x) => `${itemOf(x.kind, x.size).name}${x.size === undefined ? "" : ` ${x.size} cm`} (${x.gift ? "from the welcome basket" : x.by === me ? "yours" : `${o.name(x.by)}'s`})`);
    const state = busy
      ? "Trading…"
      : sold
        ? `The Room has it now: ${me === sold ? "you" : o.name(sold)} traded for it.`
        : missing.length
          ? `Not yet: the Pantry needs ${and(missing)}.`
          : short.length
            ? `Choose ${and(short)}.`
            : `You would give ${and(given)}.`;
    const head = h(
      "div",
      { class: "plot-head" },
      art(decorArt[kind]),
      h("span", {}, slotNames[slotOf(kind)].replace(/^./, (c) => c.toUpperCase()), h("br", {}), `Asks ${asks(wants)}`),
    );
    const parts: HTMLElement[] = [head, h("p", {}, state)], choices: Page[] = [];
    if (note) parts.push(h("p", { role: "status" }, note));
    if (sold) parts.push(button("decorate", "Decorate", o.decorate, "btn small primary"));
    else {
      // Also while picks fall short, so there is always a way to make them up.
      const choice = rows.some((r) => r.cands.length > r.n || (r.ids.size < r.n && r.ids.size < r.cands.length));
      const open = choice && choosing.has(kind);
      const actions = h("div", { class: "offer-actions" });
      const go = button(`trade-${kind}`, "Trade", () => void trade(kind, ids), ready ? "btn small primary" : "btn small", { "aria-label": `Trade for the ${piece.name}` });
      go.disabled = busy || !ready || !!pending;
      actions.append(go);
      if (choice) {
        const choose = () => (notes.delete(kind), choosing.add(kind), draw(), book.open(`choose ${kind} 0 0`));
        const more = button(`choose-${kind}`, "Choose what to give", choose, "btn small quiet");
        more.disabled = busy;
        actions.append(more);
      }
      parts.push(actions);
      if (open)
        for (const [at, r] of rows.entries()) {
          const set = new Set(r.ids);
          const list = itemList(r.cands, { view, name: o.name, pick: { max: r.n, chosen: set, swap: true, onChange: () => (notes.delete(kind), picked.set(`${kind} ${r.want}`, set), draw()) } });
          for (const b of list.querySelectorAll<HTMLElement>("button.item")) b.dataset.act = `${kind}-${b.dataset.act}`;
          const done = () => (choosing.delete(kind), draw(), focus(`choose-${kind}`));
          for (const [i, items] of chunk([...list.querySelectorAll("li")], ITEMS_PER_PAGE).entries())
            choices.push({
              id: `choose ${kind} ${at} ${i}`,
              title: `Choose ${wantName(r.want)} for the ${piece.name}`,
              body: [h("p", {}, `${set.size} of ${r.n} chosen`), h("div", { class: "item-list" }, h("ul", {}, ...items)), h("div", { class: "offer-actions" }, button(`done-${kind}-${at}-${i}`, "Done choosing", done))],
            });
        }
    }
    return [{ id: kind, title: piece.name, body: parts }, ...choices];
  }

  function draw() {
    const view = o.view();
    if (!view) return;
    const { here, next } = view.merchant, offers = onOffer(view.merchant);
    // While trading, hold the offers as they are.
    const key = JSON.stringify([here, next, view.tz, pending || [offers, view.pantry.map((x) => [x.id, o.name(x.by)])], [...picked].map(([k, v]) => [k, ...v]), [...choosing], [...notes], offers.map((x) => x.owner && o.name(x.owner))]);
    if (key === shown) return;
    shown = key;
    const held = el.ownerDocument.activeElement as HTMLElement | null, inside = !!held?.closest(".book-page") && el.contains(held);
    const text = !here
      ? `The Merchant has moved on. It comes back ${visitDay(next, view.tz, client.now())}.`
      : offers.length
        ? `Here Wednesday and Thursday, then back ${visitDay(next, view.tz, client.now())}. Trades come from the Room's Pantry.`
        : "The Room already has everything I carry. See you next week.";
    book.set([
      {
        id: "offers",
        body: [
          h("p", {}, text),
          here && offers.length
            ? chapters(...offers.map((x) => chapter(`open-${x.kind}`, () => book.open(x.kind), art(decorArt[x.kind]), h("span", {}, h("b", {}, decorationOf(x.kind)!.name), h("br", {}), x.owner && pending !== x.kind ? "The Room has this one" : `Asks ${asks(x.wants)}`))))
            : null,
        ],
      },
      ...(here ? offers.flatMap((x) => offer(view, x)) : []),
    ]);
    if (inside) focus(held!.dataset.act ?? "");
  }

  draw();
  return { el, draw };
}
