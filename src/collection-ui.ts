// The Collection's tome (walk to it, then the modal) and the little celebration of a first find. Its own chunk: import it
// with `import()`, as it draws every crop and fish.
import { dayOf, daysBetween } from "./calendar";
import { chapter, chapters, chunk, createBook, type Page } from "./book";
import { client } from "./client";
import { collectionGroups, findName, type Entry, type Group } from "./content/collection";
import { itemOf } from "./content/items";
import { BOOK_SPOT } from "./desk-layout";
import { h, svg } from "./dom";
import type { NewFind } from "./finds";
import { namer } from "./garden/names";
import type { Popups } from "./popup";
import { scrapbookLinks, scrapbookModel, scrapbookPages, type ScrapbookModel } from "./scrapbook-pages";
import type { SoundId } from "./sound-policy";
import type { RoomView } from "./view-model";
import { untilThere } from "./walk-end";

export interface CollectionUiOptions {
  roomId: string;
  popups: Popups;
  /** Where the celebration shows: over the scene, whichever one is on screen. */
  stage: HTMLElement;
  view(): RoomView | null;
  walking(uid: string): boolean;
  /** Plays a sound on this device. */
  hear?(sound: SoundId): void;
}
export type CollectionUi = ReturnType<typeof collectionUi>;

const art = (kind: string, group?: Group) => h("span", { class: "item-art", "aria-hidden": "true" }, svg(itemOf(kind, group?.sized ? 1 : undefined).art));

/** "today", "yesterday", "3 Mar". */
function when(at: number, view: RoomView) {
  const day = dayOf(at, view.tz), ago = daysBetween(day, view.day);
  return ago <= 0 ? "today" : ago === 1 ? "yesterday" : new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** Entries on one page. */
const PER_PAGE = 4;

/** The book's pages: the chapters with how much of each is found, then each table's entries, the Season goals and the scrapbook. */
function bookPages(view: RoomView, name: (uid: string) => string, open: (id: string) => void, scrap: ScrapbookModel): Page[] {
  const groups = collectionGroups();
  const has = (e: Entry) => Object.hasOwn(view.found, e.kind);
  const all = groups.flatMap((g) => g.entries);
  const unknown = Object.keys(view.found).filter((k) => !all.some((e) => e.kind === k)).length;
  const entry = (g: Group, e: Entry) => {
    // An unfound one is its shape and a hint: nothing that names it, to eyes or a screen reader.
    if (!has(e)) return h("li", { class: "entry unfound" }, art(e.kind, g), h("span", {}, h("b", {}, "Not found yet"), h("br", {}), e.hint));
    const f = view.found[e.kind];
    return h(
      "li",
      { class: "entry" },
      art(e.kind, g),
      h("span", {}, h("b", {}, e.name), h("br", {}), `First: ${name(f.by)}, ${when(f.at, view)}`, ...(g.sized && f.size ? [h("br", {}), `Biggest: ${f.size} cm, ${name(f.sizeBy ?? f.by)}`] : [])),
    );
  };
  const count = (es: Entry[]) => `${es.filter(has).length} of ${es.length}`;
  return [
    {
      id: "chapters",
      body: [
        h("p", { class: "count" }, `You've found ${count(all)} together.`),
        chapters(...groups.map((g) => chapter(g.title, () => open(`${g.title} 0`), h("span", {}, g.title), h("span", {}, count(g.entries))))),
        scrapbookLinks(scrap, open),
        unknown ? h("p", {}, `${unknown} more from a newer version. Reload to see ${unknown === 1 ? "it" : "them"}.`) : null,
        // A hint at the tome's secret (party-start.ts), with the number left out.
        h("p", { class: "smudged" }, "At the foot of the page, half rubbed out: \u201cThis tome is more than a book. Tap it \u2026 times, quickly, and the magic \u2026\u201d"),
      ],
    },
    ...groups.flatMap((g) => chunk(g.entries, PER_PAGE).map((es, i): Page => ({ id: `${g.title} ${i}`, title: g.title, body: [h("ul", { class: "entries" }, ...es.map((e) => entry(g, e)))] }))),
    ...scrapbookPages(scrap),
  ];
}

/** How long one celebration stays. */
const SHOWN_FOR = 4000;

export function collectionUi(o: CollectionUiOptions) {
  let waiting: (() => void) | undefined;
  let draw: (() => void) | undefined;
  const name = namer(o.view, () => draw?.());
  const cancel = () => (waiting?.(), (waiting = undefined));

  function book() {
    const pages = createBook("Collection entries", "collection", () => o.hear?.("pageTurn")), body = pages.el;
    let shown = "";
    const mine = () => {
      const view = o.view()!, scrap = scrapbookModel(view, name, client.now());
      const key = JSON.stringify([view.day, view.tz, view.found, Object.values(view.found).map((f) => [name(f.by), f.sizeBy && name(f.sizeBy)]), scrap]);
      if (key !== shown) ((shown = key), pages.set(bookPages(view, name, pages.open, scrap)));
    };
    mine();
    draw = mine;
    o.popups.modal({ title: "Collection", content: body, focus: body, onclose: () => (pages.close(), draw === mine && (draw = undefined)) });
  }

  // First finds, one at a time.
  const queue: NewFind[] = [];
  let toast: HTMLElement | undefined;
  let timer: number | undefined;
  function next() {
    toast?.remove();
    toast = undefined;
    const f = queue.shift(), view = o.view();
    if (!f || !view) return;
    const group = collectionGroups().find((g) => g.entries.some((e) => e.kind === f.kind));
    // In a Focus it only says so: nothing moves.
    const quiet = view.members.find((m) => m.isMe)?.timer.phase === "focus";
    toast = h(
      "div",
      { class: `find-toast frame${quiet ? " quiet" : ""}`, role: "status" },
      art(f.kind, group),
      h("span", {}, h("b", {}, `New in the Collection: ${findName(f.kind)}`), h("br", {}), `First found by ${name(f.by)}`),
    );
    o.stage.append(toast);
    timer = window.setTimeout(next, SHOWN_FOR);
  }

  return {
    cancel,
    /** Walks me to the tome, then opens it, but not before `wait` ms from `since`: another tap may be on its way. */
    use(since: number, wait: number) {
      cancel();
      const me = () => o.view()?.members.find((m) => m.isMe);
      if (!me()) return;
      const there = () => {
        const m = me()!;
        return m.where.scene === "room" && ((m.place?.scene === "room" && m.place.x === BOOK_SPOT.x && m.place.y === BOOK_SPOT.y) || Math.hypot(m.where.at.x - BOOK_SPOT.x, m.where.at.y - BOOK_SPOT.y) <= 2);
      };
      // Appearing Away, I can't walk, so it opens where I am.
      const away = me()!.manualAway;
      if (!away && !there()) void client.walkTo(o.roomId, { scene: "room", ...BOOK_SPOT }).catch((e) => console.warn("Not there:", e));
      const check = () => {
        const m = me();
        if (!m || m.timer.phase === "focus" || Date.now() - since > 20_000) return cancel();
        if (!away && (!there() || o.walking(m.uid))) return;
        if (Date.now() - since < wait) return;
        cancel();
        book();
      };
      waiting = untilThere(check);
      check();
    },
    celebrate(finds: NewFind[]) {
      queue.push(...finds);
      if (!toast) next();
    },
    /** Call with each new view. */
    update() {
      draw?.();
    },
    dispose: () => (cancel(), clearTimeout(timer), toast?.remove()),
  };
}
