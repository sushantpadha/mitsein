// The "?" guide: the basics open, each side quest folded. Its own chunk.
import { basics, intro, quests, type Topic } from "./content/guide";
import { h } from "./dom";

const points = (t: Topic) => [h("p", {}, t.about), h("ul", {}, ...t.points.map((p) => h("li", {}, p)))];

export const guide = () =>
  h(
    "div",
    { class: "guide", role: "group", tabindex: -1, "aria-label": "Guide" },
    h("p", {}, intro),
    h("h3", {}, basics.title),
    ...points(basics),
    h("h3", {}, "Side quests"),
    h("p", {}, "All optional, in any order. Open what sounds fun."),
    ...quests.map((t) => h("details", {}, h("summary", {}, t.title), ...points(t))),
  );
