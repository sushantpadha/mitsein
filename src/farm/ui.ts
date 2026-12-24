// An animal's bubble. It is in the Garden's popups' chunk (garden/ui.ts), which walks me there and opens it.
import { client } from "../client";
import { fullName, species, type AnimalId } from "../content/animals";
import { h, svg } from "../dom";
import type { BubbleKit } from "../garden/ui";
import type { AnimalView } from "../view-model";
import { animalArt } from "./animal-art";
import type { FarmPlay } from "./client";

export function animalBubble(id: AnimalId, o: BubbleKit) {
  const animal = (): AnimalView => o.view()!.animals.find((a) => a.id === id)!;
  const title = fullName(animal());
  const body = h("div", { class: "popup-list plot-bubble animal-bubble", tabindex: -1, role: "group", "aria-label": title });
  // Always one line there, so the buttons stay put under the thumb.
  let note = `${animal().name} is glad you came.`;
  const say = (text: string) => ((note = text), draw(true));
  /** Never used up, and the bubble stays: again is another press. */
  const together = (kind: FarmPlay["kind"], label: string) =>
    h("button", {
      type: "button", class: "btn small", "data-act": kind,
      onclick: () => {
        const a = animal();
        client.playWith(o.roomId, id, kind).catch((e) => console.warn("Farm:", e));
        say(`${a.name} ${species[a.species][kind === "pet" ? "petted" : "played"]}`);
      },
    }, label);
  const content = (a: AnimalView): Node[] => [
    h("div", { class: "plot-head" }, h("span", { class: "item-art", "aria-hidden": "true" }, svg(animalArt(id, a.species, "grown"))), h("span", {}, h("b", {}, a.name), ` · ${species[a.species].noun}`)),
    h("div", { class: "row" }, together("pet", "Pet"), together("play", "Play")),
    h("p", { role: "status" }, note),
  ];
  const draw = o.live(body, () => JSON.stringify([animal().species]), () => content(animal()));
  draw();
  o.show((onclose) => o.popups.bubble({ target: o.target(`animal-${id}`), label: title, content: body, onclose, focus: body.querySelector<HTMLElement>("button:not(:disabled)") }), () => draw());
}
