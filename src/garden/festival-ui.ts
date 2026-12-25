// The festival's popup: who has taken part, what they gave, and my own go. What is typed or picked, and a gift on its
// way, live here, so a redraw (or a write Firebase takes back) doesn't lose them. Part of the Garden's popups chunk.
import { client } from "../client";
import { decorationOf } from "../content/decorations";
import { itemOf } from "../content/items";
import { snowParts, WISH_MAX, type SnowPart } from "../content/festivals";
import { h } from "../dom";
import { cleanWish, partsOn, type Contribution, type FestivalView } from "../festivals";
import type { RoomView } from "../view-model";
import type { Gave, GiftOf } from "./festival-client";
import { itemPicker } from "./ui";

/** What `x` is, after "brought", "added" or a name. */
export function gave(f: FestivalView, x: Contribution) {
  if (f.gift === "wish") return `wished: “${x.wish}”`;
  if (f.gift === "part") return `added ${snowParts[x.part as SnowPart]}`;
  return `${f.season === "spring" ? "brought" : "served"}: ${itemOf(x.kind!, x.size).name}${x.size === undefined ? "" : `, ${x.size} cm`}`;
}

export function festivalPanel(o: { roomId: string; view(): RoomView | null; name(uid: string): string; decorate(): void }) {
  const el = h("div", { class: "festival", tabindex: -1, role: "group", "aria-label": "The festival" });
  const wish = h("input", { class: "input", type: "text", maxlength: WISH_MAX, "aria-label": "Your wish", "data-act": "wish", autocomplete: "off" });
  const picked = new Set<string>();
  let note = "";
  /** A gift on its way, and whether the Room had the keepsake when it left: what Firebase shows early isn't believed. */
  let pending: { owned: boolean } | undefined;
  /** The Room got its keepsake with my gift. */
  let won = false;
  let shown = "";

  const button = (act: string, label: string, onclick: () => void, cls = "btn small") => h("button", { type: "button", class: cls, "data-act": act, onclick }, label);
  const focus = (act: string | undefined) => ((act && el.querySelector<HTMLElement>(`[data-act="${act}"]:not(:disabled)`)) || el).focus({ preventScroll: true });

  async function give(gift: GiftOf, act: string) {
    const view = o.view()!, f = view.festival;
    if (!f || pending) return;
    pending = { owned: !!view.decorations[f.keepsake] };
    note = "";
    draw();
    let result: Gave | "failed";
    try {
      result = await client.takePart(o.roomId, gift, import.meta.env.DEV && f.held ? f.week : undefined);
    } catch (e) {
      console.warn("Not taken part:", e);
      result = "failed";
    }
    pending = undefined;
    won = result === "keepsake";
    const why: Record<typeof result, string> = {
      given: "",
      keepsake: "",
      already: "You have already taken part this weekend.",
      gone: "That was just used. Choose something else.",
      taken: "The snowman just got that one. Pick another.",
      closed: "The festival is over.",
      failed: "That didn't save. Try again.",
    };
    note = why[result];
    if (result === "gone") picked.clear();
    if (result === "given" || won) wish.value = "";
    const doc = el.ownerDocument, now = doc.activeElement;
    const lost = el.isConnected && (!now || now === doc.body || el.contains(now));
    draw();
    if (lost) focus(won ? "decorate" : act);
  }

  /** My go, for whichever thing this festival takes. */
  function form(view: RoomView, f: FestivalView): HTMLElement[] {
    const busy = !!pending;
    if (f.gift === "item") {
      if (!view.pantry.length) return [h("p", {}, "The Pantry is empty. Harvest, fish or cook something first.")];
      // Not while mine is on its way: it is out of the Pantry early, and back if refused.
      if (!busy) for (const id of picked) if (!view.pantry.some((x) => x.id === id)) picked.delete(id);
      const go = button("give", f.season === "spring" ? "Put it on the blanket" : "Put it on the table", () => void give({ item: [...picked][0] }, "give"), "btn primary cook-go");
      go.disabled = busy || !picked.size;
      const list = itemPicker(view.pantry, { max: 1, chosen: picked, swap: true, biggest: true, onChange: () => ((note = ""), draw()) });
      return [h("div", { class: "cook-pick" }, list), go];
    }
    if (f.gift === "wish") {
      const go = h("button", { type: "submit", class: "btn small primary", "data-act": "give" }, "Release lantern");
      go.disabled = busy;
      return [
        h(
          "form",
          {
            class: "row",
            onsubmit: (e: Event) => {
              e.preventDefault();
              if (cleanWish(wish.value)) void give({ wish: wish.value }, "wish");
              else ((note = "Write your wish first."), draw(), wish.focus());
            },
          },
          wish,
          go,
        ),
        h("p", { class: "muted" }, `Up to ${WISH_MAX} characters. Everyone in the Room can read it.`),
      ];
    }
    const on = new Set(partsOn(f));
    const all = Object.keys(snowParts) as SnowPart[];
    const free = all.filter((p) => !on.has(p));
    return [
      h(
        "div",
        { class: "row festival-parts", role: "group", "aria-label": "Pieces for the snowman" },
        ...(free.length ? free : all).map((p) => {
          const b = button(`part-${p}`, `Add ${snowParts[p]}`, () => void give({ part: p }, `part-${p}`));
          b.disabled = busy;
          return b;
        }),
      ),
    ];
  }

  function draw() {
    const view = o.view();
    if (!view) return;
    const f = view.festival;
    const me = view.members.find((m) => m.isMe)?.uid;
    // While mine is on its way it isn't counted yet.
    const entries = (f?.entries ?? []).filter((x) => !pending || x.uid !== me);
    const mine = entries.find((x) => x.uid === me);
    const owned = !!f && (pending ? pending.owned : !!view.decorations[f.keepsake]);
    const waiting = view.members.filter((m) => !entries.some((x) => x.uid === m.uid)).map((m) => (m.isMe ? "you" : m.name));
    const key = JSON.stringify([f?.week, f?.lastDay, entries.map((x) => [x.uid, x.kind, x.size, x.wish, x.part, o.name(x.uid)]), waiting, owned, !!pending, note, won, [...picked], !mine && f?.gift === "item" && view.pantry.map((x) => [x.id, o.name(x.by)])]);
    if (key === shown) return;
    shown = key;
    const held = el.ownerDocument.activeElement as HTMLElement | null, inside = el.contains(held);
    const scrolled = el.querySelector(".cook-pick")?.scrollTop ?? 0;
    if (!f) el.replaceChildren(h("p", {}, "The festival is over. It comes round again in four weeks."));
    else {
      const keepsake = decorationOf(f.keepsake)!.name;
      const Name = (uid: string) => (uid === me ? "You" : o.name(uid));
      el.replaceChildren(
        h("p", {}, `${f.ask} ${f.lastDay ? "It ends tonight." : "On until Sunday night."} Everyone gets one go.`),
        entries.length ? h("ul", { "aria-label": "Taken part" }, ...entries.map((x) => h("li", {}, h("b", {}, Name(x.uid)), ` ${gave(f, x)}`))) : h("p", {}, "Nobody has taken part yet."),
        ...(entries.length && waiting.length ? [h("p", { class: "muted" }, `Still to come: ${new Intl.ListFormat("en-GB").format(waiting)}.`)] : []),
        ...(mine ? [h("p", {}, "You've had your go this weekend.")] : form(view, f)),
        ...(pending ? [h("p", { role: "status" }, "Sending…")] : note ? [h("p", { role: "status" }, note)] : []),
        ...(won
          ? [h("p", { role: "status" }, `The Room has a new Decoration: ${keepsake}.`), button("decorate", "Decorate", o.decorate, "btn small primary")]
          : [h("p", { class: "muted" }, owned ? `The Room has this festival's keepsake: ${keepsake}.` : `The first to take part wins the Room its keepsake: ${keepsake}.`)]),
      );
    }
    const list = el.querySelector(".cook-pick");
    if (list) list.scrollTop = scrolled;
    if (inside) focus(held!.dataset.act);
  }

  draw();
  return { el, draw };
}
