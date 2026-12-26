// The Merchant's offers, inside the Garden's popup. It follows the Room; what is picked, and a trade under way, live
// here, so a redraw (or a write Firebase takes back) doesn't lose them. Part of the Garden's popups chunk.
import { chunk, createBook, type Page } from "../book";
import { client } from "../client";
import { decorArt } from "../content/decor-art";
import { decorationOf, slotOf, type Slot } from "../content/decorations";
import { cropOf } from "../content/crops";
import { goodOf } from "../content/goods";
import type { Want } from "../content/offers";
import { h, svg } from "../dom";
import { gives, onOffer, picks, visitDay, type Offer } from "../merchant";
import type { RoomView } from "../view-model";
import type { PantryItem } from "./growth";
import type { Trade } from "./merchant-client";
import { byKind, itemPicker } from "./ui";

const slotNames: Record<Slot, string> = { wall: "for a wall", rug: "a rug", lamp: "a lamp", garden: "for the Garden", desk: "for a Desk" };
const named = (w: Want) => cropOf(w)?.name ?? goodOf(w)?.name;
const noun = (w: Want) => named(w) ?? (w === "dish" ? "Dish" : w);
/** "2 more crops". A name from the tables stays as it is there. */
const more = (n: number, w: Want) => `${n} more ${noun(w)}${n === 1 || named(w) || w === "fish" ? "" : w === "dish" ? "es" : "s"}`;
const wantName = (w: Want) => (named(w) ? noun(w) : `any ${noun(w)}`);
const and = (list: string[]) => new Intl.ListFormat("en-GB").format(list);
/** Each different want and how many of it. */
const counted = (wants: Want[]) => [...new Set(wants)].map((want) => ({ want, n: wants.filter((w) => w === want).length }));
const art = (markup: string | undefined) => h("span", { class: "item-art", "aria-hidden": "true" }, markup ? svg(markup) : null);

/** Pantry items to choose from on one page. */
const ITEMS_PER_PAGE = 5;
/** Offers on one page: open flat, the book shows a whole visit at once. */
const OFFERS_PER_PAGE = 2;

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
    if (lost) focus(result === "traded" ? `decorate-${kind}` : `trade-${kind}`);
  }

  const asks = (wants: Want[]) => and(counted(wants).map(({ want, n }) => `${wantName(want)} ×${n}`));

  /** One offer's card: the piece, what it asks, whether that can be had, and the Trade. */
  function offer(view: RoomView, { kind, wants, owner }: Offer): { card: HTMLElement; choices: Page[] } {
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
    const missing = rows.filter((r) => r.cands.length < r.n).map((r) => more(r.n - r.cands.length, r.want));
    const short = rows.filter((r) => r.ids.size < r.n).map((r) => more(r.n - r.ids.size, r.want));
    const ready = !missing.length && !short.length;
    const me = view.members.find((m) => m.isMe)?.uid;
    const given = and(byKind(ids.map((id) => view.pantry.find((x) => x.id === id)!)).map(({ name, same }) => `${name}${same[0].size === undefined ? (same.length > 1 ? ` ×${same.length}` : "") : ` ${same.map((x) => x.size).join(" and ")} cm`}`));
    // What it asks for by name needs no saying again.
    const open = rows.some((r) => !named(r.want));
    const state = busy
      ? "Trading…"
      : sold
        ? `${me === sold ? "You" : o.name(sold)} traded for it.`
        : missing.length
          ? `The Pantry needs ${and(missing)}.`
          : short.length
            ? `Choose ${and(short)}.`
            : open
              ? `You'd give ${given}.`
              : "";
    const actions = h("div", { class: "offer-actions" }), choices: Page[] = [];
    if (sold) actions.append(button(`decorate-${kind}`, "Decorate", o.decorate, "btn small primary"));
    else {
      const go = button(`trade-${kind}`, "Trade", () => void trade(kind, ids), ready ? "btn small primary" : "btn small", { "aria-label": `Trade for the ${piece.name}` });
      go.disabled = busy || !ready || !!pending;
      actions.append(go);
      // Only where there are different things to give. Also while picks fall short, so there is always a way to make them up.
      const free = rows.filter((r) => r.cands.length > r.n && (byKind(r.cands).length > 1 || r.ids.size < r.n || r.want === "fish"));
      if (free.length) {
        const choose = () => (notes.delete(kind), choosing.add(kind), draw(), book.open(`choose ${kind} 0 0`));
        const more = button(`choose-${kind}`, "Change", choose, "btn small quiet", { "aria-label": `Change what you give for the ${piece.name}` });
        more.disabled = busy;
        actions.append(more);
      }
      if (choosing.has(kind))
        for (const [at, r] of free.entries()) {
          const set = new Set(r.ids);
          const list = itemPicker(r.cands, { max: r.n, chosen: set, swap: true, onChange: () => (notes.delete(kind), picked.set(`${kind} ${r.want}`, set), draw()) });
          for (const b of list.querySelectorAll<HTMLElement>("button")) b.dataset.act = `${kind}-${at}-${b.dataset.act}`;
          const done = () => (choosing.delete(kind), draw(), focus(`choose-${kind}`));
          for (const [i, items] of chunk([...list.querySelectorAll("li")], ITEMS_PER_PAGE).entries())
            choices.push({
              id: `choose ${kind} ${at} ${i}`,
              title: `Choose ${wantName(r.want)} for the ${piece.name}`,
              body: [h("p", {}, `${set.size} of ${r.n} chosen`), h("div", { class: "item-list" }, h("ul", {}, ...items)), h("div", { class: "offer-actions" }, button(`done-${kind}-${at}-${i}`, "Done choosing", done))],
            });
        }
    }
    const card = h(
      "li",
      { class: "offer" },
      art(decorArt[kind]),
      h("div", {}, h("b", {}, piece.name), `, ${slotNames[slotOf(kind)]}`, h("br", {}), sold ? "" : `Asks ${asks(wants)}. `, state, note ? h("p", { role: "status" }, note) : null, actions),
    );
    return { card, choices };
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
    const drawn = here ? offers.map((x) => offer(view, x)) : [];
    const cards = chunk(drawn.map((x) => x.card), OFFERS_PER_PAGE).map((some) => h("ul", { class: "offers" }, ...some));
    book.set([
      { id: "offers 0", body: [h("p", {}, text), cards[0] ?? null] },
      ...cards.slice(1).map((c, i) => ({ id: `offers ${i + 1}`, body: [c] })),
      ...drawn.flatMap((x) => x.choices),
    ]);
    if (inside) focus(held!.dataset.act ?? "");
  }

  draw();
  return { el, draw, close: book.close };
}
