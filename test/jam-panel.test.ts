import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { RoomView } from "../src/view-model";
import { Doc, Node } from "./mini-dom";

class JamDoc extends Doc {
  override createElement(tag: string): any {
    if (tag === "template") return { content: { firstElementChild: new Node("svg", this) } };
    return super.createElement(tag);
  }
}

let createJamsPanel: typeof import("../src/radio-ui").createJamsPanel;

beforeAll(async () => {
  Object.assign(globalThis, { addEventListener: () => {} });
  ({ createJamsPanel } = await import("../src/radio-ui"));
});

beforeEach(() => {
  vi.stubGlobal("document", new JamDoc());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const viewWith = (jams: RoomView["jams"]) => ({ jams }) as RoomView;

describe("Jam list panel", () => {
  it("updates when another Member adds or removes a Jam while open, without losing form input", () => {
    const panel = createJamsPanel("r1", true);
    panel.update(viewWith([{ slot: 0, label: "Morning", url: "https://open.spotify.com/jam/1" }]));

    const toggle = panel.el.querySelector(".jam-toggle") as HTMLElement;
    const names = () => Array.from(panel.el.querySelectorAll(".jam-row")).map((r) => r.querySelector(".jam-name")!.textContent);
    expect(toggle.textContent).toBe("Spotify Jams (1/4) ▾");
    expect(names()).toEqual(["Morning"]);

    // User starts typing in the add form.
    const nameIn = panel.el.querySelector('[aria-label="Jam name"]') as any;
    const urlIn = panel.el.querySelector('[aria-label="Spotify Jam link"]') as any;
    nameIn.value = "Afternoon";
    urlIn.value = "https://open.spotify.com/jam/draft";

    // Another Member adds a Jam.
    panel.update(
      viewWith([
        { slot: 0, label: "Morning", url: "https://open.spotify.com/jam/1" },
        { slot: 1, label: "Bob's mix", url: "https://open.spotify.com/jam/2" },
      ]),
    );
    expect(toggle.textContent).toBe("Spotify Jams (2/4) ▾");
    expect(names()).toEqual(["Morning", "Bob's mix"]);
    expect(nameIn.value).toBe("Afternoon");
    expect(urlIn.value).toBe("https://open.spotify.com/jam/draft");

    // Another update with unchanged jams keeps the same row nodes.
    const firstRow = panel.el.querySelector(".jam-row");
    panel.update(
      viewWith([
        { slot: 0, label: "Morning", url: "https://open.spotify.com/jam/1" },
        { slot: 1, label: "Bob's mix", url: "https://open.spotify.com/jam/2" },
      ]),
    );
    expect(panel.el.querySelector(".jam-row")).toBe(firstRow);

    // Another Member removes a Jam; collapsing and reopening keeps the live count.
    panel.update(viewWith([{ slot: 1, label: "Bob's mix", url: "https://open.spotify.com/jam/2" }]));
    expect(names()).toEqual(["Bob's mix"]);
    expect(nameIn.value).toBe("Afternoon");
    expect(urlIn.value).toBe("https://open.spotify.com/jam/draft");
    toggle.click();
    expect(toggle.textContent).toBe("Spotify Jams (1/4) ▸");
    toggle.click();
    expect(toggle.textContent).toBe("Spotify Jams (1/4) ▾");
  });
});
