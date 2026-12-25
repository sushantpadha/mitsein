// The sign over the Room during my Focus, and the card at its end (#126). `focus-sign.ts` and `focus-end.ts` decide;
// this draws.
import { produce } from "./content/crop-art";
import type { CropKind } from "./content/crops";
import type { GoodKind } from "./content/goods";
import { goodsArt } from "./content/goods-art";
import { h, svg } from "./dom";
import type { EndCard } from "./focus-end";
import type { Sign } from "./focus-sign";
import { TAP_GUARD_MS } from "./seat-cards";

/** Where the sign hangs is set in one place: `.focus-sign` in style.css. */
export function focusSignView(o: { end(): void }) {
  const time = h("p", { class: "focus-sign-time" });
  const fill = h("i");
  const other = h("p", { class: "focus-sign-other" });
  // Shown by the stylesheet, on a phone with the panel folded.
  const end = h("button", { class: "btn small end-early", type: "button", "aria-label": "End Focus early", onclick: () => o.end() }, "End Focus");
  // A timer is not read out as it changes.
  const el = h("div", { class: "focus-sign", role: "timer", "aria-label": "Your Focus" }, time, h("div", { class: "focus-sign-bar", "aria-hidden": "true" }, fill), other, end);
  el.hidden = true;
  return {
    el,
    update(sign: Sign | null) {
      el.hidden = !sign;
      if (!sign) return;
      if (time.textContent !== sign.text) time.textContent = sign.text;
      el.classList.toggle("counting", sign.left === undefined);
      fill.style.width = `${((sign.left ?? 0) * 100).toFixed(1)}%`;
      if (other.textContent !== (sign.other ?? "")) other.textContent = sign.other ?? "";
      other.hidden = !sign.other;
    },
  };
}

const art = (kind: string) => produce[kind as CropKind] ?? goodsArt[kind as GoodKind];

export function endCardView(o: { close(): void; /** Adds 10 minutes to my Break. */ longer(): Promise<void> }) {
  const el = h("div", { class: "seat-cards end-cards", role: "group", "aria-label": "Your Focus is done" });
  el.hidden = true;
  let end: number | undefined;
  let drawnAt = 0;
  return {
    el,
    update(card: EndCard | undefined) {
      el.hidden = !card;
      if (card?.end === end) return;
      end = card?.end;
      drawnAt = performance.now();
      if (!card) return el.replaceChildren();
      const icons = card.items.filter(art);
      const guarded = (f: () => void) => () => void (performance.now() - drawnAt >= TAP_GUARD_MS && f());
      const add = h("button", { class: "btn", type: "button", onclick: guarded(() => {
        add.disabled = true;
        o.longer().then(() => (add.textContent = "10 minutes added"), (e) => (console.warn("Break not made longer:", e), (add.disabled = false)));
      }) }, "Add 10 minutes");
      el.replaceChildren(
        h(
          "div",
          { class: `seat-card end-card frame${card.longer ? " longer" : ""}` },
          h("p", {}, card.sentence),
          icons.length ? h("div", { class: "end-card-items", "aria-hidden": "true" }, ...icons.map((k) => svg(art(k)))) : null,
          card.grew ? h("p", {}, card.grew) : null,
          card.longer ? h("p", {}, card.longer) : null,
          // Buttons for what to do next go in this row.
          h("div", { class: "seat-card-row" }, card.longer ? add : null, h("button", { class: "btn", type: "button", onclick: guarded(() => o.close()) }, "Close")),
        ),
      );
    },
  };
}
