// The Room screen. Compact (phones, narrow windows): header, status strip,
// Room, panel, tab bar. Wide (>= 600px): Room in the centre, sidebar with
// the strip and panels. CSS does the switch; this file wires the parts.
import type { User } from "firebase/auth";
import { h, svg } from "./dom";
import { firstLook, isDefault } from "./look";
import { createPopups, type Popup } from "./popup";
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
import { playButton, soundButton } from "./play-button";
import { arcadeLines } from "./arcade-scores";
import { partyAsk, partyCalls, partyFinishes, partyStart, partyWaiting, PARTY_LATE, PARTY_WAIT } from "./party-start";
import { partySounds, timerSound, type SoundId } from "./sound-policy";
import type { Timer } from "./timers";
import { sounds } from "./sounds";
import { actionsPanel, mePanel, sendPanel, timerPanel, type Panel } from "./panels";
import { signOf, tabTitle, timerText } from "./focus-sign";
import { focusEnd, type EndState } from "./focus-end";
import { endCardView, focusSignView } from "./focus-ui";
import { awakeOn, canWake, wakeKeeper } from "./wake-lock";
import { actionArt, gameBadges, icons } from "./assets";
import { chatPanel } from "./chat-panel";
import { towerRoom, type TowerRoom } from "./tower-room";
import { barTargets, barTime, gameBar } from "./game-bar";
import { closeTop, onBack, OVER } from "./back";
import { GAME_SCREEN, openGameFrame, type GameFrame } from "./game-frame";
import { noEndOn, roundCardView } from "./round-cards";
import { crossedStart, roundCard, startToShare, type RoundCard } from "./rounds";
import { sayNotNow, seatCardsView, takeBreak } from "./seat-cards";
import { decline, nameList, seatCards, sitAnswer, waitingAt, type Answers, type SeatCard } from "./seats";
import type { TableGame } from "./team-match";
import { RITUAL_WINDOW, type ReactionKind, type RoomState, type Vessel } from "./room-client";
import { drinkGroups, drinkInfo, drinkName, type DrinkKind } from "./drinks";
import { createScene, fitScale, ROOM_H, ROOM_W } from "./room-scene";
import { atArcade, timersNow } from "./timers";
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
import { onWalkEnd } from "./walk-end";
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
  // Desk Hop plays over the Room stage (declared below), and asks for it as its game screen opens.
  const hopLauncher = createHopLauncher({ roomId, me: me.uid, host: () => (cover(), stage), hear, onLeave: () => leaveGame() });
  // Football (the flicking game) and Pool, from the Arcade's list, the same.
  const flick = createFlickLauncher({ roomId, me: me.uid, host: () => (cover(), stage), hear, onBack: () => leaveGame() });
  const pool = createPoolLauncher({ roomId, me: me.uid, host: () => (cover(), stage), hear, onBack: () => leaveGame() });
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
    actions: actionsPanel(ctx),
    timer,
    chat,
  };
  const settings = mePanel(ctx);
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
    follow.see(them, hopLauncher.liveSeed() ?? them.sittings.hop?.[0] ?? null);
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
    if (step && "joinFocus" in step && inGame()) return;
    if (step && "joinFocus" in step) return done(client.joinFocus(roomId, step.joinFocus));
    if (step && "walk" in step) return done(client.walkTo(roomId, step.walk));
    if (step) return done(client.setBreakActivity(roomId, step.activity));
    // Same Break and Activity: step into their game too. One held at a table past their Break has nothing to follow.
    if (them.timer.phase !== "break") return;
    if (them.activity === "tower") openTower();
    else if (them.activity === "hop" && (hopLauncher.liveSeed() !== null || them.sittings.hop)) hopLauncher.play();
    else if (them.activity === "pool") pool.open();
    else if (them.activity === "flick") flick.open();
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
    if (isFolded()) return setFold(false), selectTab("actions");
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
  // The ⚙ sheet: everything set once (You, Sounds, Character, Room), out of the way of the panels.
  const gear = h("button", { class: "btn small", "aria-label": "Settings", "aria-haspopup": "dialog", onclick: () => openSheet() }, "⚙");
  const help = h("button", { class: "btn small", "aria-label": "How to use Mitsein", title: "How to use Mitsein", "aria-haspopup": "dialog", onclick: () => openGuide() }, "?");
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
  const sheetBody = h("div", { class: "sheet-body" }, settings.el);
  // Escape closes the Wardrobe before the sheet under it, wherever the focus is.
  const sheet = h(
    "div",
    { class: "sheet", role: "dialog", "aria-modal": "true", "aria-label": "Settings", hidden: true, onkeydown: (e: KeyboardEvent) => e.key === "Escape" && (e.preventDefault(), closeTop() || closeSheet()) },
    h("div", { class: "sheet-backdrop", onclick: () => closeSheet() }),
    h(
      "div",
      { class: "sheet-card frame" },
      h("div", { class: "sheet-head" }, h("h2", {}, "Settings"), h("button", { class: "btn small", "aria-label": "Close settings", onclick: () => closeSheet() }, "✕")),
      sheetBody,
    ),
  );
  /** Set once the sheet or a game screen has opened since I last set off for the machine. */
  let covered = false;
  /** The sheet or a game screen is opening: the popup goes, and a walk to the machine or a Plot no longer opens one. */
  function cover() {
    covered = true;
    gardenAsk++;
    garden?.cancel();
    cancelBook();
    cancelCook();
    cancelDecor();
    popups.close();
  }
  let offSheet = () => {};
  function openSheet() {
    cover();
    if (sheet.hidden) offSheet = onBack(closeSheet, OVER.sheet);
    sheet.hidden = false;
    (sheet.querySelector(".sheet-head button") as HTMLElement).focus();
  }
  function closeSheet() {
    if (sheet.hidden) return;
    offSheet();
    sheet.hidden = true;
    gear.focus();
  }
  // The Tower's game screen, while open.
  let tower: { card: TowerRoom; frame: GameFrame } | null = null;
  function closeTower() {
    if (!tower) return;
    tower.card.close();
    tower.frame.close();
    tower = null;
  }
  function openTower() {
    if (tower) return;
    cover();
    const frame = openGameFrame(stage, { title: "Tower", game: "tower", onBack: () => (closeTower(), leaveGame()) });
    const card = towerRoom({ me: me.uid, write: (t) => client.writeTower(roomId, t), addTime: () => client.addBreakTime(roomId, "tower") });
    frame.body.append(card.el);
    tower = { card, frame };
    if (view) (frame.update(view), card.update(view));
    card.el.focus();
  }
  /** Back to Room from a game: I stay at the Arcade but stop counting as that game's player. */
  const leaveGame = () => {
    // With my Break over there's nothing to set: closing the screen is leaving.
    if (view?.members.find((m) => m.isMe)?.timer.phase !== "break") return;
    void client.setBreakActivity(roomId, "arcade").catch((e) => console.warn("Activity not set:", e));
  };
  /** Set when I asked for the Arcade; the list of minigames pops once my Character stops walking there. */
  let arcadeAsked = false;
  /** Set once my Activity shows the Arcade after I asked; leaving it after that drops the ask. */
  let arcadeReached = false;
  /** The Activity I asked from, which is no new pick while the "arcade" write is still landing. */
  let arcadeFrom: import("./timers").BreakActivity | undefined;
  /** "Play minigames": walks me to the Arcade unless I'm there, then pops the list. */
  function openArcade() {
    const mine = view?.members.find((m) => m.isMe);
    if (mine?.timer.phase !== "break") return;
    // Playing already. After a reload my Activity can be a game with no screen open: then I go back to the list.
    if (mine.activity !== "arcade" && atArcade(mine.activity) && (tower || hopLauncher.isOpen() || flick.isOpen() || pool.isOpen())) return;
    arcadeAsked = true;
    arcadeReached = false;
    arcadeFrom = mine.activity;
    if (mine.activity !== "arcade") client.setBreakActivity(roomId, "arcade").catch((e) => ((arcadeAsked = false), console.warn("Activity not set:", e)));
    else refresh();
  }
  const arcadeScores = () =>
    h("div", { class: "arcade-scores", tabindex: -1, "aria-label": "High scores" }, ...arcadeLines(view!.members, view!.tower.best, hopLauncher.best()).map((l) => h("p", {}, l)));
  type ArcadeGame = "tower" | "hop" | "pool" | "flick";
  /** The game the menu's "Try it out" asked for, until the Arcade is reached. */
  let wantGame: ArcadeGame | undefined;
  /** True while "Try it out" is using a thing: that use must not drop the ask it is making. */
  let trying = false;
  const playGame = (game: ArcadeGame) =>
    client
      .setBreakActivity(roomId, game)
      .then(() => (game === "tower" ? openTower() : game === "pool" ? pool.open() : game === "flick" ? flick.open() : hopLauncher.play()))
      .catch((e) => console.warn("Activity not set:", e));
  /** The seat a game has for me; the Tower has none. */
  const seatOf = (game: TableGame) => (game === "pool" ? pool.seat() : game === "flick" ? flick.seat() : "lobby");
  function waitingAtArcade(game: ArcadeGame) {
    const names = game === "tower" ? [] : waitingAt(view!.members, game, seatOf(game)).map((m) => m.name);
    return names.length ? h("small", { class: "arcade-waiting" }, `${nameList(names)} ${names.length > 1 ? "are" : "is"} waiting`) : null;
  }
  /** Pops every minigame, each with its icon, with the high scores. */
  function popArcade() {
    if (!view) return;
    // The menu's "Try it out" asked for one game: no list, that game.
    if (wantGame) {
      const game = wantGame;
      wantGame = undefined;
      return playGame(game);
    }
    const play = (game: ArcadeGame) => () => {
      popup.close();
      playGame(game);
    };
    const hop = hopLauncher.label();
    const games: [ArcadeGame, string][] = [["tower", "Tower"], ["hop", hop.join ? hop.text : "Desk Hop"], ["pool", pool.label()], ["flick", flick.label()]];
    const content = h(
      "div",
      { class: "popup-list" },
      ...games.map(([g, label]) => h("button", { class: `btn small arcade-game${g === "hop" && hop.join ? " hop-join" : ""}`, onclick: play(g) }, h("span", { class: "arcade-icon", "aria-hidden": "true" }, svg(gameBadges[g])), label, waitingAtArcade(g))),
      arcadeScores(),
    );
    const popup = popups.modal({ title: "Choose a minigame", content });
    phased = { popup, phase: "break" };
  }
  /**
   * Pops the music tracks beside the radio, with play and pause. On a Break it tunes me in, and a pick plays for everyone
   * listening; otherwise it is only for me, and with no timer it offers a Break to listen on together.
   */
  function popRadio() {
    const mine = view?.members.find((m) => m.isMe);
    if (!mine) return;
    if (mine.timer.phase !== "break") return popMyMusic(mine.timer.phase);
    const hearing = radioFor(mine, view!.radio);
    if (!hearing) sounds.play();
    if (!hearing) client.setBreakActivity(roomId, "radio").catch((e) => console.warn("Radio:", e));
    const now = hearing?.track ?? 0;
    const control = playButton(true);
    const play = (t: number) => () => {
      popup.close();
      sounds.play();
      if (t === now) return;
      (hearing ? Promise.resolve() : client.setBreakActivity(roomId, "radio")).then(() => client.setRadio(roomId, t)).catch((e) => console.warn("Radio:", e));
    };
    const content = h(
      "div",
      { class: "popup-list" },
      control,
      ...tracks.map((_, t) => trackButton(t, t === now, play(t))),
    );
    const popup = popups.bubble({ target: thing("radio"), label: "Choose a track", content, focus: content.querySelector<HTMLElement>(".now"), onclose: control.dispose });
    phased = { popup, phase: "break" };
  }
  const trackButton = (t: number, now: boolean, onclick: () => void) =>
    h("button", { class: `btn small radio-track${now ? " now" : ""}`, "aria-pressed": String(now), onclick }, `${now ? "♪ " : ""}${trackLabel(t)}`);
  function popMyMusic(phase: Timer["phase"]) {
    const now = sounds.track(), control = playButton(true);
    const content = h(
      "div",
      { class: "popup-list" },
      control,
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
    onLantern: (uid) => withGarden((g) => g.lantern(uid, scene.el.querySelector<HTMLElement>(`[data-lantern="${uid}"]`)!)),
    // A bubble points at something in the scene just left. A tap not yet sent was meant for it too.
    onView: (s) => {
      queueMicrotask(() => view && drawDrawer(view));
      if (!closed) sounds.ambience(s === "room" ? view?.theme : undefined);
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
  let bellKey = "";
  const bellBody = h("div", { tabindex: -1, role: "group", "aria-label": "Sent to you" });
  function drawBell() {
    const n = sent.unread();
    bell.classList.toggle("unread", n > 0);
    bellDot.textContent = n && view?.members.find((m) => m.isMe)?.timer.phase !== "focus" ? String(n) : "";
    bell.setAttribute("aria-label", n ? `Sent to you, ${n} new` : "Sent to you");
    if (!bellPop || !view) return;
    const waiting = view.members.find((m) => m.isMe)?.pending ?? [];
    const key = JSON.stringify([sent.list().map((i) => i.id), waiting.map((g) => g.ids), Math.floor(client.now() / 60_000)]);
    if (key === bellKey) return;
    bellKey = key;
    const held = bellBody.contains(bellBody.ownerDocument.activeElement) ? (bellBody.ownerDocument.activeElement as HTMLElement).dataset.bundle : undefined;
    bellBody.replaceChildren(sentCard(sent.list(), waiting, view.members, client.now(), openReaction));
    if (held) (bellBody.querySelector<HTMLElement>(`[data-bundle="${held}"]`) ?? bellBody).focus({ preventScroll: true });
  }
  function openBell() {
    if (bellPop) return bellPop.close();
    sent.show();
    bellKey = "";
    bellPop = popups.bubble({
      target: bell,
      side: "below",
      label: "Sent to you",
      content: bellBody,
      focus: bellBody,
      onclose: () => ((bellPop = undefined), sent.hide(), drawBell()),
    });
    drawBell();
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
    if (closed || covered || !sheet.hidden || tower || hopLauncher.isOpen() || flick.isOpen() || pool.isOpen()) return cancel?.();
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
  // The Garden's popups are their own chunk, fetched when a Plot or the Pantry is first used.
  let garden: import("./garden/ui").GardenUi | undefined;
  /** Bumped when something else is used meanwhile. */
  let gardenAsk = 0;
  function withGarden(f: (g: import("./garden/ui").GardenUi) => void) {
    const ask = ++gardenAsk;
    void import("./garden/ui").then((m) => {
      if (closed || ask !== gardenAsk) return;
      garden ??= m.gardenUi({ roomId, popups, view: () => onScreen, walking: (uid) => scene.walking(uid), target: thing, hear: (s, pitch) => !closed && hear(s, me.uid, false, false, pitch), mailbox: () => withLetters((l) => l.mailbox()), decorate: () => useDecor() });
      f(garden);
    }, (e) => console.warn("The Garden didn't load:", e));
  }
  const useGarden = (t: Thing) => withGarden((g) => g.use(t));
  // Letters are their own chunk too, fetched when I have one or first use the Mailbox.
  let letters: import("./garden/letters-ui").LettersUi | undefined;
  function withLetters(f: (l: import("./garden/letters-ui").LettersUi) => void) {
    if (letters) return f(letters);
    void import("./garden/letters-ui").then((m) => {
      if (closed) return;
      letters ??= m.lettersUi({ roomId, popups, view: () => onScreen, scene: scene.el });
      f(letters);
    }, (e) => console.warn("Letters didn't load:", e));
  }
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
  // Cooking is a chunk of its own too, fetched when I first go to the Campfire to cook.
  let cooking: import("./garden/cooking-ui").CookingUi | undefined;
  /** Bumped when something else is used meanwhile. */
  let cookAsk = 0;
  const cancelCook = () => (cookAsk++, cooking?.cancel());
  function useCampfire() {
    const ask = ++cookAsk;
    void import("./garden/cooking-ui").then((m) => {
      if (closed || ask !== cookAsk) return;
      cooking ??= m.cookingUi({ roomId, popups, view: () => onScreen, walking: (uid) => scene.walking(uid), hear: (s) => !closed && hear(s, me.uid) });
      cooking.use();
    }, (e) => console.warn("Cooking didn't load:", e));
  }
  // The Collection's book and its celebrations are a chunk of their own too, fetched when first needed.
  let collection: import("./collection-ui").CollectionUi | undefined;
  /** Bumped when something else is used meanwhile. */
  let bookAsk = 0;
  // The Games table's board is a chunk of its own as well. Using something else calls off the walk to it, as to the tome.
  let gamesTable: import("./table/ui").TableUi | undefined;
  let tableAsk = 0;
  function useTable() {
    const ask = ++tableAsk;
    void import("./table/ui").then((m) => {
      if (closed || ask !== tableAsk) return;
      gamesTable ??= m.tableUi({ roomId, popups, view: () => onScreen, walking: (uid) => scene.walking(uid), hear: (s) => !closed && hear(s, me.uid), table: () => scene.el.querySelector<HTMLElement>('[data-thing="table"]') });
      gamesTable.use();
    }, (e) => console.warn("The Games table didn't load:", e));
  }
  const cancelBook = () => (bookAsk++, collection?.cancel(), tableAsk++, gamesTable?.cancel());
  const withCollection = (f: (c: import("./collection-ui").CollectionUi) => void) =>
    void import("./collection-ui").then((m) => {
      if (closed) return;
      collection ??= m.collectionUi({ roomId, popups, stage, view: () => onScreen, walking: (uid) => scene.walking(uid), hear: (s) => !closed && hear(s, me.uid) });
      f(collection);
    }, (e) => console.warn("The Collection didn't load:", e));
  /** The tome, opened for the menu's "Try it out": walks there like a tap, but is no tap for the secret. */
  function openTome() {
    gardenAsk++;
    garden?.cancel();
    cancelCook();
    cancelDecor();
    const ask = ++bookAsk, at = Date.now();
    withCollection((c) => ask === bookAsk && c.use(at, 0));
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
    if (game) return ((wantGame = game), use("arcade"));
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
    const ask = ++bookAsk, at = Date.now();
    if (at < ignoreUntil) return void (ignoreUntil = at + BURST_END);
    bookTaps = at - tapped < TAP_GAP ? bookTaps + 1 : 1;
    tapped = at;
    if (bookTaps === SECRET) return (bookTaps = 0), (ignoreUntil = at + BURST_END), startParty();
    if (bookTaps > 1) scene.stirTome();
    withCollection((c) => ask === bookAsk && c.use(at, TAP_GAP));
  }
  // Decorating is a chunk of its own as well, fetched when first used.
  let decorating: import("./decor-ui").DecorUi | undefined;
  /** Bumped when something else is used meanwhile. */
  let decorAsk = 0;
  const cancelDecor = () => (decorAsk++, decorating?.cancel());
  function useDecor(place?: string) {
    const ask = ++decorAsk;
    void import("./decor-ui").then((m) => {
      if (closed || ask !== decorAsk) return;
      decorating ??= m.decorUi({ roomId, popups, view: () => onScreen, walking: (uid) => scene.walking(uid), shown: () => scene.shown(), desk: () => thing("desk"), scene: scene.el, cards, pick: (id) => things.place(id) });
      decorating.use(place);
    }, (e) => console.warn("Decorating didn't load:", e));
  }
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
    if (cardFirst()) return;
    const mine = v.members.find((m) => m.isMe);
    const covered = !sheet.hidden || !!tower || hopLauncher.isOpen() || flick.isOpen() || pool.isOpen();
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
      withCollection((c) => c.celebrate(celebrate));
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
    onuse: () => (trying || ((wantGame = undefined), (inGarden = undefined)), taps.cancel(), gardenAsk++, garden?.cancel(), cancelBook(), cancelCook(), cancelDecor()),
  });
  // A tap on the floor uses a thing near it, else walks my Character there. One on a popup's backdrop never reaches the scene.
  const taps = floorTaps(scene.el, {
    // A tap on the floor also calls off a Plot I was still walking to.
    tap: (at, k) => {
      gardenAsk++;
      garden?.cancel();
      cancelBook();
      cancelCook();
      cancelDecor();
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
  const strip = createStrip(stripEl, select, (m) => timerText(m.timer), (away) => void client.setManualAway(roomId, away).catch((e) => console.warn("Away not saved:", e)), () => openInvite("strip"));
  // Zoom steps away from the fitted scale; zoomed in, the Room scrolls inside its own box.
  let zoom = Math.min(ZOOM_MAX, Number(store.get(ZOOM_KEY)) || 0);
  // Pinch or Ctrl+wheel zooms; a plain wheel zooms too while the Room isn't scrolling. Reset shows only when zoomed.
  const zoomReset = h("button", { class: "btn small", "aria-label": "Reset zoom", hidden: true, onclick: () => setZoom(0) }, "⤢");
  const jamChip = h("a", { class: "btn small jam-chip", target: "_blank", rel: "noopener noreferrer", hidden: true }, "♪ Join jam");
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
      closeTower();
      if (card.game === "hop") hopLauncher.play();
      else (card.game === "pool" ? pool : flick).sit();
      refresh();
    } catch (e) {
      console.warn("Not seated:", e);
      remember(Object.fromEntries(Object.entries(answers()).filter(([k]) => !card.keys.includes(k))));
    }
  }
  /** A game's screen is up. */
  const inGame = () => !!tower || hopLauncher.isOpen() || flick.isOpen() || pool.isOpen();
  // The bar under a game (game-bar.ts), moved into whichever game screen is up. Its Chat is the Chat tab's own panel, lent.
  const gameOn = () => (tower ? "tower" : hopLauncher.isOpen() ? "hop" : flick.isOpen() ? "flick" : pool.isOpen() ? "pool" : undefined);
  const sendsTo = () => (view ? barTargets(view.members, gameOn(), target(view)) : []);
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
    bar.update({ time: barTime(view.members.find((m) => m.isMe)?.timer), to: sendsTo().map((m) => m.name), alone: view.members.length < 2, running: hopLauncher.running() });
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
          closeTower();
          for (const game of [hopLauncher, flick, pool]) game.close();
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
  function drawRound(v: RoomView, home: Element, held: boolean) {
    const card = held ? undefined : roundCard({ members: v.members, raw: state?.room?.timers?.[me.uid], now: client.now(), answered: [...roundAnswers(), ...roundsHere], following, playing: inGame(), noEnd: noEndOn() });
    if (rounds.update(card)) {
      seatSays.replaceChildren(h("p", {}, card!.text));
      if (!card!.host) notifier.system(card!.text);
    }
    if (rounds.el.parentElement !== home) home.insertBefore(rounds.el, home === cards ? banner : home.querySelector(":scope > .game-body"));
  }
  /** My Character is on its way somewhere I can see. */
  const walkingHome = () => (!document.hidden || !!pip) && scene.walking(me.uid);
  /** The card, and the Break offers where there is none. */
  function drawOffers(v: RoomView) {
    const seats = seatCards({
      members: v.members,
      seat: seatOf,
      following,
      playing: pool.playing() || flick.playing() || (hopLauncher.isOpen() && hopLauncher.liveSeed() !== null),
      // Unseen, a walk is slow to end and there is nothing to wait for. Behind the end card a new one waits unheard,
      // unless I'm elsewhere and would miss the seat.
      walking: walkingHome() || (cardFirst() && notifier.looking()),
      answers: answers(),
    });
    remember(seats.answers);
    for (const card of seats.fresh) {
      hear("join", card.from[0], false, true);
      notifier.notify(card.text, loadAlertPrefs().invite);
    }
    if (seats.fresh.length) seatSays.replaceChildren(h("p", {}, seats.fresh.map((c) => c.text).join(" ")));
    seatView.update(cardFirst() ? [] : seats.cards);
    // Over the scene, or under a game screen's header, where it covers nothing.
    const game = stage.querySelector(".game-frame");
    const home = game ?? cards;
    if (seatEl.parentElement !== home) home.insertBefore(seatEl, game ? game.querySelector(".game-body") : rounds.el.parentElement === cards ? rounds.el : banner);
    drawRound(v, home, cardFirst() || seats.cards.length > 0);
    const offers = seats.cards.length ? [] : v.invitations.filter((i) => !seats.held.has(i.host));
    const inv = JSON.stringify(offers.map((i) => i.host));
    if (inv !== bannerKey) {
      bannerKey = inv;
      banner.replaceChildren(...offers.map((i) => h("button", { class: "btn primary", onclick: () => void client.joinBreak(roomId, i.host) }, `Join ${i.hostName}'s Break`)));
      bannerUnseen = !!offers.length;
    }
    banner.hidden = !offers.length || cardFirst();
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
  /** The card holds its place unless a game screen is over the Room, where it can't be seen. */
  const cardFirst = () => ending.pending && !stage.querySelector(".game-frame");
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
  /** The Focus of mine whose log was asked for as it ran out; after a failure the next try waits. */
  let logged: number | undefined;
  let logRetryAt = 0;
  function logEnded(now: number) {
    const t = timersNow(state?.room?.timers, state?.room?.focusLog)[me.uid];
    if (t?.phase !== "focus" || t.endsAt! > now || logged === t.startedAt || Date.now() < logRetryAt) return;
    logged = t.startedAt;
    client.logFocus(roomId).catch((e) => {
      console.warn("Focus not logged:", e);
      logged = undefined;
      logRetryAt = Date.now() + 30_000;
    });
  }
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
  const side = h("aside", { class: "side" }, stripEl, plus, drawer, tabbar);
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
    side.prepend(travel);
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
  // The panel folds away: when I say so (kept on this device), and by itself while the send menu on a Character is up, or on
  // a phone any popup or the fishing line. Then it comes back, unless I opened it meanwhile.
  const FOLD_KEY = "mitsein:panel-folded";
  let foldedByMe = store.get(FOLD_KEY) === "1", crowded = false, overruled = false, popped = false;
  const phone = () => (stage.ownerDocument.defaultView?.innerWidth ?? innerWidth) < 600;
  const isFolded = () => foldedByMe || (crowded && !overruled);
  function drawFold() {
    const on = isFolded();
    screen.classList.toggle("folded", on);
    // Only for a popup: the scene keeps its place, so nothing moves under the bubble or the finger.
    screen.classList.toggle("steady", on && !foldedByMe && popped);
    foldButton.setAttribute("aria-expanded", String(!on));
    foldButton.setAttribute("aria-label", on ? "Show the panel" : "Hide the panel");
    foldButton.title = on ? "Show the panel" : "Hide the panel";
  }
  function setFold(fold: boolean) {
    foldedByMe = fold;
    overruled = !fold && crowded;
    store.set(FOLD_KEY, fold ? "1" : "");
    drawFold();
  }
  const toggleFold = () => setFold(!isFolded());
  /** Something on the Room wants the space: a popup, or the line at the Pond. */
  function crowd() {
    const next = shape === "wide" ? !!sendPop : !!screen.querySelector(":scope > .fishing-panel");
    if (next !== crowded) (crowded = next), (overruled = false);
    drawFold();
  }
  /** A tab opens its panel; on a phone, the open one's tab closes it. */
  function pressTab(t: Tab) {
    if (isFolded()) setFold(false);
    else if (t === tab && shape !== "wide") return setFold(true);
    selectTab(t);
  }
  drawFold();
  /** Where popups open when the Room stays put: under it, or in the column beside it. */
  function dock() {
    if (shape === "wide") return null;
    const s = screen.getBoundingClientRect(), r = stage.getBoundingClientRect();
    return shape === "side" ? new DOMRect(r.right, s.top, s.right - r.right, s.height) : new DOMRect(s.left, r.bottom, s.width, s.bottom - r.bottom);
  }
  const popups = createPopups(screen, { scene: scene.el, area: stage, quiet: cards, dock, onopen: (open) => ((popped = open), crowd()), home: () => tabButtons.find((b) => b.dataset.tab === tab) ?? gear });

  // The first-time welcome and the walkthroughs: only they know when one is due (src/tour.ts).
  const tour = createTour({
    uid: me.uid,
    popups,
    storage: { get: store.get, set: store.set },
    joinedAt: () => state?.room?.members?.[me.uid]?.joinedAt,
    now: client.now,
    calm: () => !cardFirst() && !popups.busy() && sheet.hidden && !tower && !hopLauncher.isOpen() && !flick.isOpen() && !pool.isOpen() && !stage.querySelector(".game-frame, .fishing-panel") && !screen.querySelector(":scope > .fishing-panel"),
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
    music.sync();
    sound.sync();
    let shown = devHolds ? devHolds(view) : view;
    if (import.meta.env.DEV) shown = angler?.overlay(shown) ?? shown;
    onScreen = shown;
    // So "Go to" and taps near it know a Merchant or festival `?edit` holds.
    if (import.meta.env.DEV) (view.merchant = shown.merchant), (view.festival = shown.festival);
    scene.update(shown, sel, now);
    logEnded(now);
    shareCrossed(view, now);
    const mineNow = view.members.find((m) => m.isMe);
    ending = state.room ? endings.see({ view, room: state.room, now, walking: walkingHome() }) : { pending: false };
    sign.update(signOf(view.members));
    // Not over an Inbox card already being read.
    endCard.update(inboxPop ? undefined : ending.card);
    if (ending.fresh && ending.card) {
      endSays.replaceChildren(h("p", {}, [ending.card.sentence, ending.card.grew].join(" ")));
      notifier.system(`Your Focus is done. ${ending.card.sentence}`);
    }
    notifier.setTitle(tabTitle(view.name, mineNow?.timer, ending.pending));
    wake.want(mineNow?.timer.phase === "focus" && awakeOn() && canWake());
    if (inboxHeld && !cardFirst() && mineNow?.timer.phase !== "focus") ((inboxHeld = false), showInbox());
    sounds.ambience(mine && scene.shown() === "room" ? shown.theme : undefined);
    strip.update(view, sel, now);
    drawInvite(view);
    hopLauncher.update(view);
    flick.update(view);
    pool.update(view);
    if (following) followUp(view);
    for (const p of [...Object.values(panels), settings]) p.update(view);
    drawDrawer(view);
    if (sendPop) (sendPop.panel.update(view), popups.place());
    drawBell();
    garden?.update();
    cooking?.update();
    if (shown.letters.length || letters) withLetters((l) => l.update());
    const news = view.letters.filter((l) => l.inbox && !mail.has(l.id));
    // In a Focus nothing asks for attention: it waits for the Focus to end. A card already open just takes it in.
    if (news.length && (mine?.timer.phase !== "focus" || inboxKey !== null)) (news.forEach((l) => mail.add(l.id)), showInbox());
    collection?.update();
    gamesTable?.update();
    decorating?.update();
    fishingUp();
    joinParty(view, now);
    newInCollection(view, now);
    void client.backfillFinds(roomId, view.pantry, view.found);
    void client.countGoals(roomId, view);
    if (view.cuddleOver) void client.setCuddle(roomId, null).catch((e) => console.warn("Couch pick not cleared:", e));
    // A bubble follows a Character that has moved.
    popups.place();
    tour.see();
    jamChip.hidden = !view.jamLink;
    if (view.jamLink) jamChip.href = view.jamLink;
    // A game screen opens for my Break Activity, and closes when I pick another or start a timer.
    const playing = mine?.timer.phase === "break" ? mine.activity : undefined;
    // My Break ran out and I've sent my Character nowhere: a match on screen, or the Tower, stays.
    const ranOut = mine?.timer.phase === "none" && !mine.place;
    if (tower) {
      if (playing === "tower" || ranOut) (tower.frame.update(view), tower.card.update(view));
      else closeTower();
    }
    // A Desk Hop run outlasts the Break it started in; it closes only when I pick another Activity.
    if (playing && playing !== "hop") hopLauncher.close();
    // Football's and Pool's, while I'm playing that one.
    if (playing !== "flick" && !(ranOut && flick.holds())) flick.close();
    if (playing !== "pool" && !(ranOut && pool.holds())) pool.close();
    // Kept while the "arcade" write is still landing; dropped only when my Break ends.
    // The list pops only while I'm at the Arcade still picking; another pick (mine or Follow's) drops the ask.
    if (!playing) arcadeAsked = false;
    else if (arcadeAsked && playing === "arcade") {
      arcadeReached = true;
      if (!scene.walking(me.uid)) ((arcadeAsked = false), popArcade());
    } else if (arcadeAsked && (arcadeReached || (atArcade(playing) && playing !== arcadeFrom))) arcadeAsked = false;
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
    if (!inboxPop && cardFirst()) return void ((inboxHeld = true), (inboxKey = null));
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
        (id) => withLetters((l) => l.read(id)),
        finds,
        finder,
      ),
    );
    // The button just used went with the old content.
    if (held) inboxBody.focus();
    inboxPop ??= popups.modal({ title: "While you were away", quiet: true, content: inboxBody, onclose: () => ((inboxPop = undefined), (inboxKey = null)) });
  }
  client.trimEvents(roomId).catch(() => {});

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
    garden?.dispose();
    cooking?.dispose();
    collection?.dispose();
    gamesTable?.cancel();
    decorating?.dispose();
    angler?.dispose();
    popups.dispose();
    pip?.close();
    stop();
    hopLauncher.dispose();
    flick.dispose();
    pool.dispose();
    closeTower();
    bar.closeChat();
    offSheet();
    chat.dispose();
    (clearInterval(tick), offWalk(), sounds.stop());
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
