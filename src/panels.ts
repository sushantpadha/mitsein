// The Send, Timer and Me panels. Each is built once and updated with the
// latest view, so inputs keep focus while the Room streams changes.
import { jamUrl } from "./jam";
import { plotName } from "./garden/growth";
import { namer } from "./garden/names";
import { currentLook, DEFAULT_LOOK, fontSizes, fonts, panelThemes, setLook, type FontId, type PanelTheme } from "./theme";
import { WORKING_ON_MAX } from "./working-on";
import { hoursText, inAllLines, inAllWith, togetherTime, weekStart } from "./together";
import { birthdayPanel } from "./birthday-view";
import { accessories, actionArt, baseNames, tints, type AccessoryPlace } from "./assets";
import { h } from "./dom";
import { inviteCard, roomLink, tellCard } from "./invite";
import { deviceZone } from "./calendar";
import { client } from "./client";
import { notifier } from "./notifier";
import { draftKey } from "./letters";
import { alertLabels, loadAlertPrefs, saveAlertPrefs, type AlertKind } from "./room-alerts";
import type { DrinkKind } from "./drinks";
import { actionKinds, BOTTLE_FULL, physicalKinds, type Character, type Vessel } from "./room-client";
import { serveControls } from "./serve-ui";
import { groups, soundIds, soundLabels, type SoundGroup } from "./sound-policy";
import { easyCatch, setEasyCatch } from "./garden/easy";
import { glowOn, setGlow } from "./things-look";
import { sounds } from "./sounds";
import { TAP_GUARD_MS } from "./seat-cards";
import { askWords, focusToJoin, timerText } from "./focus-sign";
import { awakeOn, canWake, setAwake } from "./wake-lock";
import { noEndOn, setNoEnd } from "./round-cards";
import { presets } from "./rounds";
import { atArcade } from "./timers";
import type { SceneId } from "./layout-registry";
import { canUse, goTo, leadsTo, type GoId } from "./things";
import { sceneNames } from "./ways";
import { actionIcon, characterSprite, themePicture } from "./room-scene";
import type { RoomView } from "./view-model";
import "./settings.css";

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
  /** Refills from tapping my own Bottle, which stays silent. */
  refill(vessel: Vessel): void;
  /** Fill Mug for `to`: my Character walks to the machine and asks which Drink there, then sends it. */
  fillMug(to: string, same: DrinkKind): void;
  /** Refills my Mug: walk to the machine, ask which Drink there. */
  refillMug(): void;
  /** Walks my Character to a thing and uses it (see use-things.ts). */
  use?(id: GoId): void;
  /** The scene on screen. */
  scene?(): SceneId;
  /** Starts my Focus, or shares one that just began. */
  startFocus?(): void;
  /** Who I follow, if anyone: I copy their Break and Break Activity. */
  following?(): string | null;
  follow?(uid: string | null): void;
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
  // The Wardrobe: a full screen over the sheet, one group at a time.
  const wardPreview = h("div", { class: "preview" });
  const rows = groups.map(([label, cs]) => h("div", { class: "row", role: "group", "aria-label": label }, ...cs.map((c) => c.b)));
  const groupTabs = groups.map(([label], i) => h("button", { class: "btn small choice", role: "tab", onclick: () => showGroup(i) }, label));
  const showGroup = (i: number) => {
    rows.forEach((r, j) => (r.hidden = j !== i));
    groupTabs.forEach((t, j) => t.setAttribute("aria-pressed", String(j === i)));
  };
  showGroup(0);
  const wardrobe = h(
    "div",
    { class: "wardrobe frame", role: "dialog", "aria-label": "Wardrobe", hidden: true, onkeydown: (e: KeyboardEvent) => e.key === "Escape" && (e.stopPropagation(), closeWardrobe()) },
    h("div", { class: "sheet-head" }, h("h2", {}, "Wardrobe"), h("button", { class: "btn small", onclick: () => closeWardrobe() }, "Done")),
    wardPreview,
    h("div", { class: "row", role: "tablist", "aria-label": "Wardrobe groups" }, ...groupTabs),
    ...rows,
  );
  const open = h("button", { class: "btn small", onclick: () => ((wardrobe.hidden = false), (wardrobe.querySelector(".sheet-head button") as HTMLElement).focus()) }, "Change look");
  function closeWardrobe() {
    wardrobe.hidden = true;
    open.focus();
  }
  const el = section("Character", preview, open, wardrobe);
  return {
    el,
    update(view) {
      const next = view.members.find((m) => m.isMe)?.character;
      if (JSON.stringify(next) !== JSON.stringify(current)) (preview.replaceChildren(characterSprite(next)), wardPreview.replaceChildren(characterSprite(next)));
      current = next;
      choices.forEach((c) => c.sync());
    },
  };
}

function roomSettings(ctx: RoomContext): Panel {
  const name = h("input", { class: "input", maxLength: 60, "aria-label": "Room name" });
  const status = h("p", { class: "muted", role: "status" });
  const jam = h("input", { class: "input", type: "url", placeholder: "Spotify, YouTube or other music link", maxLength: 500, "aria-label": "Jam link" });
  const jamHost = h("span", { class: "muted" });
  const joinJam = h("a", { class: "btn small", target: "_blank", rel: "noopener noreferrer", hidden: true }, "Join jam");
  const themes = ([["lofi", "Lofi night"], ["office", "Punder Meowfflin"], ["christmas", "Christmas"], ["beach", "Beach"], ["court", "Doom Castle"], ["rooftop", "Rooftop"], ["eclipse", "Eclipse Observatory"]] as const).map(
    ([t, label]) => [t, h("button", { class: "btn small choice", onclick: () => client.setTheme(ctx.roomId, t).catch((e) => console.warn("Theme not set:", e)) }, themePicture(t), h("span", {}, label))] as const,
  );
  const zone = h("select", { class: "input", "aria-label": "Time zone" });
  let seenZone = "";
  /** The zones this device knows, plus UTC, its own and the Room's. */
  const zones = (now: string) => {
    const known: string[] = (Intl as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
    return [...new Set(["UTC", ...known, ...[deviceZone(), now].filter((z): z is string => !!z)])].sort();
  };
  const say = (msg: string) => {
    status.textContent = msg;
    setTimeout(() => status.textContent === msg && (status.textContent = ""), 2500);
  };
  const newLink = h(
    "button",
    {
      class: "btn small",
      onclick: async (e: Event) => {
        if (!winOf(e).confirm("Make a new invite link? The old link will stop working.")) return;
        await client.resetLink(ctx.roomId).then(() => say("New invite link made."), () => say("Invite link not changed."));
      },
    },
    "Make a new invite link",
  );
  const el = h(
    "div",
    { class: "panel-stack" },
    section("Theme", h("div", { class: "theme-grid", role: "group", "aria-label": "Room theme" }, ...themes.map(([, b]) => b))),
    section(
      "Name",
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
    ),
    section(
      "Jam link",
    h(
      "form",
      {
        class: "row",
        onsubmit: async (e: Event) => {
          e.preventDefault();
          const v = jam.value.trim();
          if (v && !jamUrl(v)) return say("Use a Spotify, YouTube, Apple Music or other music link.");
          await client.setJamLink(ctx.roomId, v || null).then(() => say(v ? "Jam link set." : "Jam link cleared."), () => say("Jam link not set."));
        },
      },
      jam,
      h("button", { class: "btn small", type: "submit" }, "Set"),
      h("button", { class: "btn small", type: "button", onclick: () => ((jam.value = ""), client.setJamLink(ctx.roomId, null).then(() => say("Jam link cleared."))) }, "Clear"),
    ),
    h("div", { class: "row" }, jamHost, joinJam),
    ),
    section(
      "Time zone",
    h(
      "form",
      {
        class: "row",
        onsubmit: async (e: Event) => {
          e.preventDefault();
          await client.setTimeZone(ctx.roomId, zone.value).then(() => say("Time zone saved."), () => say("Time zone not saved."));
        },
      },
      zone,
      h("button", { class: "btn small", type: "submit" }, "Save"),
    ),
    h("p", { class: "muted" }, "Changing the time zone can change today's garden, farm, visitors and festival."),
    ),
    h("div", { class: "row" }, newLink),
    status,
  );
  return {
    el,
    update(v) {
      if (name.ownerDocument.activeElement !== name) name.value = v.name;
      for (const [t, b] of themes) b.setAttribute("aria-pressed", String(v.theme === t));
      // An unsaved pick stays until the Room's own zone changes.
      if (v.tz !== seenZone) {
        seenZone = v.tz;
        zone.replaceChildren(...zones(v.tz).map((z) => h("option", { value: z }, z)));
        zone.value = v.tz;
      }
      if (name.ownerDocument.activeElement !== jam) jam.value = v.jamLink ?? "";
      joinJam.hidden = jamHost.hidden = !v.jamLink;
      if (v.jamLink) {
        joinJam.href = v.jamLink;
        jamHost.textContent = (() => { try { return new URL(v.jamLink).host; } catch { return ""; } })();
      }
    },
  };
}

/** At the top of Settings while there is room for someone. */
function inviteSection(ctx: RoomContext): Panel {
  const card = inviteCard(ctx.shareLink, "room");
  const el = h("section", { class: "panel-section settings-invite", "aria-label": "Invite someone" }, card.el);
  return { el, update: (v) => (card.update(v), void (el.hidden = card.el.hidden)) };
}

/** Accessibility: Easy catch and the glow on what can be used. Both saved on this device. */
function accessibilitySection(): Panel {
  const easy = h("input", { type: "checkbox", checked: easyCatch(), onchange: () => setEasyCatch(easy.checked) });
  const glow = h("input", { type: "checkbox", checked: glowOn(), onchange: () => setGlow(glow.checked) });
  return {
    el: section(
      "Accessibility",
      h("label", { class: "check" }, glow, " Highlight things you can use"),
      h("p", { class: "muted" }, "Adds a soft, slow glow to everything you can use right now. This setting stays on this device."),
      h("label", { class: "check" }, easy, " Easy catch"),
      h("p", { class: "muted" }, "Gives you a wider net, slower fish and more time. You can still catch all the same fish. This setting stays on this device."),
    ),
    update: () => void ((easy.checked = easyCatch()), (glow.checked = glowOn())),
  };
}

/** The switch for keeping a phone's screen on through a Focus, where the device can. */
function screenSection(): Panel {
  const awake = h("input", { type: "checkbox", checked: awakeOn(), onchange: () => setAwake(awake.checked) });
  const el = section(
    "Screen",
    h("label", { class: "check" }, awake, " Keep my screen awake during a Focus"),
    h("p", { class: "muted" }, "Your screen stays lit while you focus with Mitsein in front. This setting stays on this device."),
  );
  el.hidden = !canWake();
  return { el, update: () => void (awake.checked = awakeOn()) };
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
  const groupLabel: Record<SoundGroup, string> = { effects: "Effects", music: "Music", ambience: "Ambience" };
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
  const next = h("button", { class: "btn small", onclick: () => sounds.nextTrack() }, "Next track");
  const sync = () => {
    const s = sounds.settings();
    next.title = `Now: ${sounds.trackName()}`;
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
      h("div", { class: "row" }, next, h("span", { class: "muted" }, "Music starts by itself when your Focus does. You can play or pause it any time with the button in the Room.")),
      h("details", { class: "advanced" }, h("summary", {}, "Advanced: each effect"), h("div", { class: "sound-list" }, ...effects.map((e) => h("div", { class: "sound-row" }, e.toggle, e.play)))),
  );
  return {
    el,
    update: sync,
  };
}

/** Appearance, per device: the interface font, its size (only sizes on the font's pixel grid) and the panel theme. */
function appearanceSection(): Panel {
  const fontBtns = (Object.keys(fonts) as FontId[]).map((f) =>
    h("button", { class: "btn small choice", "data-font": f, style: `font-family: ${fonts[f].family}; letter-spacing: ${fonts[f].ls}px`, onclick: () => (setLook({ ...currentLook(), font: f }), sync()) }, fonts[f].label),
  );
  const sizeRow = h("div", { class: "row", role: "group", "aria-label": "Text size" });
  const panelBtns = (Object.keys(panelThemes) as PanelTheme[]).map((t) =>
    h("button", { class: "btn small choice", "data-panels": t, onclick: () => (setLook({ ...currentLook(), panels: t }), sync()) }, panelThemes[t].label),
  );
  function sync() {
    const l = currentLook();
    for (const b of fontBtns) b.setAttribute("aria-pressed", String(b.dataset.font === l.font));
    for (const b of panelBtns) b.setAttribute("aria-pressed", String(b.dataset.panels === l.panels));
    sizeRow.replaceChildren(
      h("span", { class: "label" }, "Size"),
      ...fontSizes(l.font).map((px) =>
        h("button", { class: "btn small choice", "aria-pressed": String(px === l.size), onclick: () => (setLook({ ...l, size: px }), sync()) }, `${px} px`),
      ),
    );
  }
  sync();
  return {
    el: section(
      "Appearance",
      h("div", { class: "row", role: "group", "aria-label": "Font" }, h("span", { class: "label" }, "Font"), ...fontBtns),
      sizeRow,
      h("div", { class: "row", role: "group", "aria-label": "Panels" }, h("span", { class: "label" }, "Panels"), ...panelBtns),
      h("div", { class: "row" }, h("button", { class: "btn reset-look", onclick: () => (setLook({ ...DEFAULT_LOOK }), sync()) }, "Reset look")),
      h("p", { class: "muted" }, "Saved on this device."),
    ),
    update: () => {},
  };
}

function stack(...panels: Panel[]): Panel {
  return { el: h("div", { class: "panel-stack" }, ...panels.map((p) => p.el)), update: (v) => panels.forEach((p) => p.update(v)) };
}

/** The Account tab: alerts (with the opt-in Room alerts), Pop out, My Rooms, Sign out, and Leave Room set apart. */
function account(ctx: RoomContext): Panel {
  let view: RoomView | undefined;
  const notify = h("button", { class: "btn small", onclick: async () => (await notifier.request(), syncNotify()) }, "Turn on alerts");
  // Opt-in Room alerts, per device.
  const alertBoxes = (Object.keys(alertLabels) as AlertKind[]).map((k) =>
    h(
      "label",
      { class: "check" },
      h("input", { type: "checkbox", checked: loadAlertPrefs()[k], onchange: (e: Event) => saveAlertPrefs({ ...loadAlertPrefs(), [k]: (e.target as HTMLInputElement).checked }) }),
      ` ${alertLabels[k]}`,
    ),
  );
  const alertChoices = h("fieldset", { class: "alert-choices" }, h("legend", {}, "Also alert me when someone"), ...alertBoxes);
  const syncNotify = () => {
    const p = notifier.permission();
    alertChoices.hidden = !notifier.supported();
    notify.hidden = !notifier.supported();
    notify.disabled = p !== "default";
    notify.textContent = p === "granted" ? "Alerts on" : p === "denied" ? "Alerts blocked" : "Turn on alerts";
  };
  const alerts = section("Alerts", h("div", { class: "row" }, notify), alertChoices);
  const rooms = h(
    "a",
    // Set from the app's own window: after Pop out a link here would move the mini window only.
    { class: "btn small", href: "#/", onclick: (e: Event) => (e.preventDefault(), void (location.hash = "#/")) },
    "My Rooms",
  );
  const leave = h(
            "button",
            {
              class: "btn small",
              onclick: async (e: Event) => {
                const last = view?.members.length === 1;
                if (!winOf(e).confirm(last ? "You're the last Member. Leaving deletes this Room. Leave?" : "Leave this Room? Your Desk will be freed.")) return;
                const me = view?.members.find((m) => m.isMe)?.uid;
                await client.leaveRoom(ctx.roomId);
                // An unsent Letter goes with me.
                try {
                  if (me) localStorage.removeItem(draftKey(ctx.roomId, me));
                } catch {}
              },
            },
            "Leave Room",
          );
  return {
    el: h(
      "div",
      { class: "panel-stack" },
      tagged(alerts, "This device"),
      section(
        "Account",
        ...(ctx.popOut ? [h("div", { class: "row" }, h("button", { class: "btn small", onclick: ctx.popOut }, "Pop out"))] : []),
        h("div", { class: "row" }, rooms),
        h("div", { class: "row" }, h("button", { class: "btn small", onclick: () => ctx.signOut() }, "Sign out")),
      ),
      h("div", { class: "leaving" }, section("Leaving", h("div", { class: "row" }, leave))),
    ),
    update(v) {
      view = v;
      syncNotify();
      alerts.hidden = !notifier.supported();
    },
  };
}

export function sendPanel(ctx: RoomContext): Panel {
  let to: string | null = null;
  let sameDrink: DrinkKind = "coffee";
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
  const serve = serveControls(ctx);
  const physButtons = physicalKinds.filter((k) => k !== "serve").map((kind) =>
    h("button", { class: "btn small", "data-kind": kind, onclick: () => {
      if (!to) return;
      if (kind === "fill-mug") ctx.fillMug(to, sameDrink);
      else client.sendPhysical(ctx.roomId, to, kind).catch((err) => console.warn("Not sent:", err));
    } }, physLabel[kind]),
  );
  // The Virtual Actions above have a Kiss and a Hug too.
  const walkOver = h("p", { class: "muted walk-over" });
  const physRow = h("div", { class: "row", role: "group", "aria-label": "Physical" }, ...physButtons, serve.button);
  const followBtn = h("button", { class: "btn small follow", onclick: () => ctx.follow?.(ctx.following?.() === to ? null : to) });
  // Alone, the invite takes the place of the buttons for a friend. Serving myself stays.
  const invite = inviteCard(ctx.shareLink);
  const tell = tellCard((id) => roomLink(`${location.origin}${location.pathname}`, id));
  const friends = h("div", {}, h("div", { class: "action-grid" }, ...buttons), h("hr", { class: "divider" }), walkOver, physRow);
  const el = section("Send", heading, invite.el, friends, tell.el, ...serve.els, h("div", { class: "row" }, followBtn, serve.self));
  el.classList.add("send-panel");
  return {
    el,
    update(view) {
      to = ctx.target();
      sameDrink = view.members.find((m) => m.uid === to)?.mug.drink ?? "coffee";
      const name = view.members.find((m) => m.uid === to)?.name;
      heading.textContent = name ? `To ${name}` : "Tap a friend to choose who to send something to.";
      walkOver.textContent = `Or walk over to ${name ?? "them"}:`;
      const alone = view.members.length < 2;
      heading.hidden = friends.hidden = alone;
      invite.update(view);
      invite.el.hidden ||= !alone;
      tell.update(view, ctx.roomId, to);
      for (const b of buttons) {
        b.disabled = !name;
        b.setAttribute("aria-label", name ? `Send ${actionArt[b.dataset.kind!].label} to ${name}` : actionArt[b.dataset.kind!].label);
      }
      // In any phase, wherever they are (Away is fine; Offline is refused by the rules for a Kiss or Hug), with neither walking nor mid Physical Action.
      const free = (uid: string | undefined, offlineOk = false) => {
        const m = view.members.find((x) => x.uid === uid);
        return !!m && (offlineOk || m.presence !== "offline") && !ctx.busy(m.uid);
      };
      const recv = view.members.find((m) => m.uid === to);
      const followed = view.members.find((m) => m.uid === ctx.following?.())?.name;
      followBtn.hidden = !ctx.follow || (!name && !followed);
      followBtn.textContent = followed && (!name || ctx.following?.() === to) ? `Following ${followed} · Stop` : `Follow ${name}`;
      followBtn.setAttribute("aria-pressed", String(!!followed && ctx.following?.() === to));
      followBtn.title = "Join their Focus or Break, and go where they go on it";
      serve.update(view, to);
      const meFree = free(view.members.find((m) => m.isMe)?.uid);
      for (const b of physButtons) {
        const kind = b.dataset.kind as keyof typeof physLabel;
        const label = physLabel[kind];
        // A fill works on an Offline receiver. Fill Mug works on a full Mug too (a new Drink); Fill water not on a full Bottle.
        const full = kind === "fill-water" && recv?.bottle.sips === BOTTLE_FULL;
        const can = !!name && meFree && free(to!, kind.startsWith("fill-")) && !full;
        b.disabled = !can;
        b.setAttribute("aria-label", name ? `${label} ${name}: walk over${can ? "" : ", not now"}` : label);
      }
    },
  };
}

export function actionsPanel(ctx: RoomContext): Panel {
  return sendPanel(ctx);
}

/** Says who a section's settings are for, beside its heading; screen readers hear it with the section too. */
function tagged(el: HTMLElement, tag: string) {
  const title = el.querySelector("h2")!;
  const mark = h("span", { class: "set-tag", id: `set-tag-${++tags}` }, tag);
  const head = h("div", { class: "set-head" });
  title.replaceWith(head);
  head.append(title, mark);
  el.setAttribute("aria-describedby", mark.id);
  return el;
}
let tags = 0;

const tag = (p: Panel, text: string): Panel => (tagged(p.el, text), p);

/** Settings: the invite while there is room, then four tabs. */
export function mePanel(ctx: RoomContext): Panel {
  const banner = h("p", { class: "set-banner", role: "note", id: "set-banner" }, "Changes here are for everyone in the Room.");
  const room = roomSettings(ctx);
  room.el.prepend(banner);
  const tabs: [id: string, label: string, panel: Panel][] = [
    ["you", "You", stack(tag(characterEditor(), "Everyone sees it"), tag(birthdayPanel(ctx), "Everyone sees it"), tag(appearanceSection(), "This device"), tag(accessibilitySection(), "This device"), tag(screenSection(), "This device"))],
    ["sound", "Sound", stack(tag(soundsSection(), "This device"))],
    ["room", "This Room", room],
    ["account", "Account", account(ctx)],
  ];
  const buttons = tabs.map(([id, label], i) =>
    h("button", { class: "set-tab", type: "button", role: "tab", id: `set-tab-${id}`, "aria-controls": `set-panel-${id}`, onclick: () => show(i) }, label),
  );
  const pages = tabs.map(([id, , p]) => {
    const page = h("div", { class: "set-page", role: "tabpanel", id: `set-panel-${id}`, "aria-labelledby": `set-tab-${id}` }, p.el);
    if (id === "room") page.setAttribute("aria-describedby", banner.id);
    return page;
  });
  function show(at: number) {
    buttons.forEach((b, i) => {
      b.setAttribute("aria-selected", String(i === at));
      b.tabIndex = i === at ? 0 : -1;
      pages[i].hidden = i !== at;
    });
  }
  show(0);
  const list = h(
    "div",
    {
      class: "set-tabs",
      role: "tablist",
      "aria-label": "Settings",
      onkeydown: (e: KeyboardEvent) => {
        const at = buttons.indexOf(e.target as HTMLButtonElement), n = buttons.length;
        const next = { ArrowRight: (at + 1) % n, ArrowLeft: (at + n - 1) % n, Home: 0, End: n - 1 }[e.key];
        if (at < 0 || next === undefined) return;
        e.preventDefault();
        show(next);
        buttons[next].focus();
      },
    },
    ...buttons,
  );
  const invite = inviteSection(ctx);
  const all = [invite, ...tabs.map(([, , p]) => p)];
  return { el: h("div", { class: "settings" }, invite.el, list, ...pages), update: (v) => all.forEach((p) => p.update(v)) };
}



/** The Timer panel; `ask` is "End Focus early", from its own button or the sign's. */
export function timerPanel(ctx: RoomContext): Panel & { ask(): void; lengths(): void } {
  const status = h("p", { class: "timer-status", "aria-live": "off" });
  const startFocus = h("button", { class: "btn", onclick: () => (ctx.startFocus ? ctx.startFocus() : void client.startFocus(ctx.roomId, noEndOn())) }, "Start Focus");
  const startBreak = h("button", { class: "btn", onclick: () => client.startBreak(ctx.roomId) }, "Start Break");
  const stop = h("button", { class: "btn quiet", onclick: () => client.stopTimer(ctx.roomId) }, "Stop");
  // How long the next Focus is: the first two fill my own Lengths, which stay for anything else.
  const lengths = [
    ...presets.map(({ focus, rest }) => {
      const pick = () => {
        setNoEnd(false);
        edited = false;
        if (latest) update(latest);
        client.setTimerLengths(ctx.roomId, focus, rest).catch((e) => console.warn("Lengths not saved:", e));
      };
      return { on: (t: { focusMin: number; breakMin: number }) => !noEndOn() && t.focusMin === focus && t.breakMin === rest, el: h("button", { class: "btn small choice", type: "button", "aria-label": `${focus} minutes of Focus, ${rest} of Break`, onclick: pick }, `${focus} / ${rest}`) };
    }),
    { on: () => noEndOn(), el: h("button", { class: "btn small choice", type: "button", "aria-label": "No end: a Focus that goes on until you stop it", onclick: () => (setNoEnd(!noEndOn()), latest && update(latest)) }, "No end") },
    { on: (t: { focusMin: number; breakMin: number }) => !noEndOn() && !presets.some((p) => p.focus === t.focusMin && p.rest === t.breakMin), el: h("button", { class: "btn small choice", type: "button", "aria-label": "Custom: choose your own Lengths", onclick: () => openLengths() }, "Custom") },
  ];
  const lengthRow = h("div", { class: "row focus-lengths", role: "group", "aria-label": "How long" }, ...lengths.map((l) => l.el));
  /** Opens my own Lengths, ready to type in. */
  function openLengths() {
    setNoEnd(false);
    if (latest) update(latest);
    advanced.open = true;
    advanced.scrollIntoView?.({ block: "nearest" });
    focusLen.focus();
    focusLen.select();
  }
  // A Focus with no end is done whenever I say, so nothing asks first.
  const takeBreak = h("button", { class: "btn primary big", type: "button", onclick: () => finish(() => client.startBreak(ctx.roomId)) }, "Take a Break");
  const stopOpen = h("button", { class: "btn small quiet", type: "button", onclick: () => finish(() => client.stopTimer(ctx.roomId)) }, "Stop");
  const finish = (write: () => Promise<unknown>) => void write().catch((e) => console.warn("Focus not ended:", e));
  // Ending a Focus early: a small button, then the question in the Timer section's place.
  let latest: RoomView | undefined;
  let asking = false;
  let askedAt = 0;
  /** What I did, said after ending early; `saidOf` is the Focus it was about. */
  let saidOf: number | undefined;
  const ended = h("p", { class: "muted", role: "status" });
  const mine = () => latest?.members.find((m) => m.isMe);
  const endBtn = h("button", { class: "btn small quiet end-focus", type: "button", onclick: () => ask() }, "End Focus early");
  const askText = h("p", { id: "end-ask" });
  const others = h("p", { class: "muted" });
  /** A button of the question; a double tap on "End Focus early" answers nothing. */
  const answer = (cls: string, label: string, write: () => Promise<unknown>) =>
    h("button", { class: cls, type: "button", onclick: () => performance.now() - askedAt >= TAP_GUARD_MS && end(write) }, label);
  const keepGoing = h("button", { class: "btn primary", type: "button", onclick: () => close() }, "Keep going");
  const asked = h(
    "div",
    { class: "end-ask", role: "group", "aria-labelledby": "end-ask", onkeydown: (e: KeyboardEvent) => e.key === "Escape" && (e.preventDefault(), e.stopPropagation(), close()) },
    askText,
    h("div", { class: "end-ask-row" }, keepGoing, answer("btn small", "Take a Break", () => client.startBreak(ctx.roomId)), answer("btn small", "Just stop", () => client.stopTimer(ctx.roomId))),
    others,
  );
  function ask() {
    const me = mine();
    if (me?.timer.phase !== "focus") return;
    if (me.timer.openMs !== undefined) return takeBreak.focus();
    // With under a minute left it isn't asked.
    if (!askWords(latest!.members)) return end(() => client.startBreak(ctx.roomId));
    asking = true;
    askedAt = performance.now();
    draw();
    keepGoing.focus();
    asked.scrollIntoView?.({ block: "nearest" });
  }
  function close() {
    asking = false;
    draw();
    endBtn.focus();
  }
  function end(write: () => Promise<unknown>) {
    const me = mine();
    if (me?.focusSince !== undefined) {
      const min = Math.round((client.now() - me.focusSince) / 60_000);
      ended.textContent = min ? `You focused for ${min} minute${min === 1 ? "" : "s"}.` : "";
      saidOf = me.focusSince;
    }
    asking = false;
    draw();
    write().catch((e) => console.warn("Focus not ended:", e));
  }
  let focusHost: string | undefined;
  const joinFocus = h("button", { class: "btn", onclick: () => focusHost && client.joinFocus(ctx.roomId, focusHost).catch((e) => console.warn("Focus not joined:", e)) });
  const workingOn = h("input", {
    class: "input",
    type: "text",
    maxlength: WORKING_ON_MAX,
    placeholder: "What are you working on?",
    "aria-label": "Working on",
    onchange: () => client.setWorkingOn(ctx.roomId, workingOn.value).catch((e) => console.warn("Not saved:", e)),
    onkeydown: (e: KeyboardEvent) => e.key === "Enter" && workingOn.blur(),
  });
  const goBtns = goTo.map(({ id, label }) => h("button", { class: "btn small", "data-go": id, onclick: () => ctx.use?.(id) }, label));
  const goRow = h("div", { class: "row", role: "group", "aria-label": "Go to" }, h("span", { class: "label" }, "Go to"), ...goBtns);
  const goNote = h("p", { class: "muted" });
  const focusLen = h("input", { class: "input num", type: "number", min: 1, max: 180, "aria-label": "Focus minutes" });
  const breakLen = h("input", { class: "input num", type: "number", min: 1, max: 60, "aria-label": "Break minutes" });
  // Typed lengths are mine until a Save lands; the refresh leaves both fields alone till then.
  let edits = 0;
  let edited = false;
  const saidLen = h("span", { class: "muted len-said", role: "status" });
  let saidTimer: ReturnType<typeof setTimeout> | undefined;
  const sayLen = (text: string) => {
    clearTimeout(saidTimer);
    saidLen.textContent = text;
    // On a phone it wraps below the button, under the edge of the panel.
    if (text) saidLen.scrollIntoView?.({ block: "nearest" });
  };
  for (const input of [focusLen, breakLen])
    input.addEventListener("input", () => {
      edits++;
      edited = true;
      sayLen("");
    });
  const weekTotal = h("p", { class: "week-total" });
  const weekEach = h("ul", { class: "week-each" });
  const allTotal = h("p", { class: "week-total" });
  const allEach = h("ul", { class: "week-each" });
  const week = section("This week", weekTotal, weekEach, allTotal, allEach);
  // Who a line is for, those who have left too.
  let shown: RoomView | undefined;
  const nameOf = namer(() => shown, () => {});
  const list = (ul: HTMLElement, lines: string[]) => {
    if (lines.join("|") !== [...ul.children].map((li) => li.textContent).join("|")) ul.replaceChildren(...lines.map((l) => h("li", {}, l)));
  };
  const usual = h(
    "div",
    {},
    status,
    ended,
    h("label", { class: "row working-on" }, h("span", { class: "label" }, "Working on"), workingOn),
    lengthRow,
    h("div", { class: "row timer-row" }, joinFocus, startFocus, takeBreak, startBreak, stop, stopOpen, endBtn),
    goRow,
    goNote,
  );
  /** Shows the question in the usual controls' place, its words as of now. */
  function draw() {
    const words = latest && askWords(latest.members);
    if (words) {
      askText.textContent = words.ask;
      others.textContent = words.others;
      others.hidden = !words.others;
    }
    usual.hidden = asking;
    asked.hidden = !asking;
  }
  draw();
  const advanced = h(
      "details",
      { class: "advanced" },
      h("summary", {}, "Lengths"),
      h(
        "form",
        {
          class: "row",
          onsubmit: (e: Event) => {
            e.preventDefault();
            const f = Math.min(180, Math.max(1, Math.round(Number(focusLen.value))));
            const b = Math.min(60, Math.max(1, Math.round(Number(breakLen.value))));
            const sent = edits;
            sayLen("");
            client.setTimerLengths(ctx.roomId, f, b).then(
              () => {
                if (edits !== sent) return;
                edited = false;
                // Show what was stored, in case it was clamped.
                focusLen.value = String(f);
                breakLen.value = String(b);
                sayLen("Saved");
                saidTimer = setTimeout(() => sayLen(""), 2000);
              },
              (err) => {
                console.warn("Lengths not saved:", err);
                if (edits === sent) sayLen("Not saved");
              },
            );
          },
        },
        h("label", {}, "Focus ", focusLen),
        h("label", {}, "Break ", breakLen),
        h("button", { class: "btn small", type: "submit" }, "Save"),
        saidLen,
      ),
    );
  const el = h("div", { class: "panel-stack" }, section("Timer", usual, asked), advanced, week);
  return { el, ask, lengths: openLengths, update };
  function update(view: RoomView) {
      const me = view.members.find((m) => m.isMe);
      if (!me) return;
      latest = view;
      const t = me.timer;
      // The Focus ran out, or was ended elsewhere, under the question.
      if (asking && t.phase !== "focus") {
        const held = asked.contains(asked.ownerDocument.activeElement);
        asking = false;
        if (held) queueMicrotask(() => startFocus.focus());
      }
      if (t.phase === "focus" && me.focusSince !== saidOf) ended.textContent = "";
      ended.hidden = t.phase === "focus" || !ended.textContent;
      draw();
      const withUid = t.joinedBreakOf ?? t.joinedFocusOf;
      status.className = `timer-status phase-${t.phase}`;
      status.textContent = t.phase === "none" ? "No timer running." : `${timerText(t)}${t.openMs === undefined ? " left" : ""}${withUid ? ` (with ${view.members.find((m) => m.uid === withUid)?.name ?? "someone"})` : ""}`;
      const host = focusToJoin(view.members, ctx.target());
      focusHost = host?.uid;
      joinFocus.hidden = !host;
      joinFocus.textContent = host ? `Focus with ${host.name}` : "";
      startFocus.textContent = "Start Focus";
      startBreak.textContent = t.phase === "break" ? "Restart Break" : "Start Break";
      stop.textContent = t.phase === "break" ? "End Break" : "Stop";
      // In a Focus the only way out is "End Focus early", which asks.
      startFocus.hidden = startBreak.hidden = t.phase === "focus";
      stop.hidden = t.phase !== "break";
      const open = t.openMs !== undefined;
      endBtn.hidden = t.phase !== "focus" || open;
      takeBreak.hidden = stopOpen.hidden = !open;
      lengthRow.hidden = t.phase === "focus";
      for (const l of lengths) l.el.setAttribute("aria-pressed", String(l.on(t)));
      // One big button for the likeliest next step; the rest stay small.
      const main = host && t.phase === "none" ? joinFocus : startFocus;
      for (const b of [joinFocus, startFocus, startBreak, stop]) b.className = b === main ? "btn primary big" : "btn small quiet";
      const here = t.phase !== "break" ? "" : atArcade(me.activity) ? "arcade" : me.activity === "fish" ? "pond" : me.activity === "cook" ? "campfire" : me.activity;
      goTo.forEach(({ id, label: named, when, only }, i) => {
        const b = goBtns[i], can = canUse(when, t.phase);
        // The list names the other scenes, and shows the things outside, by the scene on screen.
        const seen = ctx.scene?.() ?? me.where.scene;
        const label = id === "door" || id === "gate" ? sceneNames[leadsTo(id, seen)] : (id === "festival" && view.festival?.name) || named;
        const plot = id.startsWith("plot-") ? Number(id.slice(5)) - 1 : undefined;
        b.hidden = (!!only && seen !== only) || (id === "decorate" && !Object.keys(view.decorations).length) || (id === "merchant" && !view.merchant.here) || (id === "festival" && !view.festival);
        b.textContent = label;
        const said = plot === undefined ? label : plotName(plot, view.plots[plot]);
        const why = can === "offer" ? `${label}: start a Break` : can === "no" ? `${label}, not during a Focus` : said;
        b.disabled = can === "no";
        b.setAttribute("aria-label", why);
        b.title = why;
        // A Refill is something done, not somewhere to be.
        if (t.phase === "break" && id !== "refill" && id !== "water" && id !== "decorate") b.setAttribute("aria-pressed", String(b.dataset.go === here));
        else b.removeAttribute("aria-pressed");
      });
      goNote.textContent = t.phase === "focus" ? "During a Focus you can refill your drink and play music. The rest opens up on your Break." : "Going to the Couch, Football, Arcade, Pond or Campfire starts your Break.";
      goNote.hidden = t.phase === "break";
      if (workingOn.ownerDocument.activeElement !== workingOn) workingOn.value = me.workingOn ?? "";
      // Together time: my Focus overlapping the others', since Monday.
      const others = view.members.filter((m) => !m.isMe);
      week.hidden = !others.length;
      const now = client.now();
      const together = togetherTime(view.focusSpans[me.uid] ?? [], Object.fromEntries(others.map((m) => [m.uid, view.focusSpans[m.uid] ?? []])), weekStart(now), now);
      weekTotal.textContent = together.total ? `Focused together: ${hoursText(together.total)}` : "You haven't focused together yet this week.";
      const lines = together.total ? others.map((m) => `with ${m.name}: ${hoursText(together.withEach[m.uid] ?? 0)}`) : [];
      list(weekEach, lines);
      shown = view;
      const all = inAllLines(inAllWith(view.together, view.focusSpans, me.uid, now), others.map((m) => m.uid), nameOf);
      allTotal.textContent = all.one;
      allTotal.hidden = !all.one;
      list(allEach, all.each);
      allEach.hidden = !all.each.length;
      if (!edited) {
        focusLen.value = String(t.focusMin);
        breakLen.value = String(t.breakMin);
      }
  }
}
