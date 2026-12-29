// The Room screen. Compact (phones, narrow windows): header, status strip,
// Room, panel, tab bar. Wide (>= 600px): Room in the centre, sidebar with
// the strip and panels. CSS does the switch; this file wires the parts.
import { ambienceEnv } from "./ambience-schedule";
import type { User } from "firebase/auth";
import { h, svg } from "./dom";
import { firstLook, isDefault } from "./look";
import { createPopups, type Popup } from "./popup";
import { createErrands, live } from "./popup-life";
import { onCouch } from "./couch";
import { cuddleMenu } from "./couch-ui";
import { client } from "./client";
import { inboxCard, physicalSentence, reactionPopover, sentAnnounce, sentCard } from "./inbox";
import { sentLog } from "./sent-log";
import { bitten } from "./dish-view";
import { BITE_AT } from "./motion";
import { sortFinds, type NewFind } from "./finds";
import { farmCalls } from "./farm/calls";
import { namer } from "./garden/names";
import { notifier } from "./notifier";
import { loadAlertPrefs, roomAlerts } from "./room-alerts";
import { radioFor, trackLabel, tracks } from "./radio";
import { mediaKeys } from "./media-keys";
import { jamUrl, MAX_JAMS } from "./jam";
import { playButton, soundButton } from "./play-button";
import { arcadeLines } from "./arcade-scores";
import { partyAsk, partyCalls, partyFinishes, partyStart, partyWaiting, PARTY_LATE, PARTY_WAIT } from "./party-start";
import { partySounds, timerSound, type SoundId } from "./sound-policy";
import type { Timer } from "./timers";
import { sounds } from "./sounds";
import { mePanel, roomSettingsPanel, sendPanel, timerPanel, type Panel } from "./panels";
import { signOf, tabTitle, timerText } from "./focus-sign";
import { focusEnd, type EndState } from "./focus-end";
import { endCardView, focusSignView } from "./focus-ui";
import { awakeOn, canWake, wakeKeeper } from "./wake-lock";
import { actionArt, gameBadges, icons } from "./assets";
import { chatPanel } from "./chat-panel";
import { createTowerLauncher } from "./tower-launcher";
import { ARCADE_GAMES, arcadeList, createArcade, type ArcadeGame } from "./arcade";
import { endCard as endPlace, offerCards, tourCalm } from "./card-order";
import { panelFold } from "./panel-fold";
import { barTargets, barTime, gameBar } from "./game-bar";
import { closeTop, onBack, OVER } from "./back";
import { GAME_SCREEN } from "./game-frame";
import { noEndOn, roundCardView } from "./round-cards";
import { crossedStart, startToShare, type RoundCard } from "./rounds";
import { sayNotNow, seatCardsView, takeBreak } from "./seat-cards";
import { decline, nameList, sitAnswer, waitingAt, type Answers, type SeatCard } from "./seats";
import type { TableGame } from "./team-match";
import { RITUAL_WINDOW, type ReactionKind, type RoomState, type Vessel } from "./room-client";
import { drinkGroups, drinkInfo, drinkName, type DrinkKind } from "./drinks";
import { createScene, fitScale, ROOM_H, ROOM_W } from "./room-scene";
import { createStrip } from "./status-strip";
import { createHopLauncher } from "./hop/launcher";
import { createFlickLauncher } from "./flick/launcher";
import { SHORT, shapeWhile, type Shape } from "./screen-shape";
import { createPoolLauncher } from "./pool/launcher";
import { roomView, type Bundle, type RoomView } from "./view-model";
import { follower } from "./follow";
import { floorTaps } from "./floor-tap";
import { thingUser } from "./use-things";
import { allThings, type Thing, type ThingId } from "./things";
import { sceneNames, wayOut } from "./ways";
import type { SceneId } from "./layout-registry";
import { onWalkEnd } from "./walk-end";
import { roomUpkeep } from "./upkeep";
import { createTour, pointAt } from "./tour";
import { noFestival } from "./content/tour";
import { inviteCard, inviteLink, invitePlaces } from "./invite";

/** `from` is the sender's name, as the app knows them; without one the friend reads "A friend". */
export const shareLink = (joinKey: string, from?: string | null) => inviteLink(`${location.origin}${location.pathname}`, joinKey, from);

type Tab = "actions" | "timer" | "chat";
const TAB_KEY = "mitsein:tab";
const ZOOM_KEY = "mitsein:zoom";
const ZOOM_MAX = 4;
const ACTIVE_EVERY = 60_000;

/** localStorage that fails quietly where storage is blocked. */
export const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
  remove: (k: string) => {
    try {
      localStorage.removeItem(k);
    } catch {}
  },
};

export function openRoom(root: HTMLElement, roomId: string, me: User, opts: { gone(): void; signOut(): void }) {
  let state: RoomState | null = null;
  let closed = false;
  let view: RoomView | null = null;
  /** `view` as drawn, with anything `?edit` holds laid over it: what the Garden's popups show. */
  let onScreen: RoomView | null = null;
  // Sounds. My own sips and refills from tapping my Mug or Bottle stay silent; the rest is told apart by what changed in the Room.
  const panel_ = { drinks: 0, drinkAt: 0, refillAt: 0 };
  const hear = (sound: SoundId, by: string, viaMeTab = false, soft = false, pitch?: number, as?: SoundId) => {
    const m = view?.members.find((x) => x.uid === by);
    sounds.event({
      sound,
      by,
      me: me.uid,
      at: m ? (m.where.at.x + 8) / ROOM_W : undefined,
      viaMeTab,
      soft,
      pitch,
      as,
      myFocus: view?.members.find((x) => x.isMe)?.timer.phase === "focus",
      visible: !document.hidden || !!pip,
    });
  };
  type Snap = { phase: Timer; mug: number; bottle: number; mugAt?: number; bottleAt?: number; dish?: { id: string; bites: number } };
  let snap: Map<string, Snap> | null = null;
  let football: number | undefined;
  let towerSeq: number | undefined;
  /** Sounds for what changed in the Room since the last look. The first look is history. */
  function listen(v: RoomView, now: number) {
    const next = new Map<string, Snap>(v.members.map((m) => [m.uid, { phase: m.timer, mug: m.mug.sips, bottle: m.bottle.sips, mugAt: m.mug.refilledAt, bottleAt: m.bottle.refilledAt, dish: m.dish }]));
    const prev = snap;
    const ball = v.football.at;
    snap = next;
    const kicked = football !== ball;
    football = ball;
    const pulled = towerSeq !== undefined && v.tower.seq > towerSeq;
    towerSeq = v.tower.seq;
    if (!prev) return;
    if (pulled && v.tower.by && (v.tower.pulled || v.tower.fell)) hear(v.tower.fell ? "crash" : "block", v.tower.by);
    for (const m of v.members) {
      const a = prev.get(m.uid);
      const b = next.get(m.uid)!;
      if (!a) {
        if (!m.isMe) hear("join", m.uid);
        continue;
      }
      const t = timerSound(a.phase, b.phase, now);
      if (t) hear(t, m.uid);
      if (b.mug < a.mug || b.bottle < a.bottle) {
        let silent = false;
        if (m.isMe && panel_.drinks > 0) (panel_.drinks--, (silent = true));
        hear("sip", m.uid, silent);
      }
      // Heard as the spoon gets there, not as the plate is picked up.
      if (bitten(a.dish, b.dish)) setTimeout(() => !closed && hear("eat", m.uid), BITE_AT);
    }
    for (const uid of prev.keys()) if (!next.has(uid)) hear("leave", uid);
    if (kicked && v.football.by) hear("kick", v.football.by);
  }
  // The Arcade's minigames, one lifecycle each (arcade.ts). Each plays over the Room stage (declared below), and asks
  // for it as its game screen opens.
  const gameOpts = { roomId, me: me.uid, host: () => (cover(), stage), hear };
  const hop = createHopLauncher({ ...gameOpts, onLeave: () => leaveGame() });
  const arcade = createArcade({
    tower: createTowerLauncher({ ...gameOpts, onBack: () => leaveGame() }),
    hop,
    pool: createPoolLauncher({ ...gameOpts, onBack: () => leaveGame() }),
    flick: createFlickLauncher({ ...gameOpts, onBack: () => leaveGame() }),
  });
  const ctx = {
    use: (id: "stand" | "decorate") => things.use(id),
    following: () => following,
    follow: (uid: string | null) => {
      following = uid;
      follow = follower();
      followRetryAt = 0;
      refresh();
    },
    startFocus: () => void beginFocus().catch((e) => console.warn("Focus not started:", e)),
    roomId,
    // Not the profile's name, which falls back to the email's first half.
    shareLink: (joinKey: string) => shareLink(joinKey, me.displayName),
    signOut: opts.signOut,
    target: () => (view ? target(view) : null),
    busy: (uid: string) => scene.busy(uid),
    popOut: "documentPictureInPicture" in window ? () => void popOut() : undefined,
    drink: (d: Vessel) => {
      if (Date.now() - panel_.drinkAt > 20_000) panel_.drinks = 0;
      panel_.drinks++;
      panel_.drinkAt = Date.now();
      scene.queueMotion(me.uid, d);
    },
    refill: () => (panel_.refillAt = Date.now()),
    refillMug,
    fillMug(to: string, same: DrinkKind) {
      // Mid ask-walk (or any busy state): no second ask, and no popup up front.
      if (scene.busy(me.uid)) return;
      covered = false;
      const send = (d: DrinkKind, failed?: () => void) =>
        void client.sendPhysical(roomId, to, "fill-mug", d).catch((e) => (console.warn("Not sent:", e), failed?.()));
      const asked = (d: DrinkKind) => (scene.endAsk(me.uid), send(d, () => scene.cancelAsk(me.uid)));
      if (scene.startAsk(me.uid, to, (cancel) => pickDrink(asked, same, cancel))) refresh();
      else pickDrink((d) => send(d), same);
    },
  };
  const chat = chatPanel(roomId, me.uid, inviteCard(ctx.shareLink), (on) => {
    tabButtons.find((b) => b.dataset.tab === "chat")?.classList.toggle("unread", on);
    bar.unread(on);
  }, (from, text, seen) => {
    hear("chat", from);
    if (seen || from === me.uid || !stage.querySelector(".game-frame")) return;
    const line = `${view?.members.find((m) => m.uid === from)?.name ?? "Someone"}: ${text}`;
    bar.say(line);
    sentSays.replaceChildren(h("p", {}, line));
  }, () => phone() && !!stage.querySelector(".game-frame") && !bar.chatOpen());
  const timer = timerPanel(ctx);
  const panels: Record<Tab, Panel> = {
    actions: sendPanel(ctx),
    timer,
    chat,
  };
  const settings = mePanel(ctx);
  const roomSet = roomSettingsPanel(ctx);
  let tab = (store.get(TAB_KEY) as Tab) || "actions";
  if (!(tab in panels)) tab = "actions";

  // Follow: I copy the followed Member's Focus, and what they do on a Break. Each new thing they do starts a catch-up
  // (join their Break, then match their Activity); what I pick myself afterwards stands until they change. Time added
  // to either Break moves only its own.
  let following: string | null = null;
  let follow = follower();
  let followBusy = false;
  /** After a failed write, the next try waits until then. */
  let followRetryAt = 0;
  function followUp(v: RoomView) {
    const mine = v.members.find((m) => m.isMe);
    const them = v.members.find((m) => m.uid === following);
    if (!them || !mine) return void (following = null);
    // A run of theirs, or their wait for one, is news.
    follow.see(them, arcade.news(them));
    if (followBusy || Date.now() < followRetryAt) return;
    // The view drops joinedBreakOf once the host has gone; the stored timer keeps it.
    const orphan = !!state?.room?.timers?.[them.uid]?.joinedBreakOf && !them.timer.joinedBreakOf;
    const step = follow.step(mine, them, !orphan, client.now());
    if (step === undefined) return;
    const done = (p: Promise<unknown>) => {
      followBusy = true;
      p.catch((e) => ((followRetryAt = Date.now() + 5000), console.warn("Not followed, trying again:", e))).finally(() => (followBusy = false));
    };
    if (step && "join" in step) return done(client.joinBreak(roomId, step.join, step.at));
    // Never out of a match: the strip over it asks instead, and this waits for the match to be left.
    if (step && "joinFocus" in step && arcade.inGame()) return;
    if (step && "joinFocus" in step) return done(client.joinFocus(roomId, step.joinFocus));
    if (step && "walk" in step) return done(client.walkTo(roomId, step.walk));
    if (step) return done(client.setBreakActivity(roomId, step.activity));
    // Same Break and Activity: step into their game too. One held at a table past their Break has nothing to follow.
    if (them.timer.phase !== "break") return;
    arcade.follow(them);
  }

  // Who my next Action goes to: the partner in a 2-person Room, else my pick.
  const TARGET_KEY = `mitsein:target:${roomId}`;
  let picked = store.get(TARGET_KEY);
  const target = (v: RoomView) => {
    const others = v.members.filter((m) => !m.isMe);
    if (others.length === 1) return others[0].uid;
    return others.some((m) => m.uid === picked) ? picked : null;
  };
  const select = (uid: string) => {
    if (uid === me.uid) return;
    picked = uid;
    store.set(TARGET_KEY, uid);
    // Folded away, the panel comes back to send them something.
    if (fold.folded()) return setFold(false), selectTab("actions");
    refresh();
  };

  // The invite in a popup: from the chip beside my name while I'm alone, and from the + under the strip after.
  let invitePop: { popup: Popup; card: ReturnType<typeof inviteCard>; from: "strip" | "plus" } | undefined;
  function openInvite(from: "strip" | "plus") {
    if (!view) return;
    const card = inviteCard(ctx.shareLink);
    card.update(view);
    const popup = popups.modal({ title: "Invite a friend", content: card.el, onclose: () => invitePop?.popup === popup && (invitePop = undefined) });
    invitePop = { popup, card, from };
  }
  const plus = h("button", { class: "btn small invite-plus", "aria-label": "Invite a friend", title: "Invite a friend", "aria-haspopup": "dialog", hidden: true, onclick: () => openInvite("plus") }, "+");
  /** Each place an invite shows goes the moment it no longer should, its popup with it. */
  function drawInvite(v: RoomView) {
    const places = invitePlaces(v);
    plus.hidden = !places.plus;
    if (!invitePop) return;
    if (!places[invitePop.from]) invitePop.popup.close();
    else invitePop.card.update(v);
  }

  const title = h("h1", { class: "room-name" });
  const stripEl = h("div", { class: "strip", role: "list", "aria-label": "Members" });
  const stage = h("div", { class: "stage" });
  const panel = h("div", { class: "panel frame", role: "tabpanel" });
  panel.id = "room-panel";
  const tabButtons = (Object.keys(panels) as Tab[]).map((t) =>
    h("button", { class: "tab", role: "tab", id: `tab-${t}`, "aria-controls": "room-panel", "data-tab": t, onclick: () => pressTab(t) }, t === "actions" ? "Send" : t[0].toUpperCase() + t.slice(1), h("span", { class: "dot", "aria-hidden": "true" })),
  );
  const foldButton = h("button", { type: "button", class: "tab fold", "aria-controls": "room-panel", onclick: () => toggleFold() }, h("i", { class: "chevron", "aria-hidden": "true" }));
  const tabbar = h("nav", { class: "tabbar", "aria-label": "Panels" }, h("div", { class: "tabs", role: "tablist" }, ...tabButtons), foldButton);
  // The ⋮ button opens shared Room settings; the gear on your Member row opens personal settings (#183).
  const gear = h("button", { class: "btn small icon-only", "aria-label": "Room settings", title: "Room settings", "aria-haspopup": "dialog", onclick: () => openSheet("room") }, svg(icons.moreVert));
  const help = h("button", { class: "btn small icon-only", "aria-label": "How to use Mitsein", title: "How to use Mitsein", "aria-haspopup": "dialog", onclick: () => openGuide() }, svg(icons.help));
  // The bell: what was sent to me this session. Gold with a count for what I haven't seen, or with a bare dot in a Focus. Nothing here pops up by itself.
  const sent = sentLog();
  const bellDot = h("span", { class: "dot", "aria-hidden": "true" });
  const bell = h("button", { class: "btn small bell", "aria-label": "Sent to you", title: "Sent to you", "aria-haspopup": "dialog", onclick: () => openBell() }, svg(icons.bell), svg(icons.bellNew), bellDot);
  /** Tells a screen reader of an arrival; never in a Focus. */
  const sentSays = h("div", { class: "sr-only", role: "status", "aria-live": "polite" });
  function openGuide() {
    void import("./guide-ui").then(
      (m) => {
        if (closed) return;
        const content = m.guide((title) => (popups.close(), void tour.start(title)), () => (popups.close(), void tour.menu()));
        popups.modal({ title: "How to use Mitsein", content, focus: content });
      },
      (e) => console.warn("The guide didn't load:", e),
    );
  }
  const sheetTitle = h("h2", {}, "Settings");
  // Both stay attached, so each keeps listening (the sound bars follow the Room's buttons) while the other shows.
  const myPage = h("div", {}, settings.el);
  const roomPage = h("div", { hidden: true }, roomSet.el);
  const sheetBody = h("div", { class: "sheet-body" }, myPage, roomPage);
  // Escape closes the Wardrobe before the sheet under it, wherever the focus is.
  const sheet = h(
    "div",
    { class: "sheet", role: "dialog", "aria-modal": "true", "aria-label": "Settings", hidden: true, onkeydown: (e: KeyboardEvent) => e.key === "Escape" && (e.preventDefault(), closeTop() || closeSheet()) },
    h("div", { class: "sheet-backdrop", onclick: () => closeSheet() }),
    h(
      "div",
      { class: "sheet-card frame" },
      h("div", { class: "sheet-head" }, sheetTitle, h("button", { class: "btn small icon-only", "aria-label": "Close settings", onclick: () => closeSheet() }, svg(icons.close))),
      sheetBody,
    ),
  );
  /** Set once the sheet or a game screen has opened since I last set off for the machine. */
  let covered = false;
  /** The sheet or a game screen is opening: the popup goes, and a walk to the machine or a Plot no longer opens one. */
  function cover() {
    covered = true;
    errands.cancel();
    popups.close();
  }
  let offSheet = () => {};
  let sheetReturn: HTMLElement | null = null;
  function openSheet(which: "me" | "room" = "me") {
    cover();
    sheetReturn = sheet.ownerDocument.activeElement as HTMLElement | null;
    sheetTitle.textContent = which === "room" ? "Room settings" : "Your settings";
    sheet.setAttribute("aria-label", sheetTitle.textContent);
    myPage.hidden = which === "room";
    roomPage.hidden = which !== "room";
    if (sheet.hidden) offSheet = onBack(closeSheet, OVER.sheet);
    sheet.hidden = false;
    (sheet.querySelector(".sheet-head button") as HTMLElement).focus();
  }
  function closeSheet() {
    if (sheet.hidden) return;
    offSheet();
    sheet.hidden = true;
    (sheetReturn?.isConnected ? sheetReturn : gear).focus();
  }
  /** Back to Room from a game: I stay at the Arcade but stop counting as that game's player. */
  const leaveGame = () => {
    // With my Break over there's nothing to set: closing the screen is leaving.
    if (view?.members.find((m) => m.isMe)?.timer.phase !== "break") return;
    void client.setBreakActivity(roomId, "arcade").catch((e) => console.warn("Activity not set:", e));
  };
  const list = arcadeList();
  /** "Play minigames": walks me to the Arcade unless I'm there, then pops the list. */
  function openArcade() {
    const mine = view?.members.find((m) => m.isMe);
    if (mine?.timer.phase !== "break") return;
    const step = list.ask(mine.activity, arcade.inGame());
    if (step === "go") client.setBreakActivity(roomId, "arcade").catch((e) => (list.refused(), console.warn("Activity not set:", e)));
    else if (step === "there") refresh();
  }
  const arcadeScores = () =>
    h("div", { class: "arcade-scores", tabindex: -1, "aria-label": "High scores" }, ...arcadeLines(view!.members, view!.tower.best, hop.best()).map((l) => h("p", {}, l)));
  /** True while "Try it out" is using a thing: that use must not drop the ask it is making. */
  let trying = false;
  const playGame = (g: ArcadeGame) =>
    client
      .setBreakActivity(roomId, g)
      .then(() => arcade.games[g].play())
      .catch((e) => console.warn("Activity not set:", e));
  /** The seat a game has for me. */
  const seatOf = (g: TableGame) => arcade.games[g].seat();
  function waitingAtArcade(g: ArcadeGame) {
    // The Tower has no table to wait at.
    const names = g === "tower" ? [] : waitingAt(view!.members, g, seatOf(g)).map((m) => m.name);
    return names.length ? h("small", { class: "arcade-waiting" }, `${nameList(names)} ${names.length > 1 ? "are" : "is"} waiting`) : null;
  }
  /** Pops every minigame, each with its icon, with the high scores; or plays the one the menu's "Try it out" asked for. */
  function popArcade(only?: ArcadeGame) {
    if (!view) return;
    if (only) return playGame(only);
    const content = h(
      "div",
      { class: "popup-list" },
      ...ARCADE_GAMES.map((g) => {
        const { text, join } = arcade.games[g].label();
        const play = () => (popup.close(), playGame(g));
        return h("button", { class: `btn small arcade-game${join ? " hop-join" : ""}`, onclick: play }, h("span", { class: "arcade-icon", "aria-hidden": "true" }, svg(gameBadges[g])), text, waitingAtArcade(g));
      }),
      arcadeScores(),
    );
    const popup = popups.modal({ title: "Choose a minigame", content });
    phased = { popup, phase: "break" };
  }
  /** Expandable Spotify Jams drawer inside the radio popover (#181). Up to 4 Jams, Spotify origins only. */
  function jamsSection(startOpen = false) {
    const jams = view?.jams ?? [];
    const active = sounds.activeJam();
    const drawer = h("div", { class: "radio-jams", hidden: !startOpen });
    const msg = h("p", { class: "muted jam-msg", role: "status" });
    const say = (t: string) => {
      msg.textContent = t;
      setTimeout(() => msg.textContent === t && (msg.textContent = ""), 2500);
    };
    const arrow = h(
      "button",
      {
        type: "button",
        class: "btn small jam-toggle",
        "aria-expanded": String(startOpen),
        onclick: () => {
          drawer.hidden = !drawer.hidden;
          arrow.setAttribute("aria-expanded", String(!drawer.hidden));
          arrow.textContent = `Spotify Jams (${jams.length}/${MAX_JAMS}) ${drawer.hidden ? "▸" : "▾"}`;
        },
      },
      `Spotify Jams (${jams.length}/${MAX_JAMS}) ${startOpen ? "▾" : "▸"}`,
    );
    const list = h("div", { class: "jam-list" });
    const fill = () => {
      const curJams = view?.jams ?? [];
      const curActive = sounds.activeJam();
      arrow.textContent = `Spotify Jams (${curJams.length}/${MAX_JAMS}) ${drawer.hidden ? "▸" : "▾"}`;
      list.replaceChildren(
        ...curJams.map((j) => {
          const isOn = curActive === j.url;
          return h(
            "div",
            { class: `jam-row${isOn ? " on" : ""}` },
            h("span", { class: "jam-name", title: j.url }, j.label),
            h(
              "button",
              {
                type: "button",
                class: `btn small${isOn ? "" : " primary"}`,
                onclick: () => {
                  if (isOn) {
                    sounds.leaveJam();
                    say("Left Jam. Audio restored.");
                  } else {
                    window.open(j.url, "_blank", "noopener,noreferrer");
                    sounds.enterJam(j.url);
                    say("In Jam. Game audio muted.");
                  }
                  syncJamChip();
                  fill();
                },
              },
              isOn ? "Leave" : curActive ? "Switch" : "Join",
            ),
            h(
              "button",
              {
                type: "button",
                class: "btn small icon-only",
                "aria-label": `Remove ${j.label}`,
                title: `Remove ${j.label}`,
                onclick: () => {
                  if (sounds.activeJam() === j.url) sounds.leaveJam();
                  void client.setJam(roomId, j.slot, null).then(() => (say("Removed."), syncJamChip(), fill()), () => say("Couldn't remove."));
                },
              },
              svg(icons.close),
            ),
          );
        }),
      );
      addForm.hidden = curJams.length >= MAX_JAMS;
      leaveAll.hidden = !curActive;
    };
    const labelIn = h("input", { class: "input", maxLength: 40, placeholder: "Name (optional)", "aria-label": "Jam name" });
    const urlIn = h("input", { class: "input", type: "url", maxLength: 500, placeholder: "https://open.spotify.com/...", "aria-label": "Spotify Jam link" });
    const addForm = h(
      "form",
      {
        class: "jam-form",
        onsubmit: async (e: Event) => {
          e.preventDefault();
          const url = urlIn.value.trim();
          if (!jamUrl(url)) return say("Use an https://open.spotify.com or spotify.link URL.");
          const used = new Set((view?.jams ?? []).map((j) => j.slot));
          const slot = [0, 1, 2, 3].find((s) => !used.has(s));
          if (slot === undefined) return say("Max 4 Jams.");
          await client.setJam(roomId, slot, { label: labelIn.value, url }).then(
            () => {
              labelIn.value = "";
              urlIn.value = "";
              say("Jam added.");
              fill();
            },
            () => say("Couldn't save Jam."),
          );
        },
      },
      labelIn,
      urlIn,
      h("button", { class: "btn small", type: "submit" }, "Add"),
    );
    const leaveAll = h(
      "button",
      {
        type: "button",
        class: "btn small",
        hidden: !active,
        onclick: () => {
          sounds.leaveJam();
          syncJamChip();
          fill();
          say("Left Jam. Audio restored.");
        },
      },
      "Leave Jam & restore audio",
    );
    drawer.append(list, addForm, leaveAll, msg);
    fill();
    return h("div", { class: "radio-jams-wrap" }, arrow, drawer, h("hr", { class: "set-sep" }));
  }

  /**
   * Pops the music tracks beside the radio, with play/pause, next track and Spotify Jams (#181). On a Break it tunes me
   * in, and a pick plays for everyone listening; otherwise it is only for me, and with no timer it offers a Break together.
   */
  function popRadio(openJams = false) {
    const mine = view?.members.find((m) => m.isMe);
    if (!mine) return;
    if (mine.timer.phase !== "break") return popMyMusic(mine.timer.phase, openJams);
    const hearing = radioFor(mine, view!.radio);
    if (!hearing) sounds.play();
    if (!hearing) client.setBreakActivity(roomId, "radio").catch((e) => console.warn("Radio:", e));
    const now = hearing?.track ?? 0;
    const control = playButton(true);
    const nextBtn = h(
      "button",
      {
        type: "button",
        class: "btn small",
        onclick: () => {
          const next = (now + 1) % tracks.length;
          popup.close();
          sounds.play();
          (hearing ? Promise.resolve() : client.setBreakActivity(roomId, "radio")).then(() => client.setRadio(roomId, next)).catch((e) => console.warn("Radio:", e));
        },
      },
      "Next track",
    );
    const play = (t: number) => () => {
      popup.close();
      sounds.play();
      if (t === now) return;
      (hearing ? Promise.resolve() : client.setBreakActivity(roomId, "radio")).then(() => client.setRadio(roomId, t)).catch((e) => console.warn("Radio:", e));
    };
    const content = h(
      "div",
      { class: "popup-list" },
      jamsSection(openJams),
      h("div", { class: "row radio-controls" }, control, nextBtn),
      ...tracks.map((_, t) => trackButton(t, t === now, play(t))),
    );
    const popup = popups.bubble({ target: thing("radio"), label: "Choose a track", content, focus: content.querySelector<HTMLElement>(".now"), onclose: control.dispose });
    phased = { popup, phase: "break" };
  }
  const trackButton = (t: number, now: boolean, onclick: () => void) =>
    h("button", { class: `btn small radio-track${now ? " now" : ""}`, "aria-pressed": String(now), onclick }, `${now ? "♪ " : ""}${trackLabel(t)}`);
  function popMyMusic(phase: Timer["phase"], openJams = false) {
    const now = sounds.track(), control = playButton(true);
    const nextBtn = h("button", { type: "button", class: "btn small", onclick: () => (popup.close(), sounds.play((now + 1) % tracks.length), popMyMusic(phase)) }, "Next track");
    const content = h(
      "div",
      { class: "popup-list" },
      jamsSection(openJams),
      h("div", { class: "row radio-controls" }, control, nextBtn),
      ...tracks.map((_, t) => trackButton(t, t === now, () => (popup.close(), sounds.play(t)))),
      phase === "none"
        ? h("button", { class: "btn small", onclick: () => (popup.close(), sounds.play(), client.startBreak(roomId, "radio").catch((e) => console.warn("Radio:", e))) }, "Listen together on a Break")
        : null,
    );
    const popup = popups.bubble({ target: thing("radio"), label: "Music", content, onclose: control.dispose });
    phased = { popup, phase };
  }
  function popCouch() {
    if (!view || onCouch(view.members).length < 2) return;
    const popup: Popup = popups.bubble({ target: thing("couch"), label: "Together", content: cuddleMenu(roomId, view.cuddle, () => popup.close()) });
    phased = { popup, phase: "break" };
  }
  /** The last popup that only makes sense in one timer phase: it closes when mine leaves it. */
  let phased: { popup: Popup; phase: Timer["phase"] } | undefined;
  /** A thing in the Room, for a popup to point at. */
  const thing = (id: ThingId) => {
    const el = scene.el.querySelector<HTMLElement>(`[data-thing="${id}"]`);
    // Out of sight in another scene, or that scene is still loading: point at the way there.
    return el?.getClientRects().length ? el : scene.el.querySelector<HTMLElement>(`[data-thing="${wayOut(scene.shown(), allThings().find((t) => t.id === id)!.scene).thing}"]`)!;
  };
  /** The Farm's now-and-then calls: on while the Farm is the scene on screen. */
  const calls = farmCalls({ animals: () => view?.animals ?? [], call: (species, pitch) => !closed && hear("farmCalls", "", false, true, pitch, species) });
  const scene = createScene({
    onSelect: select,
    onDrink: (v) => {
      if (v === "dish") return void (scene.busy(me.uid) || scene.queueMotion(me.uid, v));
      const m = view?.members.find((x) => x.isMe);
      if (m && !scene.busy(me.uid) && (v === "mug" ? m.mug.sips : m.bottle.sips)) ctx.drink(v);
    },
    onUse: (id) => things.use(id),
    ritualAudio: sounds.ritualAudio,
    onDecor: (place) => things.place(place),
    onLantern: (uid) => garden.use((g) => g.lantern(uid, scene.el.querySelector<HTMLElement>(`[data-lantern="${uid}"]`)!)),
    // A bubble points at something in the scene just left. A tap not yet sent was meant for it too.
    onView: (s) => {
      queueMicrotask(() => view && drawDrawer(view));
      const seen = onScreen ?? view;
      if (!closed && seen) ambience(s, seen);
      (s === "farm" && !closed ? calls.start : calls.stop)();
      popups.close();
      taps.cancel();
    },
    onChoose: (cancel) => pickDrink(refillWith(cancel), myDrink(), cancel),
    // The scene's motions run on after the screen closes: they mustn't write or be heard then.
    onPour: (by, vessel) => !closed && hear(vessel === "mug" ? "pour" : "fill", by),
    onSip: (drink) => !closed && (drink === "dish" ? client.bite(roomId) : client.sip(roomId, drink)).catch((e) => console.warn("Sip not saved:", e)),
    onGestureEnd: (by, kind) => !closed && hear(kind === "kiss" ? "kissEnd" : "hugEnd", by),
    onPartyEnd: sounds.endShow,
    onAmbience: (name) => (closed ? undefined : sounds.ambientClip(name)),
    onHear: (sound, by, pitch) => !closed && hear(sound, by, false, false, pitch),
    onStep: (surface) => !closed && hear("footsteps", me.uid, false, surface === "grass"),
    onServed: (by, to) => !closed && hear(to === me.uid ? "actionReceived" : "actionSent", by),
    onKick: (path) => client.kickFootball(roomId, path[path.length - 1].x, path[path.length - 1].y, path.slice(0, -1)).catch((e) => console.warn("Kick not sent:", e)),
    onCharacter: (uid, from) => openSend(uid, from),
  });
  /** The sound of the scene on screen: the Room's theme, the Garden or the Farm. */
  function ambience(s: SceneId, v: RoomView) {
    const cooking = s === "garden" && v.members.some((m) => m.where.pose === "cook");
    sounds.ambience(s === "room" ? v.theme : s, ambienceEnv(v, client.now(), cooking));
  }
  /** The Reaction popover for a waiting Bundle, pointing at my Character. */
  function openReaction(g: Bundle) {
    const mine = scene.el.querySelector<HTMLElement>(".character-btn.me")!;
    const react = (kind: ReactionKind) => {
      popup.close();
      mine.focus();
      client.react(roomId, g.ids, kind).catch((e) => console.warn("Reaction not sent:", e));
    };
    const { label, content } = reactionPopover(g.kind, g.count, react);
    const popup = popups.bubble({ target: mine, label, content });
  }
  /** The bell's list, over the bell. It has the last 20 sent to me and the Actions still waiting for a Reaction. */
  let bellPop: Popup | undefined;
  const bellBody = h("div", { tabindex: -1, role: "group", "aria-label": "Sent to you" });
  const waitingNow = () => view?.members.find((m) => m.isMe)?.pending ?? [];
  const drawBellList = live(
    bellBody,
    () => JSON.stringify([sent.list().map((i) => i.id), waitingNow().map((g) => g.ids), Math.floor(client.now() / 60_000)]),
    () => [sentCard(sent.list(), waitingNow(), view!.members, client.now(), openReaction)],
    { mark: "bundle" },
  );
  function drawBell(force = false) {
    const n = sent.unread();
    bell.classList.toggle("unread", n > 0);
    bellDot.textContent = n && view?.members.find((m) => m.isMe)?.timer.phase !== "focus" ? String(n) : "";
    bell.setAttribute("aria-label", n ? `Sent to you, ${n} new` : "Sent to you");
    if (bellPop && view) drawBellList(force);
  }
  function openBell() {
    if (bellPop) return bellPop.close();
    sent.show();
    bellPop = popups.bubble({
      target: bell,
      side: "below",
      label: "Sent to you",
      content: bellBody,
      focus: bellBody,
      onclose: () => ((bellPop = undefined), sent.hide(), drawBell()),
    });
    drawBell(true);
  }
  /** The send menu: the Send panel in a bubble on `from`, for `uid`. It is a second copy of the panel, not a second copy of its code. */
  let sendPop: { popup: Popup; panel: Panel } | undefined;
  function openSend(uid: string, from: HTMLElement) {
    if (uid === me.uid || !view) return;
    picked = uid;
    store.set(TARGET_KEY, uid);
    const name = view.members.find((m) => m.uid === uid)?.name ?? "them";
    const menu = sendPanel(ctx);
    const content = h("div", { class: "send-menu" }, menu.el);
    // A send that finishes there closes the menu; one that asks for more (a Dish, a Drink) keeps or replaces it.
    content.addEventListener("click", (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>("button[data-kind]");
      if (b && !b.disabled && b.dataset.kind !== "serve" && b.dataset.kind !== "fill-mug") queueMicrotask(() => popup.close());
    });
    const popup = popups.bubble({ target: from, label: `Send to ${name}`, content, onclose: () => sendPop?.popup === popup && ((sendPop = undefined), crowd()) });
    sendPop = { popup, panel: menu };
    crowd();
    menu.update(view);
    refresh();
  }
  function refillBottle() {
    if (scene.occupied(me.uid)) return;
    ctx.refill();
    client.refillBottle(roomId).catch((e) => console.warn("Not refilled:", e));
  }
  // The Drink choice pops out beside the coffee machine (a Refill Mug or Fill Mug asks for it).
  /** With no activity in the Drink choice for this long, it refills the same Drink. */
  const AUTO_REFILL_MS = 60_000;
  let autoRefill: { timer: number; pick: () => void } | undefined;
  const stopAutoRefill = () => (autoRefill && clearTimeout(autoRefill.timer), (autoRefill = undefined));
  const armAutoRefill = (pick: () => void) => {
    stopAutoRefill();
    autoRefill = { pick, timer: window.setTimeout(pick, AUTO_REFILL_MS) };
  };
  /** Writes my refill; if that fails, cancels the trip. */
  function refillWith(cancel?: () => void) {
    return (d: DrinkKind) => void client.refill(roomId, d).catch((e) => (console.warn("Not refilled:", e), cancel?.()));
  }
  /** My Mug refill: walk to the machine and ask there; with no walk possible, ask at once. */
  function refillMug() {
    if (scene.occupied(me.uid)) return;
    covered = false;
    if (scene.startRefill(me.uid)) refresh();
    else pickDrink(refillWith(), myDrink());
  }
  const myDrink = () => view?.members.find((m) => m.isMe)?.mug.drink ?? "coffee";
  /** Pops the Drink choice out at the coffee machine; `pick` gets the choice, `same` is what the Mug holds now (a big button refills it). Closing it without a pick runs `cancel`. */
  function pickDrink(pick: (d: DrinkKind) => void, same: DrinkKind, cancel?: () => void) {
    // The Room screen has closed, or something is over it: no choice to offer.
    if (closed || covered || !sheet.hidden || arcade.inGame()) return cancel?.();
    // Opening closes any popup already there, which cancels its trip so it doesn't stay stuck at the machine.
    let popCancel = cancel;
    const choose = (d: DrinkKind) => () => ((popCancel = undefined), popup.close(), pick(d));
    const content = h(
      "div",
      { class: "drink-choice" },
      h("button", { class: "btn refill-same", onclick: choose(same) }, `Refill ${drinkInfo[same].label}`),
      ...drinkGroups.flatMap(([group, ds]) => [
        h("span", { class: "drink-group", "aria-hidden": "true" }, group),
        ...ds.map((d) => h("button", { class: "btn small", "aria-label": `${drinkName(d)}, ${group.toLowerCase()}`, onclick: choose(d) }, drinkName(d))),
      ]),
    );
    const popup: Popup = popups.bubble({ target: thing("refill"), side: "right", label: "Choose drink", content, onclose: () => (stopAutoRefill(), popCancel?.()) });
    for (const ev of ["pointerdown", "pointermove", "keydown", "wheel"]) popup.el.addEventListener(ev, () => autoRefill && armAutoRefill(autoRefill.pick));
    armAutoRefill(choose(same));
  }
  /** "Start a Break here", in a bubble by the thing; the Arcade's also has the high scores. */
  function offerBreak(t: Thing, start: () => void) {
    const content = h(
      "div",
      { class: "popup-list" },
      h("button", { class: "btn small", onclick: () => (popup.close(), start()) }, "Start a Break here"),
      t.id === "arcade" ? arcadeScores() : null,
    );
    const popup: Popup = popups.bubble({ target: thing(t.id), label: t.label, content });
    phased = { popup, phase: "none" };
  }
  /** The popups that are chunks of their own, fetched when first needed. Using something else calls off the walk to one. */
  const errands = createErrands({ view: () => onScreen, walking: (uid) => scene.walking(uid), walkTo: (spot) => client.walkTo(roomId, spot) });
  const garden = errands.lazy("The Garden didn't load:", () =>
    import("./garden/ui").then((m) => (errand) =>
      m.gardenUi({ roomId, popups, view: () => onScreen, errand, target: thing, hear: (s, pitch) => !closed && hear(s, me.uid, false, false, pitch), mailbox: () => letters.with((l) => l.mailbox()), decorate: () => useDecor() })));
  const useGarden = (t: Thing) => garden.use((g) => g.use(t));
  const letters = errands.lazy("Letters didn't load:", () =>
    import("./garden/letters-ui").then((m) => () => m.lettersUi({ roomId, popups, view: () => onScreen, scene: scene.el })));
  /** Letters the Inbox card has opened for: only a new one opens it again. */
  const mail = new Set<string>();
  // The line at the Pond is its own chunk too, fetched when I first fish.
  let angler: import("./garden/fishing-ui").FishingUi | undefined;
  let anglerAsked = false;
  function fishingUp() {
    const mine = view?.members.find((m) => m.isMe);
    if (angler) return angler.update();
    if (anglerAsked || mine?.activity !== "fish") return;
    anglerAsked = true;
    void import("./garden/fishing-ui").then(
      (m) => {
        if (closed) return;
        angler = m.fishingUi({ roomId, stage, view: () => view, walking: (uid) => scene.walking(uid), shown: () => scene.shown(), hear: (s) => hear(s, me.uid), dropTap: () => taps.drop(), mounted: crowd, changed: refresh });
        angler.update();
      },
      (e) => (console.warn("Fishing didn't load:", e), (anglerAsked = false)),
    );
  }
  const cooking = errands.lazy("Cooking didn't load:", () =>
    import("./garden/cooking-ui").then((m) => (errand) => m.cookingUi({ roomId, popups, view: () => onScreen, errand, hear: (s) => !closed && hear(s, me.uid) })));
  const useCampfire = () => cooking.use((c) => c.use());
  // The Collection's book and its celebrations.
  const collection = errands.lazy("The Collection didn't load:", () =>
    import("./collection-ui").then((m) => (errand) => m.collectionUi({ roomId, popups, stage, view: () => onScreen, errand, hear: (s) => !closed && hear(s, me.uid) })));
  const gamesTable = errands.lazy("The Games table didn't load:", () =>
    import("./table/ui").then((m) => (errand) =>
      m.tableUi({ roomId, popups, view: () => onScreen, errand, hear: (s) => !closed && hear(s, me.uid), table: () => scene.el.querySelector<HTMLElement>('[data-thing="table"]') })));
  const useTable = () => gamesTable.use((t) => t.use());
  /** The tome, opened for the menu's "Try it out": walks there like a tap, but is no tap for the secret. */
  function openTome() {
    garden.cancel();
    cooking.cancel();
    decorating.cancel();
    const at = Date.now();
    collection.use((c) => c.use(at, 0));
  }
  /** What waits until I am in the Garden: the Merchant's trail, or a word about the festival. */
  let inGarden: (() => void) | undefined;
  const tryThing: Record<string, ThingId> = { garden: "door", farm: "farm-gate", fishing: "pond", cooking: "campfire", letters: "mailbox", merchant: "merchant", festivals: "festival", "games-table": "table" };
  /** The menu's "Try it out": walks to it and uses it, as a tap would, offering a Break first where it needs one. */
  function tryOut(id: string) {
    const game = ({ tower: "tower", hop: "hop", pool: "pool", football: "flick" } as const)[id as "tower"];
    const use = (t: ThingId) => {
      trying = true;
      try {
        things.use(t);
      } finally {
        trying = false;
      }
    };
    inGarden = undefined;
    if (game) return (list.want(game), use("arcade"));
    if (id === "collection") return openTome();
    const t = tryThing[id];
    if (!t) return;
    const away = (id === "merchant" && !view?.merchant.here) || (id === "festivals" && !view?.festival);
    if (!away) return use(t);
    // Nothing to walk up to: go to the Garden, and say there when it comes.
    use("door");
    inGarden = id === "merchant" ? () => use("merchant") : () => void popups.modal({ title: "Festivals", content: h("p", {}, noFestival) });
  }
  /** The tome's secret: my triple tap. It starts the show when it is the one that completes the group (party-start.ts). */
  function startParty() {
    if (view?.theme === "court") return void client.invokeCourt(roomId).catch((e) => console.warn("Ritual failed:", e));
    if (!view || partyWaiting(view.party, client.now())) return;
    const finishes = partyFinishes(partyAsk[view.theme], view.party?.taps, me.uid, client.now());
    client.tapParty(roomId, finishes).catch((e) => console.warn("No party:", e));
  }
  let partyAt = 0;
  /** Plays a show someone just set off, and lights the tome while others are still needed. A tap's time shifts a little once the server has answered, which isn't another show. */
  function joinParty(v: RoomView, now: number) {
    const focusing = v.members.find((m) => m.isMe)?.timer.phase === "focus";
    // Doom Castle's scene plays its own (incursion.ts): here only the tome glows, for whoever hasn't tapped yet.
    if (v.theme === "court") return scene.tomeCalls(!focusing && !!v.ritual && v.ritual.started == null && v.ritual.first !== me.uid && now - v.ritual.at <= RITUAL_WINDOW);
    const ask = partyAsk[v.theme];
    scene.tomeCalls(!focusing && partyCalls(ask, v.party?.taps, me.uid, now));
    const start = partyStart(ask, v.party?.taps);
    if (!start || Math.abs(start.at - partyAt) < PARTY_WAIT / 2) return;
    partyAt = start.at;
    if (now - start.at > PARTY_LATE || focusing || scene.shown() !== "room") return;
    scene.party();
    hear(partySounds[v.theme], start.by);
  }
  /** This many taps on the tome, each within `TAP_GAP` ms of the last, are one triple tap (party.ts). */
  const SECRET = 3, TAP_GAP = 400;
  /** After the third tap, further ones are the same burst running on, so they don't open the book, until this long a pause (ms). */
  const BURST_END = 1500;
  let bookTaps = 0, tapped = -Infinity, ignoreUntil = -Infinity;
  function useBook() {
    const at = Date.now();
    if (at < ignoreUntil) return void (ignoreUntil = at + BURST_END);
    bookTaps = at - tapped < TAP_GAP ? bookTaps + 1 : 1;
    tapped = at;
    if (bookTaps === SECRET) return (bookTaps = 0), (ignoreUntil = at + BURST_END), startParty();
    if (bookTaps > 1) scene.stirTome();
    collection.use((c) => c.use(at, TAP_GAP));
  }
  const decorating = errands.lazy("Decorating didn't load:", () =>
    import("./decor-ui").then((m) => (errand) =>
      m.decorUi({ roomId, popups, view: () => onScreen, errand, shown: () => scene.shown(), desk: () => thing("desk"), scene: scene.el, cards, pick: (id) => things.place(id) })));
  const useDecor = (place?: string) => decorating.use((d) => d.use(place));
  /** First finds waiting for the card, and every kind already celebrated or put there since the Room opened. */
  let finds: NewFind[] = [];
  let findsDone: Set<string> | undefined;
  /** Something has joined the card that it hasn't been opened for yet. */
  let findsNew = false;
  /** Who found each, the card's way: redrawn once a departed finder's name is in. */
  const finder = namer(() => view, () => {
    if (inboxKey === null) return;
    inboxKey = "";
    showInbox();
  });
  /** Celebrates what is found before my eyes, and keeps the rest for the card. */
  function newInCollection(v: RoomView, now: number) {
    // Finds wait behind the end card, and are sorted once it goes.
    if (endPlaceNow().first) return;
    const mine = v.members.find((m) => m.isMe);
    const covered = !sheet.hidden || arcade.inGame();
    const present = !covered && (!document.hidden || !!pip) && mine?.presence === "online";
    // One still on its way to the server may yet be refused.
    const news = v.newFinds.filter((f) => !client.findPending(roomId, f.kind));
    const { celebrate, waiting } = sortFinds(news.filter((f) => !findsDone?.has(f.kind)), { now, present, first: !findsDone });
    findsDone ??= new Set();
    // The card's own stay until dismissed, as Actions do.
    const carded = new Set(finds.map((f) => f.kind));
    finds = [...news.filter((f) => carded.has(f.kind)), ...waiting];
    for (const f of [...celebrate, ...waiting]) findsDone.add(f.kind);
    if (celebrate.length) {
      for (const f of celebrate) hear("find", f.by);
      collection.with((c) => c.celebrate(celebrate));
      client.seenFinds(roomId, celebrate.map((f) => f.kind)).catch((e) => console.warn("Find not marked seen:", e));
    }
    findsNew ||= waiting.length > 0;
    // The card doesn't open for a find during my Focus, or over a game or the sheet: it opens after.
    if (findsNew && finds.length && !covered && mine?.timer.phase !== "focus") ((findsNew = false), showInbox());
    else if (inboxKey !== null) showInbox();
  }
  const things = thingUser({
    roomId,
    view: () => view,
    scene: () => scene.shown(),
    offer: offerBreak,
    refill: { mug: refillMug, bottle: refillBottle },
    radio: popRadio,
    arcade: openArcade,
    kick: () => scene.kick(),
    couch: popCouch,
    garden: useGarden,
    book: useBook,
    table: useTable,
    decorate: useDecor,
    fish: () => angler?.focus(),
    cook: useCampfire,
    onuse: () => (trying || (list.forget(), (inGarden = undefined)), taps.cancel(), errands.cancel()),
  });
  // A tap on the floor uses a thing near it, else walks my Character there. One on a popup's backdrop never reaches the scene.
  const taps = floorTaps(scene.el, {
    // A tap on the floor also calls off a Plot I was still walking to.
    tap: (at, k) => {
      errands.cancel();
      return things.tap(at, k);
    },
  });
  const sceneBox = h("div", { class: "scene-box" }, scene.el);
  /** Dev Effects viewer: held effects laid over the view the scene draws. */
  let devHolds: ((v: RoomView) => RoomView) | undefined;
  if (import.meta.env.DEV && new URLSearchParams(location.search).has("edit"))
    void Promise.all([import("./layout-editor"), import("./effects-viewer"), import("./effect-holds"), import("./style-dev"), import("./world-controls"), import("./layout-registry")]).then(([ed, fx, holds, style, world, registry]) => {
      // Each dev section holds its own values; both lie over the view here.
      let effects = {}, held = {};
      const lay = () => ((devHolds = (v) => holds.applyHolds(v, { ...effects, ...held })), refresh());
      registry.registerSection("World", () => world.worldSection((hs) => ((held = hs), lay()), () => view?.members ?? []));
      return ed.attachEditor(
        scene.el,
        h(
          "div",
          {},
          style.styleSection(),
          fx.effectsSection({
            scene,
            view: () => view ?? undefined,
            now: client.now,
            hold: (hs) => ((effects = hs), lay()),
          }),
        ),
        scene.show,
      );
    });
  const strip = createStrip(
    stripEl,
    select,
    (m) => timerText(m.timer),
    (away) => void client.setManualAway(roomId, away).catch((e) => console.warn("Away not saved:", e)),
    () => openInvite("strip"),
    () => openSheet("me"),
  );
  // Zoom steps away from the fitted scale; zoomed in, the Room scrolls inside its own box.
  let zoom = Math.min(ZOOM_MAX, Number(store.get(ZOOM_KEY)) || 0);
  // Pinch or Ctrl+wheel zooms; a plain wheel zooms too while the Room isn't scrolling. Reset shows only when zoomed.
  const zoomReset = h("button", { class: "btn small icon-only", "aria-label": "Reset zoom", title: "Reset zoom", hidden: true, onclick: () => setZoom(0) }, svg(icons.resetZoom));
  // Floating eighth-note chip shown while subscribed to a Spotify Jam (#181); clicking reopens Jams.
  const jamChip = h(
    "button",
    { type: "button", class: "btn small jam-chip", "aria-label": "Spotify Jam active — reopen Jams", title: "In Spotify Jam (click to switch or leave)", hidden: true, onclick: () => popRadio(true) },
    h("span", { class: "jam-note", "aria-hidden": "true" }, svg(icons.notes)),
  );
  const syncJamChip = () => {
    const on = !!sounds.activeJam();
    jamChip.hidden = !on;
    scene.el.querySelector('[data-thing="radio"]')?.classList.toggle("spotify-on", on);
  };
  const showMedia = mediaKeys({
    play: () => sounds.play(),
    pause: () => sounds.pause(),
    // On a Radio Break this changes the Room's track for everyone, as "Next track" in the popup does.
    step: (by) => {
      const mine = view?.members.find((m) => m.isMe);
      const shared = mine && radioFor(mine, view!.radio);
      const next = ((shared?.track ?? sounds.track()) + by + tracks.length) % tracks.length;
      sounds.play(next);
      if (shared) client.setRadio(roomId, next).catch((e) => console.warn("Radio:", e));
    },
  });
  const syncMedia = () => showMedia(sounds.activeJam() ? null : { title: trackLabel(sounds.track()), playing: sounds.playing() });
  const offJamSound = sounds.onChange(() => (screen.isConnected ? (syncJamChip(), syncMedia()) : offJamSound()));
  const setZoom = (z: number) => {
    zoom = Math.min(ZOOM_MAX, z);
    fit();
    store.set(ZOOM_KEY, String(zoom));
  };
  // "Join X's Break" offers float over the top of the stage.
  const banner = h("div", { class: "break-banner", role: "group", "aria-label": "Break invitations" });
  let bannerKey = "";
  /** A new Break invitation not yet brought into view. */
  let bannerUnseen = false;
  // A seat saved for me at a game's table (seats.ts). It takes the Break offers' place.
  const seatView = seatCardsView({ sit: (card) => void sitDown(card), no: notNow });
  const seatEl = seatView.el;
  /** Tells a screen reader of a new card, once. */
  const seatSays = h("div", { class: "sr-only", role: "status" });
  /** What I've answered, kept on this device so a reload doesn't ask again; read each time, as another tab may answer. */
  const SEATS_KEY = `mitsein:seats:${me.uid}:${roomId}`;
  let answered = "{}";
  const answers = (): Answers => {
    try {
      return JSON.parse((answered = store.get(SEATS_KEY) ?? answered));
    } catch {
      return {};
    }
  };
  const remember = (next: Answers) => {
    const raw = JSON.stringify(next);
    if (raw !== answered) store.set(SEATS_KEY, (answered = raw));
  };
  /** Focus goes on to the tabs as a card with it goes. */
  const leaveCard = () => seatEl.contains(seatEl.ownerDocument.activeElement) && tabButtons.find((b) => b.dataset.tab === tab)?.focus();
  function notNow(card: SeatCard) {
    const { answers: next, tell } = decline(answers(), card);
    remember(next);
    for (const uid of tell) sayNotNow(client, roomId, me.uid, uid, card.by[uid]).catch((e) => console.warn("Not now not sent:", e));
    leaveCard();
    refresh();
  }
  /** Into their Break if I'm not on one (never changing one I am on), to the Arcade, and into the game. */
  async function sitDown(card: SeatCard) {
    const mine = view?.members.find((m) => m.isMe);
    if (!view || !mine || mine.timer.phase === "focus") return;
    remember(sitAnswer(answers(), card));
    leaveCard();
    refresh();
    try {
      if (mine.timer.phase === "break") await client.setBreakActivity(roomId, card.game);
      else await takeBreak(client, roomId, view.members, card);
      if (closed) return;
      arcade.games.tower.close();
      arcade.games[card.game].sit();
      refresh();
    } catch (e) {
      console.warn("Not seated:", e);
      remember(Object.fromEntries(Object.entries(answers()).filter(([k]) => !card.keys.includes(k))));
    }
  }
  // The bar under a game (game-bar.ts), moved into whichever game screen is up. Its Chat is the Chat tab's own panel, lent.
  const sendsTo = () => (view ? barTargets(view.members, arcade.current(), target(view)) : []);
  const bar = gameBar({
    send: (kind) => {
      const to = sendsTo();
      Promise.all(to.map((m) => client.sendAction(roomId, m.uid, kind))).then(
        () => bar.say(`Sent to ${nameList(to.map((m) => m.name))}`, kind),
        (e) => (console.warn("Not sent:", e), bar.say("That didn't send. Please try again.")),
      );
    },
    chat: (open) => {
      if (open) bar.holder.replaceChildren(chat.el);
      else if (tab === "chat") panel.replaceChildren(chat.el);
      else bar.holder.replaceChildren();
      if (view) chat.update(view);
    },
  });
  function drawBar() {
    const game = stage.querySelector(".game-frame");
    if (!game || !phone()) bar.closeChat();
    if (!game || !view) return void (bar.hush(), bar.el.remove());
    if (bar.el.parentElement !== game) (bar.hush(), game.append(bar.el));
    bar.update({ time: barTime(view.members.find((m) => m.isMe)?.timer), to: sendsTo().map((m) => m.name), alone: view.members.length < 2, running: arcade.running() });
  }
  // After the game that opened or closed has settled.
  stage.addEventListener(GAME_SCREEN, () => queueMicrotask(() => !closed && drawBar()));
  /** Starts my Focus, or joins one that began under a minute ago: two people pressing Start share it. */
  async function beginFocus() {
    const host = view && startToShare(view.members, client.now());
    if (host) {
      try {
        return await client.joinFocus(roomId, host);
      } catch {}
    }
    await client.startFocus(roomId, noEndOn());
  }
  /** The start of a Focus of mine that crossed another on its way, and so was moved to it. */
  let crossed: number | undefined;
  function shareCrossed(v: RoomView, now: number) {
    const host = crossedStart(v.members, now), since = v.members.find((m) => m.isMe)?.focusSince;
    if (!host || crossed === since) return;
    crossed = since;
    client.joinFocus(roomId, host).catch((e) => console.warn("Focus not shared:", e));
  }
  // The next round (rounds.ts): my Break is over, or a friend has started a Focus. In the seat cards' place, after them.
  const ROUNDS_KEY = `mitsein:rounds:${me.uid}:${roomId}`;
  const roundAnswers = (): string[] => {
    try {
      const v = JSON.parse(store.get(ROUNDS_KEY) ?? "[]");
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  };
  /** Answers given where storage is blocked. */
  let roundsHere: string[] = [];
  function answerRound(card: RoundCard) {
    roundsHere = [...new Set([...roundAnswers(), ...roundsHere, ...card.ids])].slice(-20);
    store.set(ROUNDS_KEY, JSON.stringify(roundsHere));
    if (rounds.el.contains(rounds.el.ownerDocument.activeElement)) tabButtons.find((b) => b.dataset.tab === tab)?.focus();
  }
  const rounds = roundCardView({
    yes: (card) => {
      const go = card.host ? client.joinFocus(roomId, card.host) : beginFocus();
      go.then(
        () => {
          answerRound(card);
          // The match screens stay for a Break that ran out, but not for a Focus I chose.
          arcade.close();
          refresh();
        },
        (e) => console.warn("Focus not started:", e),
      );
    },
    no: (card) => (answerRound(card), refresh()),
    custom: () => {
      setFold(false);
      selectTab("timer");
      timer.lengths();
    },
  });
  /** Draws it. A Break to join is offered at the foot of the scene, so the two can both be up. */
  function drawRound(card: RoundCard | undefined, home: Element) {
    if (rounds.update(card)) {
      seatSays.replaceChildren(h("p", {}, card!.text));
      if (!card!.host) notifier.system(card!.text);
    }
    if (rounds.el.parentElement !== home) home.insertBefore(rounds.el, home === cards ? banner : home.querySelector(":scope > .game-body"));
  }
  /** My Character is on its way somewhere I can see. */
  const walkingHome = () => (!document.hidden || !!pip) && scene.walking(me.uid);
  /** The seat card or the next round's, and the Break offers, in the order card-order.ts gives them. */
  function drawOffers(v: RoomView) {
    const next = offerCards({
      members: v.members,
      seat: seatOf,
      following,
      playing: arcade.playing(),
      inGame: arcade.inGame(),
      walking: walkingHome(),
      looking: notifier.looking(),
      endFirst: endPlaceNow().first,
      answers: answers(),
      raw: state?.room?.timers?.[me.uid],
      now: client.now(),
      answeredRounds: [...roundAnswers(), ...roundsHere],
      noEnd: noEndOn(),
      invitations: v.invitations,
    });
    remember(next.answers);
    for (const card of next.fresh) {
      hear("join", card.from[0], false, true);
      notifier.notify(card.text, loadAlertPrefs().invite);
    }
    if (next.fresh.length) seatSays.replaceChildren(h("p", {}, next.fresh.map((c) => c.text).join(" ")));
    seatView.update(next.seats);
    // Over the scene, or under a game screen's header, where it covers nothing.
    const frame = stage.querySelector(".game-frame");
    const home = frame ?? cards;
    if (seatEl.parentElement !== home) home.insertBefore(seatEl, frame ? frame.querySelector(".game-body") : rounds.el.parentElement === cards ? rounds.el : banner);
    drawRound(next.round, home);
    const offers = next.breaks;
    const inv = JSON.stringify(offers.map((i) => i.host));
    if (inv !== bannerKey) {
      bannerKey = inv;
      banner.replaceChildren(...offers.map((i) => h("button", { class: "btn primary", onclick: () => void client.joinBreak(roomId, i.host) }, `Join ${i.hostName}'s Break`)));
      bannerUnseen = !!offers.length;
    }
    banner.hidden = !next.breaksShown;
    // The drawer under the Room scrolls: a new invitation may be above where I am. Focus stays.
    if (bannerUnseen && !banner.hidden && banner.getClientRects().length) {
      bannerUnseen = false;
      if (shape !== "wide") banner.scrollIntoView({ block: "nearest" });
    }
  }
  // My Focus: the sign over the Room while it runs, and the card at its end, ahead of everything else in that place.
  const sign = focusSignView();
  const endings = focusEnd(me.uid, store, `mitsein:focus:${me.uid}:${roomId}`);
  let ending: EndState = { pending: false };
  /** Where the end card stands among what else asks for an answer (card-order.ts). */
  const endPlaceNow = () =>
    endPlace({ pending: ending.pending, gameScreen: !!stage.querySelector(".game-frame"), inboxOpen: !!inboxPop, focusing: view?.members.find((m) => m.isMe)?.timer.phase === "focus" });
  /** An Inbox card was due while the end card held its place. */
  let inboxHeld = false;
  const endCard = endCardView({
    close: () => {
      if (endCard.el.contains(endCard.el.ownerDocument.activeElement)) tabButtons.find((b) => b.dataset.tab === tab)?.focus();
      endings.close();
      ending = { pending: false };
      refresh();
    },
    longer: () => client.addBreakTime(roomId, view?.members.find((m) => m.isMe)?.activity ?? "couch", 10),
  });
  const endSays = h("div", { class: "sr-only", role: "status" });
  const wake = wakeKeeper();
  /** The writes the screen makes by itself. */
  const upkeep = roomUpkeep(client, roomId);
  const music = playButton(), sound = soundButton();
  stage.append(h("div", { class: "scene-scroll" }, sceneBox));
  /** Everything that asks for an answer: over the Room on a wide screen, else in the drawer under it. */
  const cards = h("div", { class: "cards" }, endCard.el, seatEl, rounds.el, banner);
  // Room · Garden · Farm (#133): in the header on a wide screen, else in a band above the Room that stays put (#132),
  // with the sound buttons, or my Focus sign in their place.
  const band = h("div", { class: "band" });
  const travelButtons = (["room", "garden", "farm"] as const).map((s) =>
    h("button", { type: "button", class: "btn small", "data-scene-to": s, "aria-label": `Go to the ${sceneNames[s]}`, onclick: () => things.toScene(s) }, sceneNames[s]),
  );
  const travel = h("div", { class: "travel", role: "group", "aria-label": "Scenes" }, ...travelButtons);
  const endEarly = h("button", { type: "button", class: "btn end-early", hidden: true, onclick: () => (setFold(false), selectTab("timer"), timer.ask(), panel.scrollIntoView({ block: "nearest" })) }, "End Focus early");
  const drawer = h("div", { class: "drawer" }, endEarly, panel);
  const SIDE_KEY = "mitsein:side-height";
  let sideH = Number(store.get(SIDE_KEY)) || 0;
  function applySideH() {
    if (shape !== "tall" || !sideH) {
      screen.classList.remove("sized");
      screen.style.removeProperty("--side-h");
      return;
    }
    const max = Math.max(140, screen.clientHeight - 130);
    const clamped = Math.max(110, Math.min(max, Math.round(sideH)));
    screen.classList.add("sized");
    screen.style.setProperty("--side-h", `${clamped}px`);
  }
  const grip = h("div", {
    class: "side-grip",
    role: "separator",
    tabIndex: 0,
    "aria-orientation": "horizontal",
    "aria-label": "Resize bottom panel",
    title: "Drag to resize (double-tap to reset)",
    ondblclick: () => ((sideH = 0), store.set(SIDE_KEY, ""), applySideH(), fit()),
    onkeydown: (e: KeyboardEvent) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      const base = sideH || side.getBoundingClientRect().height;
      sideH = base + (e.key === "ArrowUp" ? 24 : -24);
      applySideH();
      store.set(SIDE_KEY, String(Math.round(side.getBoundingClientRect().height)));
      fit();
    },
  });
  let dragging = false, dragY = 0, dragH = 0;
  grip.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || shape !== "tall") return;
    dragging = true;
    dragY = e.clientY;
    dragH = side.getBoundingClientRect().height;
    grip.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  grip.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    sideH = dragH + (dragY - e.clientY);
    applySideH();
    popups.place();
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    store.set(SIDE_KEY, String(Math.round(side.getBoundingClientRect().height)));
    fit();
  };
  grip.addEventListener("pointerup", endDrag);
  grip.addEventListener("pointercancel", endDrag);
  const side = h("aside", { class: "side" }, grip, stripEl, plus, drawer, tabbar);
  const header = h("header", { class: "room-header" }, title, jamChip, zoomReset, help, bell, gear);
  const screen = h(
    "div",
    { class: "room-screen" },
    header,
    sentSays,
    seatSays,
    endSays,
    band,
    stage,
    side,
    sheet,
  );
  root.append(screen);
  let shape: Shape = "wide";
  let arranged = "";
  /** Puts the sign, the sound buttons, the scenes row and the cards where this shape of screen has them. */
  function arrange(short: boolean) {
    const key = `${shape} ${short}`;
    if (key === arranged) return;
    arranged = key;
    const docked = shape !== "wide";
    screen.classList.toggle("docked", docked);
    screen.classList.toggle("sideways", shape === "side");
    screen.classList.toggle("short", short);
    if (!docked) {
      title.after(travel);
      stage.append(sign.el, cards, sound, music);
      return;
    }
    drawer.prepend(cards);
    if (!short) return void band.append(sound, travel, sign.el, music);
    stage.append(sign.el);
    grip.after(travel);
    tabbar.insertBefore(sound, foldButton);
    tabbar.insertBefore(music, foldButton);
  }
  /** The scenes row, and "End Focus early" for a closed panel. */
  function drawDrawer(v: RoomView) {
    const focus = v.members.find((m) => m.isMe)?.timer.phase === "focus";
    travel.hidden = focus;
    endEarly.hidden = !focus;
    for (const b of travelButtons) b.setAttribute("aria-pressed", String(b.dataset.sceneTo === scene.shown()));
  }
  // While typing, the band, the boxes and the cards make way for Chat.
  const typingIn = 'textarea, input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="color"])';
  function checkTyping() {
    const on = shape !== "wide" && matchMedia("(pointer: coarse)").matches && !!screen.ownerDocument.activeElement?.matches(typingIn) && screen.contains(screen.ownerDocument.activeElement);
    screen.classList.toggle("typing", on);
    onViewport();
  }
  // iPhone leaves the page its full height under the keyboard, so the screen is shortened by hand.
  const viewport = window.visualViewport;
  function onViewport() {
    const up = screen.classList.contains("typing") && screen.ownerDocument === document && viewport;
    screen.style.height = up ? `${viewport.height}px` : "";
    if (up) window.scrollTo(0, 0);
  }
  viewport?.addEventListener("resize", onViewport);
  screen.addEventListener("focusin", checkTyping);
  // A moment later, so a tap on Send lands before anything moves.
  screen.addEventListener("focusout", () => setTimeout(() => !closed && checkTyping(), 150));
  // The panel folds away (panel-fold.ts).
  const FOLD_KEY = "mitsein:panel-folded";
  const fold = panelFold({ saved: store.get(FOLD_KEY) === "1", save: (on) => store.set(FOLD_KEY, on ? "1" : "") });
  const phone = () => (stage.ownerDocument.defaultView?.innerWidth ?? innerWidth) < 600;
  function drawFold() {
    const on = fold.folded();
    screen.classList.toggle("folded", on);
    screen.classList.toggle("steady", fold.steady());
    foldButton.setAttribute("aria-expanded", String(!on));
    foldButton.setAttribute("aria-label", on ? "Show the panel" : "Hide the panel");
    foldButton.title = on ? "Show the panel" : "Hide the panel";
  }
  const setFold = (on: boolean) => (fold.set(on), drawFold());
  const toggleFold = () => (fold.toggle(), drawFold());
  /** Something on the Room wants the space: a popup, or the line at the Pond. */
  function crowd() {
    fold.crowd({ wide: shape === "wide", sendMenu: !!sendPop, fishing: !!screen.querySelector(":scope > .fishing-panel") });
    drawFold();
  }
  /** A tab opens its panel; on a phone, the open one's tab closes it. */
  function pressTab(t: Tab) {
    const show = fold.press(t === tab, shape === "wide");
    drawFold();
    if (show) selectTab(t);
  }
  drawFold();
  /** Where popups open when the Room stays put: under it, or in the column beside it. */
  function dock() {
    if (shape === "wide") return null;
    const s = screen.getBoundingClientRect(), r = stage.getBoundingClientRect();
    return shape === "side" ? new DOMRect(r.right, s.top, s.right - r.right, s.height) : new DOMRect(s.left, r.bottom, s.width, s.bottom - r.bottom);
  }
  const popups = createPopups(screen, { scene: scene.el, area: stage, quiet: cards, dock, onopen: (open) => (fold.popup(open), crowd()), home: () => tabButtons.find((b) => b.dataset.tab === tab) ?? gear });

  // The first-time welcome and the walkthroughs: only they know when one is due (src/tour.ts).
  const tour = createTour({
    uid: me.uid,
    popups,
    storage: { get: store.get, set: store.set },
    joinedAt: () => state?.room?.members?.[me.uid]?.joinedAt,
    now: client.now,
    calm: () =>
      tourCalm({ endFirst: endPlaceNow().first, popup: popups.busy(), sheet: !sheet.hidden, inGame: arcade.inGame(), gameScreen: !!stage.querySelector(".game-frame"), fishing: !!(stage.querySelector(".fishing-panel") ?? screen.querySelector(":scope > .fishing-panel")) }),
    here: () => {
      const m = view?.members.find((x) => x.isMe);
      return view && m && { scene: scene.shown(), phase: m.timer.phase, activity: m.timer.phase === "break" ? m.activity : undefined, others: view.members.length - 1, merchant: view.merchant.here, festival: !!view.festival, found: Object.keys(view.found).length > 0 };
    },
    alone: () => !view?.members.some((m) => !m.isMe),
    look: () => {
      const others = view?.members.filter((m) => !m.isMe) ?? [];
      if (!isDefault(view?.members.find((m) => m.isMe)?.character)) return;
      return {
        character: firstLook(others.map((m) => ({ base: m.character?.base ?? "cat", tint: m.character?.tint }))),
        others: others.map((m) => ({ name: m.name, base: m.character?.base ?? "cat" })),
        wear: (c) => void client.setCharacter(c).catch((e) => console.warn("Look not saved:", e)),
      };
    },
    target: (id) =>
      pointAt(scene.el, scene.shown(), { "tab-timer": tabButtons[1], "tab-send": tabButtons[0], strip: stripEl, music, help, bell, gear }, id),
    closed: () => closed,
    tryIt: (id) => tryOut(id),
  });

  function selectTab(t: Tab) {
    tab = t;
    store.set(TAB_KEY, t);
    for (const b of tabButtons) b.setAttribute("aria-selected", String(b.dataset.tab === t));
    panel.setAttribute("aria-labelledby", `tab-${t}`);
    panel.replaceChildren(panels[t].el);
    refresh(); // the Chat panel marks a chat read once it shows
  }
  selectTab(tab);
  const scroller = stage.querySelector(".scene-scroll") as HTMLElement;
  stage.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey && scroller.scrollHeight > scroller.clientHeight + 1) return;
      if (!e.ctrlKey && scroller.scrollWidth > scroller.clientWidth + 1) return;
      e.preventDefault();
      setZoom(Math.max(-3, zoom + (e.deltaY < 0 ? 1 : -1)));
    },
    { passive: false },
  );
  let pinch = 0;
  const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  stage.addEventListener("touchstart", (e) => e.touches.length === 2 && (pinch = dist(e.touches)), { passive: true });
  stage.addEventListener(
    "touchmove",
    (e) => {
      if (e.touches.length !== 2 || !pinch) return;
      const d = dist(e.touches);
      if (Math.abs(d - pinch) < 40) return;
      setZoom(Math.max(-3, zoom + (d > pinch ? 1 : -1)));
      pinch = d;
    },
    { passive: true },
  );
  stage.addEventListener("touchend", () => (pinch = 0), { passive: true });

  /** The Room's scale where it stays put: from the screen's width, or its height on a phone on its side. */
  let roomK = 1;
  /** The window's width when the shape was last picked. */
  let shapedAt = 0;
  function shapeScreen() {
    const win = screen.ownerDocument.defaultView ?? window;
    const next = shapeWhile(win, screen.classList.contains("typing"), { shape, width: shapedAt }), changed = next !== shape;
    shape = next;
    shapedAt = win.innerWidth;
    // The keyboard shortens the screen; the Room and the layout stay as they were.
    if (screen.classList.contains("typing") && !changed) return;
    const w = screen.clientWidth, height = screen.clientHeight;
    arrange(shape === "tall" && height < SHORT);
    // On an unusually square screen the drawer keeps 200px.
    roomK = shape === "side" ? Math.min(height / ROOM_H, (w - 260) / ROOM_W) : fitScale(w, height - 200);
    screen.style.setProperty("--room-w", `${ROOM_W * roomK}px`);
    screen.style.setProperty("--room-h", `${ROOM_H * roomK}px`);
    applySideH();
    if (changed) crowd();
  }
  const fit = () => {
    shapeScreen();
    // Put, the Room keeps its scale however little of it shows.
    const base = shape === "wide" ? fitScale(stage.clientWidth, stage.clientHeight) : roomK;
    // Never below 1x, even when a saved zoom out came from a bigger screen.
    const k = Math.max(1, base + zoom);
    zoomReset.hidden = zoom === 0;
    sceneBox.style.setProperty("--scene-w", `${ROOM_W * k}px`);
    sceneBox.style.setProperty("--scene-h", `${ROOM_H * k}px`);
    scene.el.style.transform = `scale(${k})`;
    popups.place();
  };
  const ro = new ResizeObserver(fit);
  ro.observe(screen);
  ro.observe(stage);
  fit();

  /** The view the opt-in Room alerts last compared against. */
  let alertView: RoomView | null = null;
  function refresh() {
    if (!state) return;
    const now = client.now();
    view = roomView(state, me.uid, now);
    for (const text of roomAlerts(alertView, view, loadAlertPrefs(), now)) notifier.notify(text);
    alertView = view;
    const sel = target(view);
    title.textContent = view.name;
    listen(view, now);
    const mine = view.members.find((m) => m.isMe);
    // `where` says so as soon as the walk begins: the Garden has to be on screen.
    if (inGarden && mine?.where.scene === "garden" && scene.shown() === "garden" && !scene.walking(me.uid)) {
      const then = inGarden;
      inGarden = undefined;
      then();
    }
    if (phased && mine?.timer.phase !== phased.phase) (phased.popup.close(), (phased = undefined));
    sounds.focus(mine?.timer.phase === "focus");
    sounds.rest(mine?.timer.phase === "break");
    sounds.radio(mine ? radioFor(mine, view.radio) : null);
    syncMedia();
    music.sync();
    sound.sync();
    let shown = devHolds ? devHolds(view) : view;
    if (import.meta.env.DEV) shown = angler?.overlay(shown) ?? shown;
    onScreen = shown;
    // So "Go to" and taps near it know a Merchant or festival `?edit` holds.
    if (import.meta.env.DEV) (view.merchant = shown.merchant), (view.festival = shown.festival);
    scene.update(shown, sel, now);
    shareCrossed(view, now);
    const mineNow = view.members.find((m) => m.isMe);
    ending = state.room ? endings.see({ view, room: state.room, now, walking: walkingHome() }) : { pending: false };
    sign.update(signOf(view.members));
    endCard.update(endPlaceNow().shown ? ending.card : undefined);
    if (ending.fresh && ending.card) {
      endSays.replaceChildren(h("p", {}, [ending.card.sentence, ending.card.grew].join(" ")));
      notifier.system(`Your Focus is done. ${ending.card.sentence}`);
    }
    notifier.setTitle(tabTitle(view.name, mineNow?.timer, ending.pending));
    wake.want(mineNow?.timer.phase === "focus" && awakeOn() && canWake());
    if (inboxHeld && endPlaceNow().inboxDue) ((inboxHeld = false), showInbox());
    if (mine) ambience(scene.shown(), shown);
    else sounds.ambience();
    strip.update(view, sel, now);
    drawInvite(view);
    arcade.update(view);
    if (following) followUp(view);
    for (const p of [...Object.values(panels), settings, roomSet]) p.update(view);
    drawDrawer(view);
    if (sendPop) (sendPop.panel.update(view), popups.place());
    drawBell();
    garden.ui?.update();
    cooking.ui?.update();
    if (shown.letters.length || letters.ui) letters.with((l) => l.update());
    const news = view.letters.filter((l) => l.inbox && !mail.has(l.id));
    // In a Focus nothing asks for attention: it waits for the Focus to end. A card already open just takes it in.
    if (news.length && (mine?.timer.phase !== "focus" || inboxKey !== null)) (news.forEach((l) => mail.add(l.id)), showInbox());
    collection.ui?.update();
    gamesTable.ui?.update();
    decorating.ui?.update();
    fishingUp();
    joinParty(view, now);
    newInCollection(view, now);
    void upkeep.see(state, view);
    // A bubble follows a Character that has moved.
    popups.place();
    tour.see();
    syncJamChip();
    // A game screen closes when I pick another Activity or start a timer.
    const playing = mine?.timer.phase === "break" ? mine.activity : undefined;
    // My Break ran out and I've sent my Character nowhere: a match on screen, or the Tower, stays.
    arcade.settle(playing, mine?.timer.phase === "none" && !mine.place);
    const pop = list.see(playing, scene.walking(me.uid));
    if (pop) popArcade(pop.game);
    // Last, once the game screens above are as they'll stay.
    drawOffers(view);
    drawBar();
  }
  const tick = setInterval(refresh, 1000);
  // When my walk ends, what waits for it (the Arcade's list, the fishing line) shows at once, not at the next second.
  const offWalk = onWalkEnd((uid) => uid === me.uid && !closed && refresh());
  // The Garden's drawing, fetched once nothing else is going on, so that going out doesn't wait for it.
  (window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 2000)))(() => !closed && scene.preload());

  // Events already here when the Room opens are history; later ones animate.
  let seen: Set<string> | null = null;
  const stop = client.subscribe(
    roomId,
    (s) => {
      if (!s.room?.members?.[me.uid]) return opts.gone();
      state = s;
      refresh();
      if (!view) return;
      if (!seen) {
        seen = new Set(view.events.map((e) => e.id));
        // A Kiss or Hug still under way plays from where it is now.
        for (const e of view.events) if (e.type === "physical") scene.physical(e, view, client.now);
        if (view.inbox.length || view.physical.length) showInbox();
        return;
      }
      if (inboxKey !== null) showInbox();
      for (const e of view.events) {
        if (seen.has(e.id)) continue;
        seen.add(e.id);
        if (e.type === "physical") scene.physical(e, view, client.now);
        else scene.fly(e, view);
        if (e.type === "action") hear(e.from !== me.uid && e.to === me.uid ? "actionReceived" : "actionSent", e.from);
        else if (e.type === "reaction") hear("reaction", e.from);
        else if (e.kind === "kiss" || e.kind === "hug") hear(e.kind, e.from); // fills are heard at the machine
        if (e.to === me.uid) {
          if (e.type === "action" && e.kind === "drink-water") scene.queueMotion(me.uid, "bottle");
          const from = view.members.find((m) => m.uid === e.from)?.name ?? "Someone";
          const item = { id: e.id, at: e.at, from: e.from, fromName: from, type: e.type, kind: e.kind, drink: e.type === "physical" ? e.drink : undefined, dish: e.type === "physical" ? e.dish : undefined };
          // Only the dot, and in a Focus not even a word to a screen reader.
          if (e.from !== me.uid && sent.add(item, { focus: view.members.find((m) => m.isMe)?.timer.phase === "focus" })) sentSays.replaceChildren(h("p", {}, sentAnnounce(item)));
          drawBell();
          if (e.from !== me.uid && stage.querySelector(".game-frame")) bar.say(e.type === "physical" ? physicalSentence(from, e.kind, e.drink, e.dish) : `${from} ${e.type === "reaction" ? "reacted" : "sent you this"}`, e.type === "physical" ? undefined : e.kind);
          notifier.notify(e.type === "physical" ? physicalSentence(from, e.kind, e.drink, e.dish) : `${from}: ${actionArt[e.kind]?.label ?? e.kind}`);
        }
      }
    },
    () => opts.gone(),
  );

  // The Inbox card shows on open and follows the Inbox until it empties or is closed.
  let inboxKey: string | null = null;
  let inboxPop: Popup | undefined;
  const inboxBody = h("div", { tabindex: -1, role: "group", "aria-label": "Actions for you" });
  function showInbox() {
    const posted = view?.letters.filter((l) => l.inbox) ?? [];
    const key = JSON.stringify([view?.inbox.map((g) => g.ids), view?.physical, posted.map((l) => [l.id, l.fromName]), finds.map((f) => f.kind)]);
    if (key === inboxKey) return;
    inboxKey = key;
    if (!view || (!view.inbox.length && !view.physical.length && !posted.length && !finds.length)) return inboxPop?.close();
    // Not over the end of a Focus: it opens after.
    if (!endPlaceNow().inboxMayOpen) return void ((inboxHeld = true), (inboxKey = null));
    // Drawn here, they needn't open the card again.
    if (finds.length) findsNew = false;
    const held = inboxBody.contains(inboxBody.ownerDocument.activeElement);
    inboxBody.replaceChildren(
      inboxCard(
        view.inbox,
        view.physical,
        view.members,
        client.now(),
        (ids, k) => client.react(roomId, ids, k).catch((e) => console.warn("Reaction not sent:", e)),
        async () => {
          inboxPop?.close();
          const kinds = finds.map((f) => f.kind);
          finds = [];
          await Promise.all([client.dismissInbox(roomId), client.seenFinds(roomId, kinds)]);
        },
        posted,
        (id) => letters.with((l) => l.read(id)),
        finds,
        finder,
      ),
    );
    // The button just used went with the old content.
    if (held) inboxBody.focus();
    inboxPop ??= popups.modal({ title: "While you were away", quiet: true, content: inboxBody, onclose: () => ((inboxPop = undefined), (inboxKey = null)) });
  }

  // Presence: Online while open; activity keeps it fresh, at most once a minute.
  const presence = client.connect(roomId, matchMedia("(pointer: coarse)").matches ? "phone" : "desktop");
  let lastActive = Date.now();
  const active = () => {
    if ((document.hidden && !pip) || Date.now() - lastActive < ACTIVE_EVERY) return;
    lastActive = Date.now();
    presence.markActive();
  };
  const onVisible = () => {
    if (document.hidden) return;
    lastActive = Date.now();
    presence.markActive();
  };
  const activity = ["pointerdown", "keydown", "pointermove", "wheel"];
  for (const e of activity) addEventListener(e, active, { passive: true });
  document.addEventListener("visibilitychange", onVisible);

  // Pop out: move the whole Room screen into an always-on-top Document
  // Picture-in-Picture window, and back when it closes.
  let pip: Window | null = null;
  async function popOut() {
    if (pip) return pip.focus();
    const w: Window = await (window as any).documentPictureInPicture.requestWindow({ width: 360, height: 600 });
    pip = w;
    for (const sheet of [...document.styleSheets]) {
      try {
        w.document.head.append(Object.assign(w.document.createElement("style"), { textContent: [...sheet.cssRules].map((r) => r.cssText).join("\n") }));
      } catch {
        if (sheet.href) w.document.head.append(Object.assign(w.document.createElement("link"), { rel: "stylesheet", href: sheet.href }));
      }
    }
    w.document.title = document.title;
    const placeholder = h(
      "main",
      { class: "landing" },
      h("div", { class: "frame" }, h("p", {}, "Mitsein is in the mini window."), h("button", { class: "btn", onclick: () => w.close() }, "Bring it back")),
    );
    root.append(placeholder);
    w.document.body.append(screen);
    w.addEventListener("resize", fit);
    notifier.watch(w);
    for (const e of activity) w.addEventListener(e, active, { passive: true });
    w.addEventListener("pagehide", () => {
      pip = null;
      placeholder.remove();
      if (closed) return;
      root.append(screen);
      requestAnimationFrame(fit);
    });
    requestAnimationFrame(fit);
  }

  return () => {
    closed = true;
    calls.stop();
    scene.dispose();
    errands.dispose();
    angler?.dispose();
    popups.dispose();
    pip?.close();
    stop();
    arcade.dispose();
    bar.closeChat();
    offSheet();
    chat.dispose();
    (clearInterval(tick), offWalk(), sounds.stop(), showMedia(null));
    wake.want(false);
    sound.dispose(), music.dispose();
    ro.disconnect();
    viewport?.removeEventListener("resize", onViewport);
    taps.dispose();
    for (const e of activity) removeEventListener(e, active);
    document.removeEventListener("visibilitychange", onVisible);
    notifier.setTitle("Mitsein");
    return presence.disconnect();
  };
}
