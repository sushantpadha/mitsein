// The Send, Timer and Me panels. Each is built once and updated with the
// latest view, so inputs keep focus while the Room streams changes.
import { accessories, baseNames, tints, type Slot } from "./assets";
import { h } from "./dom";
import { client } from "./firebase";
import type { Character } from "./room-client";
import { characterSprite } from "./room-scene";
import type { RoomView } from "./view-model";

export interface Panel {
  el: HTMLElement;
  update(view: RoomView): void;
}

export interface RoomContext {
  roomId: string;
  shareLink(joinKey: string): string;
  signOut(): void;
}

const section = (title: string, ...kids: (Node | string)[]) => h("section", { class: "panel-section" }, h("h2", {}, title), ...kids);

function characterEditor(): Panel {
  let current: Character | undefined;
  const preview = h("div", { class: "preview" });
  const choose = (patch: Partial<Character>) => current && client.setCharacter({ ...current, ...patch });
  const choice = (label: string, pressed: () => boolean, onclick: () => void, ...kids: (Node | string)[]) => {
    const b = h("button", { class: "btn small choice", "aria-label": label, title: label, onclick }, ...kids);
    return { b, sync: () => b.setAttribute("aria-pressed", String(pressed())) };
  };
  const slots: [string, Slot][] = [["Head", "head"], ["Face", "face"], ["Neck", "neck"]];
  const groups: [string, ReturnType<typeof choice>[]][] = [
    ["Base", baseNames.map((base) => choice(base, () => current?.base === base, () => choose({ base }), base))],
    ["Tint", tints.map((tint) => choice(`Tint ${tint}`, () => current?.tint === tint, () => choose({ tint }), h("span", { class: "swatch", style: { background: tint } })))],
    ...slots.map(([label, slot]): [string, ReturnType<typeof choice>[]] => [
      label,
      [
        choice(`No ${label} Accessory`, () => !current?.[slot], () => choose({ [slot]: "" }), "none"),
        ...Object.entries(accessories[slot]).map(([id, a]) => choice(a.label, () => current?.[slot] === id, () => choose({ [slot]: id }), a.label)),
      ],
    ]),
  ];
  const choices = groups.flatMap(([, cs]) => cs);
  const el = section(
    "Character",
    preview,
    ...groups.map(([label, cs]) => h("div", { class: "row", role: "group", "aria-label": label }, h("span", { class: "label" }, label), ...cs.map((c) => c.b))),
  );
  return {
    el,
    update(view) {
      current = view.members.find((m) => m.isMe)?.character;
      preview.replaceChildren(characterSprite(current));
      choices.forEach((c) => c.sync());
    },
  };
}

function roomSettings(ctx: RoomContext): Panel {
  let view: RoomView | undefined;
  const name = h("input", { class: "input", maxLength: 60, "aria-label": "Room name" });
  const link = h("input", { class: "input", readOnly: true, "aria-label": "Share link", onfocus: () => link.select() });
  const status = h("p", { class: "muted", role: "status" });
  const say = (msg: string) => {
    status.textContent = msg;
    setTimeout(() => status.textContent === msg && (status.textContent = ""), 2500);
  };
  const el = section(
    "Room",
    h(
      "form",
      {
        class: "row",
        onsubmit: async (e: Event) => {
          e.preventDefault();
          const v = name.value.trim();
          if (v) await client.renameRoom(ctx.roomId, v);
          say("Renamed.");
        },
      },
      name,
      h("button", { class: "btn small", type: "submit" }, "Rename"),
    ),
    h("div", { class: "row" }, link),
    h(
      "div",
      { class: "row" },
      h("button", { class: "btn small", onclick: async () => (await navigator.clipboard?.writeText(link.value), say("Link copied.")) }, "Copy link"),
      h(
        "button",
        {
          class: "btn small",
          onclick: async () => {
            if (!confirm("Reset the share link? The old link will stop working.")) return;
            await client.resetLink(ctx.roomId);
            say("New link made.");
          },
        },
        "Reset link",
      ),
      h(
        "button",
        {
          class: "btn small",
          onclick: async () => {
            const last = view?.members.length === 1;
            if (!confirm(last ? "You're the last Member. Leaving deletes this Room. Leave?" : "Leave this Room? Your Desk will be freed.")) return;
            await client.leaveRoom(ctx.roomId);
          },
        },
        "Leave Room",
      ),
      h("button", { class: "btn small quiet", onclick: () => ctx.signOut() }, "Sign out"),
    ),
    status,
  );
  return {
    el,
    update(v) {
      view = v;
      if (document.activeElement !== name) name.value = v.name;
      link.value = ctx.shareLink(v.joinKey);
    },
  };
}

function stack(...panels: Panel[]): Panel {
  return { el: h("div", { class: "panel-stack" }, ...panels.map((p) => p.el)), update: (v) => panels.forEach((p) => p.update(v)) };
}

export function mePanel(ctx: RoomContext): Panel {
  return stack(characterEditor(), roomSettings(ctx));
}

export function placeholderPanel(title: string, text: string): Panel {
  return { el: section(title, h("p", { class: "muted" }, text)), update() {} };
}
