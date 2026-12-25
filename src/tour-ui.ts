// The welcome (a modal) and the walkthroughs (attached bubbles), drawn with the popups every other card uses. Its own chunk.
// It only points and explains: nothing here moves a Character, starts a timer, or sends or spends anything.
import { activities, menu as menuWords, type Activity } from "./content/activities";
import { baseNames, furniture, tints } from "./assets";
import { basics } from "./content/guide";
import { basicsSteps, look as lookWords, walkthroughs, welcome as words, type Step } from "./content/tour";
import { h, svg } from "./dom";
import { demo, demos } from "./tour-demos";
import type { Look } from "./look";
import type { Popup, Popups } from "./popup";
import type { Character } from "./room-client";
import { characterSprite } from "./room-scene";
import type { TourTarget } from "./content/tour";

interface Ctl {
  popups: Popups;
  target(id: TourTarget): HTMLElement | null;
  alone(): boolean;
  /** They chose "Show me around". */
  guided(): void;
  /** A walkthrough ran to its end or was left: it won't start by itself again. */
  done(title: string): void;
  /** The popup now up, so that a Focus can close it. */
  opened(p: Popup): void;
  /** Who I am and who the others are, if I should pick a look first; `wear` saves one. */
  look?: Look & { wear(c: Character): void };
  /** They asked what else there is: the menu comes when nothing else is up. */
  later(): void;
  /** "Try it out": starts the activity, or the game (by its own `id`) in the Arcade. */
  tryIt(id: string): void;
}

/** The animals and the colours. Each press is saved at once, so closing the popup keeps what is chosen. */
function picker({ character, others, wear }: NonNullable<Ctl["look"]>, done: () => void) {
  let mine = character;
  const animals = baseNames.map((base) => {
    const names = others.filter((x) => x.base === base).map((x) => x.name).join(", ");
    const art = h("span", { class: "look-art" });
    const el = h("button", { class: "btn look-animal", type: "button", onclick: () => choose({ base }) }, art, h("span", {}, base[0].toUpperCase() + base.slice(1)), names ? h("small", {}, names) : null);
    return { base, art, el };
  });
  const colours = tints.map((tint, i) => ({ tint, el: h("button", { class: "btn look-colour", type: "button", "aria-label": `Colour ${i + 1}`, onclick: () => choose({ tint }) }, h("span", { class: "swatch", style: { background: tint } })) }));
  function draw() {
    for (const { base, art, el } of animals) (el.setAttribute("aria-pressed", String(base === mine.base)), art.replaceChildren(characterSprite({ ...mine, base })));
    for (const { tint, el } of colours) el.setAttribute("aria-pressed", String(tint === mine.tint));
  }
  function choose(patch: Partial<Character>) {
    wear((mine = { ...mine, ...patch }));
    draw();
  }
  draw();
  wear(mine);
  const go = h("button", { class: "btn primary", type: "button", onclick: done }, lookWords.done);
  const el = h(
    "div",
    { class: "tour-look" },
    h("p", {}, lookWords.text),
    h("div", { class: "look-animals", role: "group", "aria-label": "Animal" }, ...animals.map((a) => a.el)),
    h("div", { class: "look-colours", role: "group", "aria-label": "Colour" }, ...colours.map((c) => c.el)),
    h("div", { class: "row" }, go),
    h("p", { class: "muted" }, lookWords.later),
  );
  return { el, go };
}

/** The welcome, once, after picking a look where one is due. "Show me around" goes on to the basics. */
export function welcome(c: Ctl) {
  const pick = (go: boolean) => () => {
    popup.close();
    if (!go) return;
    c.guided();
    walk(c, basics.title);
  };
  const first = h("button", { class: "btn primary", type: "button", onclick: pick(true) }, words.show);
  const text = h(
    "div",
    { class: "tour-welcome" },
    ...words.lines.map((l) => h("p", {}, l)),
    h("div", { class: "row" }, first, h("button", { class: "btn", type: "button", onclick: pick(false) }, words.alone)),
  );
  const look = c.look && picker(c.look, () => {
    content.replaceChildren(text);
    popup.rename(words.title);
    first.focus({ preventScroll: true });
  });
  const content = h("div", {}, look ? look.el : text);
  const popup: Popup = c.popups.modal({ title: look ? lookWords.title : words.title, content, focus: look ? look.go : first });
  c.opened(popup);
}

/** What else there is to do: the optional activities, each opening a short animation with a way back to the list (at `back`). */
export function menu(c: Ctl, back?: string) {
  const tiles = activities.map((a) =>
    h("button", { class: "btn tour-tile", type: "button", "data-activity": a.id, onclick: () => (popup.close(), show(c, a)) }, h("span", { class: "tour-icon" }, svg(a.id === "arcade" ? furniture.arcade : demos[a.id].icon)), a.name),
  );
  const later = h("button", { class: "btn", type: "button", onclick: () => popup.close() }, menuWords.later);
  const content = h(
    "div",
    { class: "tour-menu" },
    h("p", {}, menuWords.text),
    h("div", { class: "tour-tiles", role: "group", "aria-label": "Activities" }, ...tiles),
    h("p", { class: "tour-again" }, menuWords.again),
    h("div", { class: "row" }, later),
  );
  const popup: Popup = c.popups.modal({ title: menuWords.title, content, focus: tiles[activities.findIndex((a) => a.id === back)] ?? later });
  c.opened(popup);
}
function show(c: Ctl, a: Activity) {
  const back = h("button", { class: "btn", type: "button", onclick: () => (popup.close(), menu(c, a.id)) }, menuWords.back);
  let current = a.games?.[0] ?? a;
  const tryIt = h("button", { class: "btn primary", type: "button", onclick: () => (popup.close(), c.tryIt(current.id)) }, menuWords.tryIt);
  // Somewhere with several games has a button for each over the animation.
  const stage = h("div", { class: "tour-show" });
  const tabs = (a.games ?? []).map((g) => h("button", { class: "btn small", type: "button", "data-game": g.id, onclick: () => pick(g) }, g.name));
  const pick = (g: Activity) => {
    current = g;
    tabs.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.game === g.id)));
    stage.replaceChildren(demo(g.id), h("p", {}, g.text));
  };
  pick(a.games?.[0] ?? a);
  const content = h("div", { class: "tour-show" }, tabs.length ? h("div", { class: "tour-games", role: "group", "aria-label": "Games" }, ...tabs) : null, stage, h("div", { class: "row" }, tryIt, back));
  const popup: Popup = c.popups.modal({ title: a.name, content, focus: tryIt });
  c.opened(popup);
}

/** The steps of one guide section, one bubble at a time. The last of the basics offers the menu. */
export function walk(c: Ctl, title: string) {
  const steps = title === basics.title ? basicsSteps : walkthroughs[title];
  if (!steps?.length) return;
  const name = title === basics.title ? "The basics" : title;
  let at = 0;
  let moving = false;
  /** "What else is there?" was pressed. */
  let more = false;
  let current: Popup | undefined;
  const show = (): void => {
    const step = steps[at];
    const where = c.alone() && step.alone ? step.alone : step;
    const el = c.target(where.target);
    // Nothing to point at: skip it rather than point at nothing.
    if (!el) {
      if (at < steps.length - 1) return at++, show();
      moving = false;
      return current ? current.close() : finish();
    }
    const last = at === steps.length - 1;
    const go = (to: number) => () => ((at = to), (moving = true), show());
    const text = h("p", { id: `tour-text-${at}`, class: "tour-text" }, where.text);
    const next = h("button", { class: "btn primary", type: "button", "aria-describedby": text.id, onclick: last ? () => ((more = true), popup.close()) : go(at + 1) }, last ? (title === basics.title ? "What else is there?" : "Done") : "Next");
    const content = h(
      "div",
      { class: "tour" },
      text,
      h(
        "div",
        { class: "row" },
        h("button", { class: "btn", type: "button", hidden: at === 0, onclick: go(at - 1) }, "Back"),
        next,
        h("button", { class: "btn", type: "button", hidden: last, onclick: () => popup.close() }, "Skip"),
      ),
    );
    const popup: Popup = (current = c.popups.bubble({
      target: el,
      label: steps.length > 1 ? `${name}, ${at + 1} of ${steps.length}` : name,
      content,
      focus: next,
      loose: true,
      side: (step as Step).side,
      // Replaced by the next step, it isn't closed; closed any other way, the walkthrough is over.
      onclose: () => (moving ? (moving = false) : finish()),
    }));
    c.opened(popup);
  };
  const finish = () => {
    c.done(title);
    if (more && title === basics.title) c.later();
  };
  show();
}
