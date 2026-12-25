// An animal's bubble. It is in the Garden's popups' chunk (garden/ui.ts), which walks me there and opens it.
import { client } from "../client";
import { foodOf, fullName, species, type AnimalId } from "../content/animals";
import { goods } from "../content/goods";
import { itemOf } from "../content/items";
import { h } from "../dom";
import { PANTRY_CAP } from "../garden/growth";
import type { Popup } from "../popup";
import { pic, type BubbleKit } from "../garden/ui";
import "../close.css";
import type { AnimalView, RoomView } from "../view-model";
import { animalArt, lookOf } from "./animal-art";
import { BOND_DAYS, NAME_MAX, pettingWith } from "./bond";
import type { FarmPlay } from "./client";
import { hearable, mineSound, playSound, type Doing } from "./calls";
import { mealFor } from "./growth";

/** A throw of mine that no fetch has shown yet makes Pet and Play wait this long at most, as offline it never will. */
const PENDING_MS = 5000;
/** "carrots, pumpkin or corn". */
const or = new Intl.ListFormat("en-GB", { type: "disjunction" });

export function animalBubble(id: AnimalId, o: BubbleKit) {
  const animal = (): AnimalView => o.view()!.animals.find((a) => a.id === id)!;
  // The bubble stays by the animal's place in the herd, not where a fetch has it.
  const el = o.target(`animal-${id}`);
  const anchor = new Proxy(el, {
    get(t, k) {
      if (k === "getBoundingClientRect")
        return () => {
          const r = t.getBoundingClientRect(), a = animal();
          if (!a.fetch) return r;
          const k = r.width / (t.offsetWidth || 1), at = getComputedStyle(t);
          return new DOMRect(r.x + (a.at.x - t.offsetWidth / 2 - parseFloat(at.left)) * k, r.y + (a.at.y - t.offsetHeight - parseFloat(at.top)) * k, r.width, r.height);
        };
      const v = Reflect.get(t, k, t);
      return typeof v === "function" ? v.bind(t) : v;
    },
  });
  const kind = species[animal().species], title = fullName(animal());
  let popup: Popup | undefined;
  const body = h("div", { class: "popup-list plot-bubble animal-bubble", tabindex: -1, role: "group", "aria-label": title });
  // Always there, under Pet and Play, so they stay put under the thumb.
  let note = `${animal().name} is glad you came.`;
  /** The field of a new name, while it is being typed. */
  let field: HTMLInputElement | undefined;
  /** A feeding or collecting is on its way. */
  let busy = false;
  const heard: Record<string, number> = {};
  /** When each fetch seen will be over, by the clock here; and when my own throw was pressed, until a fetch shows. */
  const ends: Record<string, number> = {};
  let pending = 0, back: ReturnType<typeof setTimeout> | undefined;
  /** Pet and Play wait while it fetches, and are on again the moment it is back: no waiting for the next view. */
  const waiting = () => {
    const { fetch: f, name } = animal(), now = Date.now();
    if (f) pending = 0;
    const until = f ? (ends[`${f.uid} ${f.at}`] ??= now + f.at + f.trip - client.now()) : pending + PENDING_MS;
    if (now >= until) return false;
    clearTimeout(back);
    back = setTimeout(() => body.isConnected && ((note = f ? `${name} is back.` : note), draw(true)), until - now + 20);
    return true;
  };
  const button = (act: string, label: (string | Node)[], onclick: () => void, cls = "btn small") => {
    const b = h("button", { type: "button", class: cls, "data-act": act, onclick }, ...label);
    return (b.disabled = busy), b;
  };
  /** Petting and playing are never used up, and the bubble stays: again is another press. While it fetches they wait, dimmed but still there for the keyboard. */
  const together = (play: FarmPlay["kind"], label: string) => {
    const wait = waiting();
    const b = button(play, [wait && play === "play" ? "Fetching…" : label], () => {
      if (waiting()) return;
      // A throw is heard as the ball flies, which is when it is drawn.
      if (play === "pet") {
        const [sound, pitch] = playSound(play, animal());
        if (hearable(heard, "", sound, Date.now())) o.hear(sound, pitch);
      } else pending = Date.now();
      client.playWith(o.roomId, id, play).catch((e) => ((pending = 0), console.warn("Farm:", e), draw(true)));
      note = `${animal().name} ${kind[play === "pet" ? "petted" : "played"]}`;
      draw(true);
    });
    b.disabled = false;
    if (wait) b.setAttribute("aria-disabled", "true");
    return b;
  };
  /** Feeds or collects, says how it went, and shows what is there now. */
  const act = (did: Doing, run: () => Promise<string>, said: Record<string, string>) => () => {
    const pressed = (body.ownerDocument.activeElement as HTMLElement | null)?.dataset?.act;
    busy = true;
    draw(true);
    const end = (text: string) => {
      busy = false;
      note = text;
      draw(true);
      // The buttons going grey dropped the keyboard; what was pressed may be gone.
      const now = body.ownerDocument.activeElement;
      if (body.isConnected && (!now || now === body.ownerDocument.body || body.contains(now))) o.refocus(body, pressed);
    };
    run().then((result) => {
      const sound = mineSound(did, result, animal().species);
      if (sound) o.hear(sound);
      end(said[result] ?? "Someone got there first.");
    }, (e) => (console.warn("Farm:", e), end("That didn't save. Try again.")));
  };
  /** Who has just petted it along with me, named. */
  const shared = (view: RoomView) => {
    const me = view.members.find((m) => m.isMe)?.uid;
    return me ? pettingWith(view.farmPlay, me, id).map(o.name) : [];
  };
  const rename = (on: boolean) => {
    field = on ? h("input", { type: "text", "data-act": "name-field", "aria-label": `New name for the ${kind.noun}`, maxlength: NAME_MAX, value: animal().name }) : undefined;
    draw(true);
    (field ?? body.querySelector<HTMLElement>('[data-act="rename"]'))?.focus();
  };
  const naming = () => {
    const form = h(
      "form",
      { class: "animal-name-row" },
      field!,
      h("button", { type: "submit", class: "btn small", "data-act": "name-save" }, "Save"),
    );
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      note = "New name saved.";
      client.nameAnimal(o.roomId, id, field!.value).catch((err) => ((note = "That didn't save. Try again."), console.warn("Farm:", err), draw(true)));
      rename(false);
    });
    return form;
  };
  const bondLine = (a: AnimalView) =>
    a.bond >= BOND_DAYS ? `${a.name} trusts you and follows you around the Farm.` : `Pet or play on ${BOND_DAYS} different days and ${a.name} will follow you (${a.bond} so far).`;
  const full = `The Pantry is full (${PANTRY_CAP}). This will wait.`;

  function food(a: AnimalView, view: RoomView): Node[] {
    const { name } = a;
    if (a.fed) return [h("p", {}, `Fed today by ${o.name(a.fedBy!)}.`)];
    if (a.ready) return [];
    const eats = foodOf(a);
    // The oldest of each kind goes first.
    const have = eats.flatMap((k) => ((all) => (all.length ? [{ k, item: all[all.length - 1], n: all.length }] : []))(view.pantry.filter((x) => x.kind === k && x.size === undefined)));
    if (!have.length) return [h("p", {}, `${name} likes ${or.format(eats.map((k) => (k === "carrot" ? "carrots" : k === "sunflower" ? "sunflowers" : k)))}. None in the Pantry.`)];
    return [
      h("p", {}, "A snack, once a day:"),
      ...have.map(({ k, item, n }) => {
        const minutes = mealFor(a, k), label = itemOf(k).name;
        const feed = act("feed", () => client.feed(o.roomId, id, item.id), { fed: `${name} munches it. ${minutes} min closer.`, done: `${name} has had a snack today.`, ready: `${name} is ready already.` });
        const b = button(`feed-${k}`, [pic(itemOf(k).art), h("span", {}, h("b", {}, `${label}${n > 1 ? ` ×${n}` : ""}`), ` −${minutes} min${k === a.favourite ? " ♥" : ""}`)], feed, "btn small seed");
        b.setAttribute("aria-label", `Feed ${name} ${label.toLowerCase()}${k === a.favourite ? ", the favourite" : ""}: ${minutes} min less`);
        return b;
      }),
    ];
  }
  function content(a: AnimalView, view: RoomView): Node[] {
    const { name } = a, friends = shared(view);
    popup?.rename(fullName(a));
    body.setAttribute("aria-label", fullName(a));
    const good = goods[kind.gives], isFull = view.pantry.length >= PANTRY_CAP;
    const state = a.ready ? `${name} has ${good.some} for you.` : a.young ? `Still a ${kind.young}. About ${a.left} min of Focus to grow up.` : `About ${a.left} min of Focus to ${good.next}.`;
    const collect = button("collect", [kind.collect], act("collect", () => client.collect(o.roomId, id, a.n), { collected: `${good.name}, into the Pantry. Thank you, ${name}!`, unready: "Not just yet.", full }), "btn primary");
    if (isFull) collect.disabled = true;
    return [
      h(
        "div",
        { class: "plot-head" },
        pic(animalArt(id, a.species, lookOf(a))),
        h("span", {}, h("b", {}, name), ` · ${a.young ? kind.young : kind.noun}`),
        field ? null : button("rename", ["Rename"], () => rename(true), "btn small animal-rename"),
      ),
      ...(field ? [naming()] : []),
      h("p", {}, state),
      ...(a.ready ? [collect] : []),
      h("div", { class: "row" }, together("pet", "Pet"), together("play", "Play")),
      h("p", { role: "status" }, a.ready && isFull ? full : waiting() ? `${name} is off after the ball. Pet and Play are back in a moment.` : friends.length ? `You and ${friends.join(" and ")} petted ${name} together.` : note),
      h("p", { class: "animal-bond" }, bondLine(a)),
      ...food(a, view),
    ];
  }
  const draw = o.live(body, () => {
    // Held still while a name is typed, so nothing moves under the fingers.
    if (field) return "naming";
    const a = animal(), view = o.view()!, { pantry } = view;
    return JSON.stringify([a.name, a.bond, shared(view), waiting(), a.n, a.left, a.fed, a.fedBy && o.name(a.fedBy), pantry.length >= PANTRY_CAP, pantry.filter((x) => mealFor(a, x.kind)).map((x) => x.id)]);
  }, () => content(animal(), o.view()!));
  draw();
  o.show((onclose) => (popup = o.popups.bubble({ target: anchor, label: title, content: body, onclose, focus: body.querySelector<HTMLElement>("button:not(:disabled, .animal-rename)") })), () => draw());
}
