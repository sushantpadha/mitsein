// The "?" guide: the basics open, each side quest folded. Its own chunk.
import { basics, intro, quests, type Topic } from "./content/guide";
import { h } from "./dom";

/** `show` starts a walkthrough (the room screen closes the guide first); null is the whole tour. */
export type Show = (title: string | null) => void;
const points = (t: Topic, show?: Show) => [
  h("p", {}, t.about),
  h("ul", {}, ...t.points.map((p) => h("li", {}, p))),
  ...(show ? [h("p", {}, h("button", { class: "btn small", type: "button", "data-tour": t.title, onclick: () => show(t.title) }, "Show me"))] : []),
];

export const guide = (show?: Show) =>
  h(
    "div",
    { class: "guide", role: "group", tabindex: -1, "aria-label": "Guide" },
    h("p", {}, intro),
    ...(show ? [h("p", {}, h("button", { class: "btn small", type: "button", onclick: () => show(null) }, "Take the tour again"))] : []),
    h("h3", {}, basics.title),
    ...points(basics, show),
    h("h3", {}, "Side quests"),
    h("p", {}, "There's plenty more to do here. Try whatever sounds fun, in any order you like."),
    ...quests.map((t) => h("details", {}, h("summary", {}, t.title), ...points(t, show))),
  );
