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

/** `menu` opens the list of things to do (the room screen closes the guide first). */
export const guide = (show?: Show, menu?: () => void) =>
  h(
    "div",
    { class: "guide", role: "group", tabindex: -1, "aria-label": "Guide" },
    h("p", {}, intro),
    ...(show || menu
      ? [
          h(
            "p",
            { class: "row" },
            menu ? h("button", { class: "btn small", type: "button", "data-things": "", onclick: menu }, "Things to do") : null,
            show ? h("button", { class: "btn small", type: "button", onclick: () => show(null) }, "Take the tour again") : null,
          ),
        ]
      : []),
    h("h3", {}, basics.title),
    ...points(basics, show),
    h("h3", {}, "Side quests"),
    h("p", {}, "There's plenty more to do here. Try whatever sounds fun, in any order you like."),
    ...quests.map((t) => h("details", {}, h("summary", {}, t.title), ...points(t, show))),
  );
