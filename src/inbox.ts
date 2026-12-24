// What goes in the Reaction popover and the "while you were away" Inbox card (popup.ts frames both).
import { actionArt } from "./assets";
import { actionIcon, ago } from "./room-scene";
import { h } from "./dom";
import { drinkInfo, drinkOf, type DrinkKind } from "./drinks";
import { reactionKinds, type PhysicalKind, type ReactionKind } from "./room-client";
import { memberStyle } from "./theme";
import type { Bundle, MemberView, PhysicalLine } from "./view-model";
import type { LetterView } from "./letters";
import { findName } from "./content/collection";
import { dishName } from "./dish-view";
import type { NewFind } from "./finds";
import type { SentItem } from "./sent-log";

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

export function reactionPopover(kind: string, count: number, onReact: (k: ReactionKind) => void) {
  const what = describe(kind, count);
  const content = h("div", { class: "card" }, h("p", {}, h("span", { class: "sticker" }, actionIcon(kind)), ` ${what} for you`), reactionButtons(onReact, what));
  return { label: `React to ${what}`, content };
}

/** "Alice got up to give you a hug", "Alice filled your Mug with cocoa" */
export const physicalSentence = (from: string, kind: PhysicalKind, drink?: DrinkKind, dish?: string) =>
  kind === "serve" ? `${from} served you ${dishName(dish)}` : kind === "fill-mug" ? `${from} filled your Mug with ${drinkInfo[drinkOf(drink)].label}` : kind === "fill-water" ? `${from} refilled your Water Bottle` : `${from} got up to give you a ${kind}`;

/** "Alice got up to give you a hug (x3) · 2m" */
export const physicalText = (l: PhysicalLine, now: number) =>
  `${physicalSentence(l.fromName, l.kind, l.drink, l.dish)}${l.count > 1 ? ` (x${l.count})` : ""} · ${ago(now - l.latestAt).replace(" ago", "")}`;

/** "New in the Collection: Carrot, first found by Alice · 2h" */
export const findText = (f: NewFind, name: (uid: string) => string, now: number) =>
  `New in the Collection: ${findName(f.kind)}, first found by ${name(f.by)} · ${ago(now - f.at).replace(" ago", "")}`;

/** `members` gives each sender's Member colour. */
export function inboxCard(groups: Bundle[], physical: PhysicalLine[], members: readonly MemberView[], now: number, onReact: (ids: string[], k: ReactionKind) => void, onDismiss: () => void, letters: LetterView[] = [], onRead: (id: string) => void = () => {}, finds: NewFind[] = [], name: (uid: string) => string = () => "someone") {
  return h(
    "div",
    { class: "card inbox" },
    h(
      "ul",
      { class: "inbox-list" },
      ...groups.map((g) => {
        const what = `${describe(g.kind, g.count)} from ${g.fromName}`;
        return h("li", { style: memberStyle(members, g.from) }, h("p", {}, h("span", { class: "sticker" }, actionIcon(g.kind)), ` ${what}`), reactionButtons((k) => onReact(g.ids, k), what));
      }),
      ...physical.map((l) => h("li", {}, h("p", {}, physicalText(l, now)))),
      ...letters.map((l) =>
        h("li", { style: memberStyle(members, l.from) }, h("p", {}, `A Letter from ${l.fromName}`), h("button", { class: "btn small", "data-letter": l.id, "aria-label": `Read the Letter from ${l.fromName}`, onclick: () => onRead(l.id) }, "Read")),
      ),
      ...finds.map((f) => h("li", {}, h("p", {}, findText(f, name, now)))),
    ),
    groups.length > 1 ? h("div", {}, h("p", { class: "muted" }, "React to all:"), reactionButtons((k) => onReact(groups.flatMap((g) => g.ids), k), "everything")) : null,
    h("button", { class: "btn small", onclick: onDismiss }, "Dismiss"),
  );
}

const sentSentence = (i: SentItem) =>
  i.type === "physical" ? physicalSentence(i.fromName, i.kind as PhysicalKind, i.drink as DrinkKind | undefined, i.dish) : i.type === "reaction" ? `${i.fromName} reacted: ${art(i.kind).label}` : `${i.fromName} sent you ${art(i.kind).label}`;

/** The sentence a screen reader hears when `i` arrives. */
export const sentAnnounce = sentSentence;

/**
 * The bell's panel: Actions still waiting for my Reaction (the way into the Reaction popover that the bubble over my head
 * used to be), then what was sent to me this session, newest first.
 */
export function sentCard(items: readonly SentItem[], waiting: Bundle[], members: readonly MemberView[], now: number, onReact: (g: Bundle) => void) {
  const time = (at: number) => ago(Math.max(0, now - at)).replace(" ago", "");
  // A waiting Action shows once, in its row with the button; once I react it moves to the list.
  const held = new Set(waiting.flatMap((g) => g.ids));
  const rest = items.filter((i) => !held.has(i.id));
  return h(
    "div",
    { class: "card sent" },
    waiting.length
      ? h(
          "div",
          { class: "sent-waiting", role: "group", "aria-label": "Waiting for your Reaction" },
          ...waiting.map((g) => {
            const what = `${describe(g.kind, g.count)} from ${g.fromName}`;
            return h(
              "div",
              { class: "sent-row", style: memberStyle(members, g.from) },
              h("span", { class: "sticker" }, actionIcon(g.kind)),
              h("span", { class: "sent-what" }, `${what} · ${time(g.latestAt)}`),
              h("button", { class: "btn small", "data-bundle": g.ids[0], "aria-label": `React to ${what}`, onclick: () => onReact(g) }, "React"),
            );
          }),
        )
      : null,
    rest.length
      ? h(
          "ul",
          { class: "inbox-list sent-list", "aria-label": "Sent to you this session" },
          ...rest.map((i) => h("li", { style: memberStyle(members, i.from) }, h("p", {}, actionArt[i.kind]?.icon ? h("span", { class: "sticker" }, actionIcon(i.kind)) : null, ` ${sentSentence(i)} · ${time(i.at)}`))),
        )
      : waiting.length
        ? null
        : h("p", { class: "muted" }, "Nothing here yet. Whatever your friends send you will show up here."),
  );
}
