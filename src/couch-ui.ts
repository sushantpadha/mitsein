// The Couch's bubble: what to do together, for those sitting on it. The pick shows on the Couch, so the bubble closes.
import { client } from "./client";
import { cuddles, type CuddleKind } from "./couch";
import { h } from "./dom";

export function cuddleMenu(roomId: string, now: CuddleKind | null, close: () => void): HTMLElement {
  const pick = (kind: CuddleKind | null) => () => {
    close();
    client.setCuddle(roomId, kind).catch((e) => console.warn("Couch:", e));
  };
  return h(
    "div",
    { class: "popup-list" },
    ...Object.entries(cuddles).map(([k, label]) => h("button", { type: "button", class: "btn small", "data-act": `cuddle-${k}`, "aria-pressed": String(k === now), onclick: pick(k as CuddleKind) }, label)),
    now ? h("button", { type: "button", class: "btn small", "data-act": "cuddle-off", onclick: pick(null) }, "Just sit") : null,
  );
}
