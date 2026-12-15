// The Send, Timer and Me panels. Each is built once and updated with the
// latest view, so inputs keep focus while the Room streams changes.
import { accessories, actionArt, baseNames, tints, type AccessoryPlace } from "./assets";
import { h } from "./dom";
import { client } from "./firebase";
import { notifier } from "./notifier";
import { drinkInfo, drinkKinds, drinkName, drinkOption } from "./drinks";
import { actionKinds, BOTTLE_FULL, physicalKinds, type Character, type Vessel } from "./room-client";
import { groups, soundIds, soundLabels, type SoundGroup } from "./sound-policy";
import { sounds } from "./sounds";
import type { BreakActivity } from "./timers";
import { actionIcon, characterSprite } from "./room-scene";
import type { RoomView } from "./view-model";

export interface Panel {
  el: HTMLElement;
  update(view: RoomView): void;
}

export interface RoomContext {
  roomId: string;
  /** Who my next Action goes to, if anyone. */
  target(): string | null;
  shareLink(joinKey: string): string;
  signOut(): void;
  /** Walking or in a Kiss or Hug right now. */
  busy(uid: string): boolean;
  /** Opens the Room in an always-on-top mini window; absent where unsupported. */
  popOut?: () => void;
  /** Makes my Character take a sip of `drink` next. */
  drink(vessel: Vessel): void;
  /** Refills from the Me tab's own buttons, which stay silent. */
  refill(vessel: Vessel): void;
}

/**
 * The window a click happened in. After Pop out the panels live in the mini window, and the opener's
 * confirm() and clipboard don't work from there: the opener isn't focused, so they fail or never show.
 */
const winOf = (e: Event) => (e.currentTarget as Element).ownerDocument.defaultView ?? window;

const section = (title: string, ...kids: (Node | string)[]) => h("section", { class: "panel-section" }, h("h2", {}, title), ...kids);

function characterEditor(): Panel {
  let current: Character | undefined;
  const preview = h("div", { class: "preview" });
  const choose = (patch: Partial<Character>) => current && client.setCharacter({ ...current, ...patch });
  const choice = (label: string, pressed: () => boolean, onclick: () => void, ...kids: (Node | string)[]) => {
    const b = h("button", { class: "btn small choice", "aria-label": label, title: label, onclick }, ...kids);
    return { b, sync: () => b.setAttribute("aria-pressed", String(pressed())) };
  };
  const places: [string, AccessoryPlace][] = [["Head", "head"], ["Face", "face"], ["Neck", "neck"]];
  const groups: [string, ReturnType<typeof choice>[]][] = [
    ["Base", baseNames.map((base) => choice(base, () => current?.base === base, () => choose({ base }), base))],
    ["Tint", tints.map((tint) => choice(`Tint ${tint}`, () => current?.tint === tint, () => choose({ tint }), h("span", { class: "swatch", style: { background: tint } })))],
    ...places.map(([label, place]): [string, ReturnType<typeof choice>[]] => [
      label,
      [
        choice(`No ${label} Accessory`, () => !current?.[place], () => choose({ [place]: "" }), "none"),
        ...Object.entries(accessories[place]).map(([id, a]) => choice(a.label, () => current?.[place] === id, () => choose({ [place]: id }), a.label)),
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
      const next = view.members.find((m) => m.isMe)?.character;
      if (JSON.stringify(next) !== JSON.stringify(current)) preview.replaceChildren(characterSprite(next));
      current = next;
      choices.forEach((c) => c.sync());
    },
  };
}

function roomSettings(ctx: RoomContext): Panel {
  let view: RoomView | undefined;
  const name = h("input", { class: "input", maxLength: 60, "aria-label": "Room name" });
  const link = h("input", { class: "input", readOnly: true, "aria-label": "Share link", onfocus: () => link.select() });
  const status = h("p", { class: "muted", role: "status" });
  const themes = ([["lofi", "Lofi night"], ["office", "Punder Meowfflin"], ["christmas", "Christmas"], ["beach", "Beach"]] as const).map(
    ([t, label]) => [t, h("button", { class: "btn small choice", onclick: () => client.setTheme(ctx.roomId, t).catch((e) => console.warn("Theme not set:", e)) }, label)] as const,
  );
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
    h("div", { class: "row", role: "group", "aria-label": "Room theme" }, h("span", { class: "label" }, "Theme"), ...themes.map(([, b]) => b)),
    h(
      "div",
      { class: "row" },
      h("button", { class: "btn small", onclick: async (e: Event) => (await winOf(e).navigator.clipboard?.writeText(link.value), say("Link copied.")) }, "Copy link"),
      h(
        "button",
        {
          class: "btn small",
          onclick: async (e: Event) => {
            if (!winOf(e).confirm("Reset the share link? The old link will stop working.")) return;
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
          onclick: async (e: Event) => {
            const last = view?.members.length === 1;
            if (!winOf(e).confirm(last ? "You're the last Member. Leaving deletes this Room. Leave?" : "Leave this Room? Your Desk will be freed.")) return;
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
      if (name.ownerDocument.activeElement !== name) name.value = v.name;
      for (const [t, b] of themes) b.setAttribute("aria-pressed", String(v.theme === t));
      link.value = ctx.shareLink(v.joinKey);
    },
  };
}

/** Master volume, group toggles, and a toggle plus play button per effect. Saved on this device. */
function soundsSection(): Panel {
  const volume = h("input", {
    type: "range",
    min: 0,
    max: 100,
    "aria-label": "Master volume",
    oninput: () => sounds.set({ ...sounds.settings(), volume: Number(volume.value) / 100 }),
  });
  const groupLabel: Record<SoundGroup, string> = { effects: "Effects", music: "Music", ambient: "Ambient" };
  const groupBtns = groups.map((g) =>
    h("button", { class: "btn small", "data-group": g, onclick: () => sounds.set({ ...sounds.settings(), groups: { ...sounds.settings().groups, [g]: !sounds.settings().groups[g] } }) }, groupLabel[g]),
  );
  const effects = soundIds.map((id) => ({
    id,
    toggle: h(
      "button",
      {
        class: "btn small",
        "data-sound": id,
        onclick: () => {
          const s = sounds.settings();
          sounds.set({ ...s, off: s.off.includes(id) ? s.off.filter((x) => x !== id) : [...s.off, id] });
        },
      },
      soundLabels[id],
    ),
    play: h("button", { class: "btn small", "aria-label": `Play ${soundLabels[id]}`, title: `Play ${soundLabels[id]}`, onclick: () => sounds.preview(id) }, "▶"),
  }));
  const sync = () => {
    const s = sounds.settings();
    volume.value = String(Math.round(s.volume * 100));
    for (const b of groupBtns) b.setAttribute("aria-pressed", String(s.groups[b.dataset.group as SoundGroup]));
    for (const e of effects) e.toggle.setAttribute("aria-pressed", String(!s.off.includes(e.id)));
  };
  sync();
  // The section lives as long as the Room; drop the listener once it is gone.
  const off = sounds.onChange(() => (el.isConnected ? sync() : off()));
  const el = section(
      "Sounds",
      h("div", { class: "row" }, h("span", { class: "label" }, "Volume"), volume),
      h("div", { class: "row", role: "group", "aria-label": "Sound groups" }, ...groupBtns),
      h("div", { class: "sound-list" }, ...effects.map((e) => h("div", { class: "sound-row" }, e.toggle, e.play))),
  );
  return {
    el,
    update: sync,
  };
}

function stack(...panels: Panel[]): Panel {
  return { el: h("div", { class: "panel-stack" }, ...panels.map((p) => p.el)), update: (v) => panels.forEach((p) => p.update(v)) };
}

function you(ctx: RoomContext): Panel {
  let away = false;
  const awayBtn = h("button", { class: "btn small", onclick: () => client.setManualAway(ctx.roomId, !away) }, "Appear Away");
  const notify = h("button", { class: "btn small", onclick: async () => (await notifier.request(), syncNotify()) }, "Turn on alerts");
  const syncNotify = () => {
    const p = notifier.permission();
    notify.hidden = !notifier.supported();
    notify.disabled = p !== "default";
    notify.textContent = p === "granted" ? "Alerts on" : p === "denied" ? "Alerts blocked" : "Turn on alerts";
  };
  return {
    el: section(
      "You",
      h("div", { class: "row" }, awayBtn, notify, ctx.popOut ? h("button", { class: "btn small", onclick: ctx.popOut }, "Pop out") : null),
    ),
    update(view) {
      away = !!view.members.find((m) => m.isMe)?.manualAway;
      awayBtn.setAttribute("aria-pressed", String(away));
      syncNotify();
    },
  };
}

export function sendPanel(ctx: RoomContext): Panel {
  let to: string | null = null;
  const heading = h("p", { class: "muted", "aria-live": "polite" });
  const buttons = actionKinds.map((kind) =>
    h(
      "button",
      { class: "btn action", "data-kind": kind, onclick: () => to && client.sendAction(ctx.roomId, to, kind) },
      actionIcon(kind),
      h("span", {}, actionArt[kind].label),
    ),
  );
  const physLabel = { kiss: "Kiss", hug: "Hug", "fill-mug": "Fill Mug", "fill-water": "Fill water" };
  const physButtons = physicalKinds.map((kind) =>
    h("button", { class: "btn small", "data-kind": kind, onclick: () => to && client.sendPhysical(ctx.roomId, to, kind).catch((e) => console.warn("Not sent:", e)) }, physLabel[kind]),
  );
  const physRow = h("div", { class: "row", role: "group", "aria-label": "Physical" }, h("span", { class: "label" }, "Physical"), ...physButtons);
  return {
    el: section("Send", heading, h("div", { class: "action-grid" }, ...buttons), physRow),
    update(view) {
      to = ctx.target();
      const name = view.members.find((m) => m.uid === to)?.name;
      heading.textContent = name ? `To ${name}` : view.members.length < 2 ? "Invite someone to send them Actions." : "Tap a Member to choose who to send to.";
      for (const b of buttons) {
        b.disabled = !name;
        b.setAttribute("aria-label", name ? `Send ${actionArt[b.dataset.kind!].label} to ${name}` : actionArt[b.dataset.kind!].label);
      }
      // Both seated at their Desks (Away is fine; Offline is refused by the rules for a Kiss or Hug) and neither walking nor mid Physical Action.
      const seated = (uid: string | undefined, offlineOk = false) => {
        const m = view.members.find((x) => x.uid === uid);
        return !!m && m.timer.phase !== "break" && (offlineOk || m.presence !== "offline") && !ctx.busy(m.uid);
      };
      const recv = view.members.find((m) => m.uid === to);
      const meFree = seated(view.members.find((m) => m.isMe)?.uid);
      for (const b of physButtons) {
        const kind = b.dataset.kind as keyof typeof physLabel;
        const label = physLabel[kind];
        // A fill works on an Offline receiver. Fill Mug works on a full Mug too (a new Drink); Fill water not on a full Bottle.
        const full = kind === "fill-water" && recv?.bottle.sips === BOTTLE_FULL;
        const can = !!name && meFree && seated(to!, kind.startsWith("fill-")) && !full;
        b.disabled = !can;
        b.setAttribute("aria-label", name ? `${label} ${name}: walk over${can ? "" : ", not now"}` : label);
      }
    },
  };
}

/** My own drinks: sip or refill the Mug and Water Bottle. */
function myDrinks(ctx: RoomContext): Panel {
  const coffee = h("button", { class: "btn small", onclick: () => ctx.drink("mug") }, "Drink coffee");
  const water = h("button", { class: "btn small", onclick: () => ctx.drink("bottle") }, "Drink water");
  const refill = h("button", { class: "btn small", onclick: () => (ctx.refill("mug"), client.refill(ctx.roomId)) }, "Refill Mug");
  const refillBottle = h("button", { class: "btn small", onclick: () => (ctx.refill("bottle"), client.refillBottle(ctx.roomId)) }, "Refill Water Bottle");
  const choose = h("button", { class: "btn small", "aria-expanded": "false", "aria-controls": "drink-picker", onclick: () => togglePicker() }, "Choose drink");
  // A picker of text buttons ("Cocoa, hot"): plain buttons, so Tab, Enter and screen readers work. Escape closes it.
  const options = drinkKinds.map((d) =>
    h("button", { class: "btn small", "data-drink": d, "aria-pressed": "false", onclick: () => (ctx.refill("mug"), client.refill(ctx.roomId, d).catch((e) => console.warn("Not refilled:", e)), togglePicker(false), choose.focus()) }, drinkOption(d)),
  );
  const picker = h("div", { class: "row", id: "drink-picker", role: "group", "aria-label": "Choose drink", hidden: true, onkeydown: (e: KeyboardEvent) => e.key === "Escape" && (togglePicker(false), choose.focus()) }, ...options);
  function togglePicker(open = picker.hidden) {
    picker.hidden = !open;
    choose.setAttribute("aria-expanded", String(open));
    if (open) (picker.querySelector("[aria-pressed=true]") as HTMLElement | null ?? options[0]).focus();
  }
  return {
    el: section("Me", h("div", { class: "row" }, coffee, water, refill, choose, refillBottle), picker),
    update(view) {
      const m = view.members.find((x) => x.isMe);
      const d = m?.mug.drink ?? "coffee";
      coffee.textContent = `Drink ${drinkInfo[d].label}`;
      refill.textContent = `Refill with ${drinkName(d)}`;
      for (const b of options) b.setAttribute("aria-pressed", String(b.dataset.drink === d));
      coffee.disabled = !m?.mug.sips;
      water.disabled = !m?.bottle.sips;
    },
  };
}

export function actionsPanel(ctx: RoomContext): Panel {
  return stack(sendPanel(ctx), myDrinks(ctx));
}

export function mePanel(ctx: RoomContext): Panel {
  return stack(you(ctx), soundsSection(), characterEditor(), roomSettings(ctx));
}


export const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
export const timerText = (t: { phase: string; leftMs: number }) =>
  t.phase === "focus" ? `Focus ${clock(t.leftMs)}` : t.phase === "break" ? `Break ${clock(t.leftMs)}` : "";

export function timerPanel(ctx: RoomContext): Panel {
  const status = h("p", { class: "timer-status", "aria-live": "off" });
  const startFocus = h("button", { class: "btn", onclick: () => client.startFocus(ctx.roomId) }, "Start Focus");
  const startBreak = h("button", { class: "btn", onclick: () => client.startBreak(ctx.roomId) }, "Start Break");
  const stop = h("button", { class: "btn quiet", onclick: () => client.stopTimer(ctx.roomId) }, "Stop");
  const activities: [BreakActivity, string][] = [["couch", "Couch"], ["football", "Football"], ["stand", "Stand"]];
  const activityBtns = activities.map(([a, label]) =>
    h("button", { class: "btn small", "data-activity": a, onclick: () => client.setBreakActivity(ctx.roomId, a).catch((e) => console.warn("Activity not set:", e)) }, label),
  );
  const activityRow = h("div", { class: "row", role: "group", "aria-label": "Break Activity" }, h("span", { class: "label" }, "On my Break"), ...activityBtns);
  const invites = h("div", { class: "row" });
  const focusLen = h("input", { class: "input num", type: "number", min: 1, max: 180, "aria-label": "Focus minutes" });
  const breakLen = h("input", { class: "input num", type: "number", min: 1, max: 60, "aria-label": "Break minutes" });
  let invitesKey = "";
  const el = h(
    "div",
    { class: "panel-stack" },
    section("Timer", status, h("div", { class: "row" }, startFocus, startBreak, stop), activityRow),
    section("Breaks together", invites),
    section(
      "Lengths",
      h(
        "form",
        {
          class: "row",
          onsubmit: (e: Event) => {
            e.preventDefault();
            const f = Math.min(180, Math.max(1, Math.round(Number(focusLen.value))));
            const b = Math.min(60, Math.max(1, Math.round(Number(breakLen.value))));
            client.setTimerLengths(ctx.roomId, f, b);
          },
        },
        h("label", {}, "Focus ", focusLen),
        h("label", {}, "Break ", breakLen),
        h("button", { class: "btn small", type: "submit" }, "Save"),
      ),
    ),
  );
  return {
    el,
    update(view) {
      const me = view.members.find((m) => m.isMe);
      if (!me) return;
      const t = me.timer;
      status.textContent = t.phase === "none" ? "No timer running." : `${timerText(t)} left${t.joinedBreakOf ? ` (with ${view.members.find((m) => m.uid === t.joinedBreakOf)?.name ?? "someone"})` : ""}`;
      startFocus.textContent = t.phase === "focus" ? "Restart Focus" : "Start Focus";
      startBreak.textContent = t.phase === "focus" ? "End Focus, take a Break" : t.phase === "break" ? "Restart Break" : "Start Break";
      stop.textContent = t.phase === "break" ? "End Break" : "Stop";
      stop.disabled = t.phase === "none";
      activityRow.hidden = t.phase !== "break";
      for (const b of activityBtns) b.setAttribute("aria-pressed", String(b.dataset.activity === me.activity));
      for (const [input, v] of [[focusLen, t.focusMin], [breakLen, t.breakMin]] as const) if (input.ownerDocument.activeElement !== input) input.value = String(v);
      const key = JSON.stringify(view.invitations.map((i) => i.host));
      if (key !== invitesKey) {
        invitesKey = key;
        invites.replaceChildren(
          ...(view.invitations.length
            ? view.invitations.map((i) => h("button", { class: "btn primary", onclick: () => client.joinBreak(ctx.roomId, i.host) }, `Join ${i.hostName}'s Break`))
            : [h("p", { class: "muted" }, "When someone starts a Break, you can join it here.")]),
        );
      }
    },
  };
}
