// The Reaction popover and the "while you were away" Inbox card.
import { actionArt } from "./assets";
import { actionIcon } from "./room-scene";
import { h } from "./dom";
import { reactionKinds, type ReactionKind } from "./room-client";
import type { Bundle } from "./view-model";

const art = (kind: string) => actionArt[kind] ?? { label: kind };

function reactionButtons(onReact: (kind: ReactionKind) => void, what: string) {
  return h(
    "div",
    { class: "row reactions", role: "group", "aria-label": `React to ${what}` },
    ...reactionKinds.map((k) =>
      h("button", { class: "btn small", "aria-label": `${art(k).label}: ${what}`, onclick: () => onReact(k) }, actionIcon(k), ` ${art(k).label}`),
    ),
  );
}

const describe = (kind: string, count: number) => `${art(kind).label}${count > 1 ? ` ×${count}` : ""}`;

export function reactionPopover(kind: string, count: number, onReact: (k: ReactionKind) => void, onClose: () => void) {
  const what = describe(kind, count);
  return h(
    "div",
    { class: "frame card", role: "dialog", "aria-label": `React to ${what}` },
    h("p", {}, actionIcon(kind), ` ${what} for you`),
    reactionButtons(onReact, what),
    h("button", { class: "btn small quiet", onclick: onClose }, "Close"),
  );
}

export function inboxCard(groups: Bundle[], onReact: (ids: string[], k: ReactionKind) => void, onDismiss: () => void) {
  return h(
    "div",
    { class: "frame card inbox", role: "dialog", "aria-label": "While you were away" },
    h("h2", {}, "While you were away"),
    h(
      "ul",
      { class: "inbox-list" },
      ...groups.map((g) => {
        const what = `${describe(g.kind, g.count)} from ${g.fromName}`;
        return h("li", {}, h("p", {}, actionIcon(g.kind), ` ${what}`), reactionButtons((k) => onReact(g.ids, k), what));
      }),
    ),
    groups.length > 1 ? h("div", {}, h("p", { class: "muted" }, "React to all:"), reactionButtons((k) => onReact(groups.flatMap((g) => g.ids), k), "everything")) : null,
    h("button", { class: "btn small", onclick: onDismiss }, "Dismiss"),
  );
}
