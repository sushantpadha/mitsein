// Starting and joining Desk Hop runs. One launcher per open Room: it watches the Room's `hop` data, tells the Arcade's
// list what its button should say, waits a little for a partner before a new run, and opens the game overlay.
import { client } from "../client";
import { h } from "../dom";
import { hopWait, nameList } from "../seats";
import type { HopRun, RawHop } from "../room-client";
import type { SoundId } from "../sound-policy";
import type { RoomView } from "../view-model";
import { openGameFrame, type GameFrame } from "../game-frame";
import { openHopGame, type HopGame } from "./game";
import { hopBrief, hopSeen, setHopSeen } from "./brief";
import { liveRun } from "./live";

export interface HopLauncher {
  /** What the Timer panel's button says. `join` when it would join someone else's run. */
  label(): { text: string; join: boolean; disabled: boolean };
  /** Joins the live run, or starts a new one, after a wait if a partner could come. */
  play(): void;
  update(view: RoomView): void;
  /** Closes the game screen if it's open. */
  close(): void;
  /** True while the game screen is open, waiting or playing. */
  isOpen(): boolean;
  /** A run is on my screen and not over: taps are hops. */
  running(): boolean;
  /** The live run's seed, if one is on. */
  liveSeed(): number | null;
  /** Each Member's best score, by uid. */
  best(): Record<string, number>;
  dispose(): void;
}

export interface LauncherOpts {
  roomId: string;
  me: string;
  /** The Room stage the game covers; read when it opens, since Pop out moves it. */
  host(): HTMLElement;
  hear(sound: SoundId, by: string): void;
  /** The Member left the game themselves (Leave, Esc, Back to Room), not by picking another Activity. */
  onLeave(): void;
}

export function createHopLauncher(o: LauncherOpts): HopLauncher {
  let hop: RawHop = {};
  let view: RoomView | null = null;
  let game: HopGame | null = null;
  let frame: GameFrame | null = null;
  let starting = false;
  /** The wait for a partner, on screen before a run. */
  let waiting: { frame: GameFrame; since: number; stand(): Promise<void>; text: HTMLElement; onBreak: boolean } | null = null;
  /** The controls, on screen before my first run on this device. It holds no seat, so nobody waits on a reader unawares. */
  let brief: GameFrame | null = null;
  let briefOnBreak = false;
  let disposed = false;
  /** Set while the Room closes the game itself, so that close isn't counted as the Member leaving. */
  let quiet = false;
  /** The run seed I last told the Member about; undefined until the first look, which is history. */
  let announced: number | null | undefined;

  const onHopBreak = () => {
    const me = view?.members.find((m) => m.isMe);
    return !!me && me.timer.phase === "break" && me.activity === "hop";
  };
  const nameOf = (uid: string) => view?.members.find((m) => m.uid === uid)?.name ?? "Someone";

  function announce() {
    const live = liveRun(hop, client.now());
    if (announced === undefined) {
      announced = live?.run.seed ?? null;
      return;
    }
    if (!live || live.run.seed === announced) return;
    announced = live.run.seed;
    if (live.by !== o.me && !game && onHopBreak()) o.hear("join", live.by);
  }

  function open(run: HopRun) {
    if (game || !view) return;
    const f = (frame = openGameFrame(o.host(), { title: "Desk Hop", game: "hop", onBack: () => game?.close() }));
    f.update(view);
    game = openHopGame({
      roomId: o.roomId,
      me: o.me,
      host: f.body,
      run,
      hop,
      view,
      play: (s) => o.hear(s, o.me),
      again: () => againLabel(),
      onAgain: () => {
        closeQuietly();
        play();
      },
      onClose: () => {
        game = null;
        f.close();
        if (frame === f) frame = null;
        if (!quiet) o.onLeave();
      },
    });
  }

  function stopWaiting() {
    if (!waiting) return;
    void waiting.stand();
    waiting.frame.close();
    waiting = null;
  }

  /** Starts a new run, unless the screen I waited on has been left meanwhile. */
  function start() {
    starting = true;
    const from = waiting;
    const seed = Math.floor(Math.random() * 4294967296);
    client
      .startHop(o.roomId, seed, 3000)
      .then((run) => {
        if (disposed || waiting !== from) return;
        stopWaiting();
        open(run);
      })
      .catch((e) => console.warn("Desk Hop not started:", e))
      .finally(() => (starting = false));
  }

  /** While I wait: join a run that has started, start one when it's time, or give up with my Break. */
  function check() {
    if (!waiting || !view || starting) return;
    const live = liveRun(hop, client.now());
    if (live) return (stopWaiting(), open(live.run));
    const phase = view.members.find((m) => m.isMe)?.timer.phase;
    if (phase === "break") waiting.onBreak = true;
    else if (waiting.onBreak || phase === "focus") return stopWaiting();
    if (hopWait(view.members, client.now() - waiting.since) === "start") return start();
    const others = view.members.filter((m) => !m.isMe && m.presence !== "offline" && m.timer.phase !== "focus").map((m) => m.name);
    const text = `Waiting for ${nameList(others)}.`;
    if (waiting.text.textContent !== text) waiting.text.textContent = text;
  }

  function closeBrief() {
    brief?.close();
    brief = null;
    briefOnBreak = false;
  }
  function openBrief() {
    const host = o.host();
    const touch = !!(host.ownerDocument.defaultView ?? window).matchMedia("(pointer: coarse)").matches;
    brief = openGameFrame(host, { title: "Desk Hop", game: "hop", onBack: () => (closeBrief(), o.onLeave()) });
    const card = hopBrief(touch, () => {
      setHopSeen();
      closeBrief();
      play();
    });
    brief.body.append(card);
    brief.update(view!);
    card.querySelector("button")!.focus({ preventScroll: true });
  }

  function wait() {
    const frame = openGameFrame(o.host(), { title: "Desk Hop", game: "hop", onBack: () => (stopWaiting(), o.onLeave()) });
    const text = h("p", { role: "status" });
    const alone = h("button", { class: "btn primary", type: "button", onclick: () => !starting && start() }, "Start alone");
    frame.body.append(h("div", { class: "hop-wait frame" }, text, alone));
    frame.update(view!);
    waiting = { frame, since: client.now(), stand: client.sitAtTable(o.roomId, "hop"), text, onBreak: false };
    alone.focus({ preventScroll: true });
    check();
  }

  /** Closes the game without counting it as the Member leaving. */
  function closeQuietly() {
    quiet = true;
    game?.close();
    quiet = false;
  }

  function play() {
    if (waiting || starting || brief || !view) return;
    if (game) {
      // A run that is over gives way to the next one.
      if (!game.done()) return;
      closeQuietly();
    }
    if (!hopSeen()) return openBrief();
    const live = liveRun(hop, client.now());
    if (live) return open(live.run);
    if (hopWait(view.members, 0) === "start") return start();
    wait();
  }

  function againLabel() {
    const live = liveRun(hop, client.now());
    return { text: live && live.by !== o.me ? `Join ${nameOf(live.by)}'s run` : "Play again", disabled: !onHopBreak() };
  }

  const stop = client.watchHop(
    o.roomId,
    (next) => {
      hop = next;
      announce();
      if (view) game?.update(hop, view);
      check();
    },
    (e) => console.warn("Desk Hop data:", e),
  );

  return {
    label() {
      if (game || waiting || brief) return { text: "Playing Desk Hop", join: false, disabled: true };
      const live = liveRun(hop, client.now());
      return live && live.by !== o.me ? { text: `Join ${nameOf(live.by)}'s run`, join: true, disabled: false } : { text: "Play Desk Hop", join: false, disabled: false };
    },
    play,
    update(next) {
      view = next;
      announce();
      game?.update(hop, next);
      frame?.update(next);
      waiting?.frame.update(next);
      brief?.update(next);
      // As with the wait, it goes with my Break.
      if (brief) {
        const phase = next.members.find((m) => m.isMe)?.timer.phase;
        if (phase === "break") briefOnBreak = true;
        else if (briefOnBreak || phase === "focus") closeBrief();
      }
      check();
    },
    close: () => {
      closeBrief();
      stopWaiting();
      closeQuietly();
    },
    isOpen: () => !!game || !!waiting || !!brief,
    running: () => !!game && !game.done(),
    liveSeed: () => liveRun(hop, client.now())?.run.seed ?? null,
    best: () => hop.best ?? {},
    dispose() {
      disposed = true;
      stop();
      closeBrief();
      stopWaiting();
      quiet = true;
      game?.close();
    },
  };
}
