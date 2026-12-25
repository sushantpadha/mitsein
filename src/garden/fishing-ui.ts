// The line: while I fish and have reached my spot, a small panel in the Garden with the game, the catch card and a wide
// Pull button. Tap that, the scene, Space or Enter. Its own chunk: import it with `import()`.
import { client } from "../client";
import { fish, type FishKind } from "../content/fish";
import { fishArt } from "../content/fish-art";
import { h, svg } from "../dom";
import type { SceneId } from "../layout-registry";
import { lightPhase } from "../lighting";
import type { SoundId } from "../sound-policy";
import type { RoomView } from "../view-model";
import { EASY_HINT, easyCatch, landedHere, setLandedHere } from "./easy";
import { cast, hasLanded, modeOf, overNet, PERFECT, step, type Game } from "./fishing";
import type { FishingPose } from "./fishing-client";
import { PANTRY_CAP } from "./growth";

export interface FishingOptions {
  roomId: string;
  stage: HTMLElement;
  view(): RoomView | null;
  walking(uid: string): boolean;
  /** The scene on screen. */
  shown(): SceneId;
  hear(sound: SoundId): void;
  /** The panel came or went. */
  mounted(): void;
  /** The game has the pointer: a floor tap under way is off. */
  dropTap(): void;
  /** The `?edit` rehearsal changed: draw again. */
  changed(): void;
}
export type FishingUi = ReturnType<typeof fishingUi>;
/** `?edit` and the sandbox force a catch by sending this on `window`. It shows on this screen only. */
export interface ForcedFish {
  kind: FishKind;
  /** Already hooked. */
  hooked?: boolean;
  /** Straight to the catch card, at this size; else a bite comes at once. */
  size?: number;
}

/** How long after the button lets go, or the card shows, a stray press is still ignored. */
const SETTLE = 400;
const HINT_KEY = "mitsein:easy-hint";
/** How long a passing note stays, and how long a write may take before I say why. */
const NOTE = 6000, SLOW = 4000;

export function fishingUi(o: FishingOptions) {
  let on = false;
  let game: Game | undefined;
  /** What I landed, until kept or let go. */
  let held: { id: string; kind: string; size: number; record?: { first: boolean; biggest: boolean } } | undefined;
  /** A forced game writes nothing; this is the pose it shows me. */
  let rehearsal: { pose: FishingPose; kind?: string } | undefined;
  /** The pose last written. */
  let sent: FishingPose = "idle";
  let queue: Promise<unknown> = Promise.resolve();
  const write = (run: () => Promise<unknown>) => (queue = queue.then(run).catch((e) => console.warn("Fishing:", e)));

  /** A Keep is on its way. */
  let keeping = false;
  const me = () => o.view()?.members.find((m) => m.isMe);
  const nameOf = (kind: string) => fish[kind as FishKind]?.name.toLowerCase() ?? "catch";

  /** A passing word over the scene, for what happens once the line's panel has gone. */
  const note = h("p", { class: "stage-note frame", role: "status" });
  let noteTimer: number | undefined;
  const tell = (text: string) => {
    clearTimeout(noteTimer);
    o.stage.append(note);
    note.textContent = text;
    noteTimer = window.setTimeout(() => note.remove(), NOTE);
  };
  const playing = () => game?.phase === "bite" || game?.phase === "reel";
  const casting = () => game?.phase === "wait" || playing();

  // What's on screen.
  const status = h("p", { class: "fish-status", role: "status" });
  const say = (text: string) => status.textContent !== text && (status.textContent = text);
  const net = h("i", { class: "fish-net" }, h("i", { style: { width: `${PERFECT * 100}%` } })), shadow = h("span", { class: "fish-shadow" });
  const word = h("b", { class: "fish-word" });
  const bar = h("div", { class: "fish-bar", "aria-hidden": "true" }, net, shadow, word);
  const pulls = h("span", { class: "fish-pips", role: "progressbar", "aria-label": "Pulled in", "aria-valuemin": "0" });
  const time = h("span", { class: "fish-time", role: "progressbar", "aria-label": "Seconds left", "aria-valuemin": "0" }, h("i"));
  const gauge = h("div", { class: "fish-gauge", hidden: true }, bar, h("div", { class: "fish-score" }, pulls, time));
  const castBtn = h("button", { type: "button", class: "btn primary fish-cast", onclick: () => start() }, "Cast");
  const pullBtn = h("button", { type: "button", class: "btn primary fish-pull", }, "Pull");
  const card = h("div", { class: "fish-card", role: "group", "aria-label": "Your catch" });
  const panel = h("div", { class: "fishing-panel frame", role: "group", "aria-label": "Fishing" }, gauge, h("div", { class: "fish-side" }, status, card, castBtn, pullBtn));

  function pose(next: FishingPose, kind?: string) {
    if (rehearsal) return ((rehearsal = { pose: next, kind }), o.changed());
    sent = next;
    write(() => client.setFishing(o.roomId, next));
  }

  // The button, however it's held: pointers, and keys.
  const pointers = new Set<number>();
  let key = "";
  /** A press shorter than a frame still counts. */
  let latched = false;
  let settleUntil = 0;
  const down = () => pointers.size > 0 || !!key;
  const release = () => (pointers.clear(), (key = ""), (latched = false), pullBtn.classList.remove("down"));
  const press = () => ((latched = true), pullBtn.classList.add("down"));
  const lift = () => down() || (pullBtn.classList.remove("down"), (settleUntil = performance.now() + SETTLE));
  /** The scene and the line's own panel, which on a phone is under it: the game takes nothing from anywhere else. */
  const ours = (t: EventTarget | null) => !!t && (o.stage.contains(t as Node) || panel.contains(t as Node));

  const inPopup = (t: EventTarget | null) => !!(t as Element | null)?.closest?.(".popup");
  const onPull = (t: EventTarget | null) => !!(t as Element | null)?.closest?.(".fish-pull");
  const swallow = (e: Event) => (e.preventDefault(), e.stopPropagation());
  const onDown = (e: PointerEvent) => {
    if (!ours(e.target) || inPopup(e.target) || e.button !== 0) return;
    if (!playing() && !(casting() && onPull(e.target))) return;
    swallow(e);
    pointers.add(e.pointerId);
    press();
  };
  const onUp = (e: PointerEvent) => pointers.delete(e.pointerId) && lift();
  const onClick = (e: MouseEvent) => {
    if (!ours(e.target) || inPopup(e.target)) return;
    // A screen reader's activation comes with no pointer.
    if (e.detail === 0 && casting() && onPull(e.target)) return (press(), lift(), swallow(e));
    // Nothing under a finger that was playing gets pressed: not the Pond, a Character or the floor.
    if (playing() || (e.detail > 0 && performance.now() < settleUntil)) swallow(e);
  };
  const onMenu = (e: Event) => ours(e.target) && (playing() || panel.contains(e.target as Node)) && e.preventDefault();
  const isKey = (e: KeyboardEvent) => e.key === " " || e.key === "Enter";
  const onKeyDown = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (!isKey(e)) return;
    // A key still down from reeling must not press the Keep button that takes the focus.
    if (e.repeat && panel.contains(t)) return swallow(e);
    // Never from Chat or another field, nor from a button that isn't the line's or the Pond.
    const mine = t === t.ownerDocument.body || panel.contains(t) || (o.stage.contains(t) && (!t.matches('button, a, [role="button"]') || t.matches('[data-thing="pond"]')));
    if (!casting() || !mine || t.matches("input, textarea, select, [contenteditable]")) return;
    swallow(e);
    if (!e.repeat) ((key = e.key), press());
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key !== key) return;
    swallow(e);
    key = "";
    lift();
  };

  let frame = 0, last = 0, view_: Window = window;
  let landing = 0;
  const stopLoop = () => (view_.cancelAnimationFrame(frame), (frame = 0), clearTimeout(landing));
  function loop(t: number) {
    frame = 0;
    if (!game) return;
    const was = game.phase, taps = game.taps;
    // A hidden tab gets no frames, and coming back takes up where it was.
    game = step(game, down() || latched, last ? Math.min(100, t - last) : 0);
    last = t;
    if (game.held) latched = false;
    if (game.taps !== taps) tapped(game);
    if (game.phase !== was) turn(game, was);
    draw();
    if (casting()) frame = view_.requestAnimationFrame(loop);
  }

  /** Says how a tap went, on the bar and in the line below it. */
  function tapped(g: Game) {
    const good = g.last !== "miss";
    word.textContent = g.last === "perfect" ? "Perfect!" : good ? "Nice!" : "Missed!";
    word.dataset.pull = g.last;
    // Restarts the animations.
    for (const el of [word, bar, time]) (el.classList.remove("go"), void el.offsetWidth, el.classList.add("go"));
    bar.dataset.pull = time.dataset.pull = g.last;
    o.hear(good ? "reel" : "slip");
    if (g.phase !== "reel") return;
    say(good ? (g.last === "perfect" ? "Perfect: worth two pulls! Again." : "Got a pull in. Again!") : `Tap while it's over the net.${modeOf(g).miss ? ` That cost ${modeOf(g).miss / 1000} seconds.` : ""}`);
  }

  function turn(g: Game, was: Game["phase"]) {
    if (g.phase === "bite") {
      o.dropTap();
      pose("bite");
      o.hear("bite");
      say("A bite! Tap now!");
    } else if (g.phase === "reel") ((word.textContent = ""), say("Hooked! Tap when it swims over the net."));
    else if (g.phase === "caught") {
      settleUntil = performance.now() + SETTLE;
      o.hear("catch");
      o.hear("splash");
      land(g.kind, g.size);
    } else if (g.phase === "missed") {
      settleUntil = performance.now() + SETTLE;
      o.hear("splash");
      pose("idle");
      let hint = "";
      try {
        // Not on a first catch, which is gentler than Easy catch: the hint waits for the normal pace.
        if (!g.first) {
          if (!g.easy && !localStorage.getItem(HINT_KEY)) hint = EASY_HINT;
          localStorage.setItem(HINT_KEY, "1");
        }
      } catch {}
      say(`${was === "bite" ? "It swam off." : "It got away."} Nothing lost.${hint}`);
    }
  }

  function land(kind: string, size: number) {
    const mine: typeof held = { id: client.newItemId(o.roomId), kind, size };
    held = mine;
    say(`Caught: ${fish[kind as FishKind].name}, ${size} cm.`);
    if (rehearsal) return pose("catch", kind);
    const uid = me()?.uid;
    if (uid) setLandedHere(uid);
    sent = "catch";
    write(async () => {
      mine.record = await client.landed(o.roomId, kind, size);
      draw();
    });
  }

  function choose(keep: boolean) {
    const mine = held;
    if (!mine || performance.now() < settleUntil) return;
    if (keeping) return;
    const done = (text: string) => {
      if (held !== mine) return;
      held = game = undefined;
      say(text);
      pose("idle");
      draw();
      castBtn.focus({ preventScroll: true });
    };
    if (!keep) return done("Back it goes.");
    if (rehearsal) return done("Held by ?edit: nothing kept.");
    keeping = true;
    say("Keeping…");
    draw();
    const slow = window.setTimeout(() => say("No connection yet. It's kept once you're back online."), SLOW);
    const settle = () => (clearTimeout(slow), (keeping = false));
    write(async () => {
      try {
        const got = await client.keepFish(o.roomId, mine.id, mine.kind, mine.size);
        settle();
        if (got === "kept") return done("Kept in the Pantry.");
        say(`The Pantry is full (${PANTRY_CAP}).`);
      } catch (e) {
        settle();
        say("That didn't save. Try again.");
        console.warn("Fishing:", e);
      }
      draw();
    });
  }

  /** Stopping with a catch still in hand: it goes to the Pantry if there is room. */
  function keepHeld(mine: NonNullable<typeof held>, say_: boolean) {
    const word = (text: string) => say_ && tell(text);
    const slow = window.setTimeout(() => word("No connection yet. Your catch is kept once you're back online."), SLOW);
    write(async () => {
      try {
        const got = await client.keepFish(o.roomId, mine.id, mine.kind, mine.size);
        word(got === "kept" ? `Your ${nameOf(mine.kind)} went into the Pantry.` : `The Pantry is full: your ${nameOf(mine.kind)} swam off.`);
      } finally {
        clearTimeout(slow);
      }
    });
  }

  let cardKey = "";
  function drawCard() {
    const full = (o.view()?.pantry.length ?? 0) >= PANTRY_CAP;
    const next = held ? JSON.stringify([held, full, keeping]) : "";
    if (next === cardKey) return;
    cardKey = next;
    const active = panel.ownerDocument.activeElement;
    const had = panel.contains(active);
    card.hidden = !held;
    if (!held) return card.replaceChildren();
    const art = h("span", { class: "item-art fish-art", "aria-hidden": "true" });
    art.append(svg(fishArt[held.kind as FishKind]));
    const keep = h("button", { type: "button", class: "btn primary fish-keep", onclick: () => choose(true) }, "Keep");
    keep.disabled = full || keeping;
    const release_ = h("button", { type: "button", class: "btn small fish-release", onclick: () => choose(false) }, "Let go");
    release_.disabled = keeping;
    const extra = full ? "Pantry full: let it go." : held.record?.first ? "First one found!" : held.record?.biggest ? "New biggest!" : "";
    // Let go sits well away from Keep, which is where Pull was, so a thumb still tapping can't throw the catch back.
    card.replaceChildren(
      art,
      h("p", {}, h("b", {}, fish[held.kind as FishKind].name), ` ${held.size} cm`, ...(extra ? [h("br", {}), h("span", { class: "fish-new" }, extra)] : [])),
      release_,
      keep,
    );
    if (had && !keeping) (full ? release_ : keep).focus({ preventScroll: true });
  }

  function draw() {
    const active = panel.ownerDocument.activeElement;
    const had = panel.contains(active);
    drawCard();
    const busy = casting();
    gauge.hidden = !playing();
    castBtn.hidden = busy || !!held;
    castBtn.textContent = game ? "Cast again" : "Cast";
    pullBtn.hidden = !busy;
    pullBtn.textContent = game?.phase === "bite" ? "Hook it!" : game?.phase === "reel" ? "Pull!" : "Wait…";
    o.stage.classList.toggle("reeling", playing());
    panel.classList.toggle("reeling", playing());
    panel.dataset.phase = held ? "caught" : (game?.phase ?? "ready");
    // The keyboard stays with the button that's there.
    if (had && !held && (active !== panel.ownerDocument.activeElement || (active as HTMLElement).hidden)) (busy ? pullBtn : castBtn).focus({ preventScroll: true });
    if (!game) return;
    if (game.phase === "bite" || game.phase === "reel") {
      net.hidden = shadow.hidden = game.phase === "bite";
      net.style.width = `${modeOf(game).net * 100}%`;
      net.style.left = `${game.net * 100}%`;
      net.classList.toggle("on", overNet(game));
      shadow.style.left = `${game.fish * 100}%`;
      if (!still.matches) shadow.style.top = `calc(50% + ${(game.high * 14).toFixed(1)}px)`;
      shadow.classList.toggle("left", game.dir === -1);
      word.classList.toggle("bang", game.phase === "bite");
      // Whatever it last said has faded out for good.
      if (game.phase === "bite") ((word.textContent = "!"), word.classList.remove("go"));
      score(game);
    }
    place();
  }

  /** Hue turns for the fish on the bar, clear of the water's blue: gold, green, violet, magenta, pink, red. */
  const SKINS = [0, 60, 225, 260, 295, 325];
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let scored = "";
  /** The pulls made and still to make, the time left, and the shape of what is on the line. */
  function score(g: Game) {
    const { time: all } = modeOf(g), secs = Math.ceil(g.time / 1000);
    time.style.setProperty("--left", String(g.time / all));
    const key = [g.kind, g.pulls, g.need, secs].join();
    if (key === scored) return;
    scored = key;
    shadow.replaceChildren(svg(fishArt[g.kind]));
    pulls.replaceChildren(...Array.from({ length: g.need }, (_, i) => h("i", { class: i < g.pulls ? "full" : "" })));
    pulls.setAttribute("aria-valuemax", String(g.need));
    pulls.setAttribute("aria-valuenow", String(g.pulls));
    time.classList.toggle("low", secs <= 5);
    time.setAttribute("aria-valuemax", String(all / 1000));
    time.setAttribute("aria-valuenow", String(secs));
  }

  const narrow = () => (o.stage.ownerDocument.defaultView?.innerWidth ?? 0) < 600;
  /** A strip of its own under the scene on a phone, so it covers nothing; in the scene on a wide screen. */
  function mount() {
    if (narrow()) {
      if (panel.previousElementSibling !== o.stage) o.stage.after(panel);
    } else if (panel.parentElement !== o.stage) o.stage.append(panel);
  }

  /** Beside my Character on a wide screen. */
  function place() {
    const win = panel.ownerDocument.defaultView;
    if (on) mount();
    const mine = o.stage.querySelector(".character-btn.me");
    if (!on || !mine || !win || narrow()) return void Object.assign(panel.style, { left: "", top: "" });
    const s = o.stage.getBoundingClientRect(), c = mine.getBoundingClientRect(), w = panel.offsetWidth, hh = panel.offsetHeight;
    const clamp = (v: number, max: number) => Math.round(Math.max(4, Math.min(v, max - 4)));
    const left = c.left - s.left - w - c.width;
    panel.style.left = `${clamp(left >= 4 ? left : c.right - s.left + c.width, s.width - w)}px`;
    panel.style.top = `${clamp(c.top - s.top + c.height / 2 - hh / 2, s.height - hh)}px`;
  }

  function start(forced?: ForcedFish) {
    const view = o.view();
    if (!on || !view || (!forced && (casting() || held))) return;
    stopLoop();
    release();
    held = undefined;
    rehearsal = forced ? { pose: "wait" } : undefined;
    const water = { season: view.season, weather: view.weather, phase: view.light ?? lightPhase(new Date(client.now())) };
    const uid = me()?.uid;
    const first = !forced && !!uid && !landedHere(uid) && !hasLanded(view, uid);
    game = cast(crypto.getRandomValues(new Uint32Array(1))[0], water, easyCatch(), forced?.kind, first);
    if (forced?.size) {
      game.phase = "caught";
      land(forced.kind, forced.size);
      return draw();
    }
    if (forced) game.left = 1;
    if (forced?.hooked) game = step(step(game, false, 20), true, 20);
    shadow.style.setProperty("--skin", `${SKINS[Math.floor(Math.random() * SKINS.length)]}deg`);
    pose("wait");
    o.hear("cast");
    say(game.phase === "reel" ? "Hooked! Tap when it swims over the net." : "Waiting for a bite…");
    draw();
    pullBtn.focus({ preventScroll: true });
    run();
    // The float lands once the line has flown. After run(), which clears it.
    landing = window.setTimeout(() => o.hear("splash"), 250);
  }

  // The screen moves to another window on Pop out, and back.
  let doc: Document | undefined;
  function listen() {
    doc = o.stage.ownerDocument;
    doc.addEventListener("pointerdown", onDown, true);
    doc.addEventListener("click", onClick, true);
    doc.addEventListener("contextmenu", onMenu, true);
    doc.addEventListener("keydown", onKeyDown, true);
    doc.addEventListener("keyup", onKeyUp, true);
    doc.addEventListener("pointerup", onUp, true);
    doc.addEventListener("pointercancel", onUp, true);
    doc.addEventListener("visibilitychange", release);
    doc.defaultView?.addEventListener("blur", release);
  }
  function unlisten() {
    doc?.removeEventListener("pointerdown", onDown, true);
    doc?.removeEventListener("click", onClick, true);
    doc?.removeEventListener("contextmenu", onMenu, true);
    doc?.removeEventListener("keydown", onKeyDown, true);
    doc?.removeEventListener("keyup", onKeyUp, true);
    doc?.removeEventListener("pointerup", onUp, true);
    doc?.removeEventListener("pointercancel", onUp, true);
    doc?.removeEventListener("visibilitychange", release);
    doc?.defaultView?.removeEventListener("blur", release);
  }
  /** Frames from the window the scene is in now. */
  function run() {
    stopLoop();
    last = 0;
    view_ = o.stage.ownerDocument.defaultView ?? window;
    frame = view_.requestAnimationFrame(loop);
  }

  /** Off the screen for the moment (my Character is indoors, or a popup is open): the line waits. */
  let paused = false;
  function pause(next: boolean) {
    if (next === paused) return;
    paused = next;
    panel.style.visibility = next ? "hidden" : "";
    if (next) (release(), stopLoop());
    else if (casting()) run();
  }

  function show() {
    on = true;
    say("Cast when you like.");
    mount();
    o.mounted();
    listen();
    draw();
    place();
    const at = o.stage.ownerDocument, active = at.activeElement;
    if (!active || active === at.body || active.closest(".scene, [data-go='pond']")) castBtn.focus({ preventScroll: true });
  }

  /** The panel goes, with whatever was on the line. */
  function hide() {
    if (!on) return;
    on = false;
    pause(false);
    stopLoop();
    release();
    game = held = undefined;
    keeping = false;
    cardKey = "";
    o.stage.classList.remove("reeling");
    panel.remove();
    o.mounted();
    unlisten();
    if (rehearsal) ((rehearsal = undefined), o.changed());
  }

  let watching: number | undefined;
  /** I'm no longer fishing, or the screen is closing. */
  function stop(clear: boolean) {
    clearInterval(watching);
    watching = undefined;
    const was = on;
    if (held && !rehearsal) keepHeld(held, clear);
    hide();
    if (was && clear) write(() => client.clearFishing(o.roomId));
    else if (sent !== "idle") write(() => client.setFishing(o.roomId, "idle"));
    sent = "idle";
  }
  /** Shown once I'm at my spot and looking at the Garden. Only stopping (`update`) takes the line in again. */
  function check() {
    if (!on) {
      const m = me();
      if (m?.where.pose === "fish" && !o.walking(m.uid) && o.shown() === "garden") show();
      return;
    }
    // Popped out, or back: the game goes on, listening to the window the scene is in now.
    if (o.stage.ownerDocument !== doc) {
      unlisten();
      listen();
      release();
      if (casting() && !paused) run();
      place();
    }
    // The line waits too while a popup is over it (a Letter, the Pond's sign): one thing at a time.
    pause(o.shown() !== "garden" || !!o.stage.ownerDocument.querySelector(".popup:not(.popup-quiet)"));
  }

  const forced = (e: Event) => start((e as CustomEvent<ForcedFish>).detail);
  if (import.meta.env.DEV) addEventListener("mitsein:fish", forced);

  return {
    /** Call with each new view, after the scene has drawn it. */
    update() {
      const m = me();
      if (m?.timer.phase !== "break" || m.activity !== "fish") return stop(true);
      watching ??= window.setInterval(check, 200);
      check();
      if (on) (draw(), place());
    },
    /** To the line, from the Pond or "Go to". */
    focus: () => on && (casting() ? pullBtn : held ? card.querySelector("button")! : castBtn).focus({ preventScroll: true }),
    /** For `?edit`: what a forced game shows of me. */
    overlay(view: RoomView): RoomView {
      if (!rehearsal) return view;
      const shown = { spot: 0, at: 0, ...rehearsal };
      return { ...view, members: view.members.map((m) => (m.isMe ? { ...m, fishing: { ...shown, spot: m.fishing?.spot ?? 0 } } : m)) };
    },
    dispose() {
      stop(false);
      if (import.meta.env.DEV) removeEventListener("mitsein:fish", forced);
    },
  };
}
