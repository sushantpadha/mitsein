// Starting and joining Desk Hop runs from the Timer panel. One launcher per open Room: it watches
// the Room's `hop` data, tells the panel what its button should say, and opens the game overlay.
import { client } from "../firebase";
import type { HopRun, RawHop } from "../room-client";
import type { SoundId } from "../sound-policy";
import type { RoomView } from "../view-model";
import { openGameFrame, type GameFrame } from "../game-frame";
import { openHopGame, type HopGame } from "./game";
import { liveRun } from "./live";

export interface HopLauncher {
  /** What the Timer panel's button says. `join` when it would join someone else's run. */
  label(): { text: string; join: boolean; disabled: boolean };
  /** Joins the live run, or starts a new one. */
  play(): void;
  update(view: RoomView): void;
  /** Closes the game screen if it's open. */
  close(): void;
  /** True while the game screen is open. */
  isOpen(): boolean;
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
        quiet = true;
        game?.close();
        quiet = false;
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

  function play() {
    if (game || starting || !view) return;
    const live = liveRun(hop, client.now());
    if (live) return open(live.run);
    starting = true;
    const seed = Math.floor(Math.random() * 4294967296);
    client
      .startHop(o.roomId, seed, 3000)
      .then((run) => !disposed && open(run))
      .catch((e) => console.warn("Desk Hop not started:", e))
      .finally(() => (starting = false));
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
    },
    (e) => console.warn("Desk Hop data:", e),
  );

  return {
    label() {
      if (game) return { text: "Playing Desk Hop", join: false, disabled: true };
      const live = liveRun(hop, client.now());
      return live && live.by !== o.me ? { text: `Join ${nameOf(live.by)}'s run`, join: true, disabled: false } : { text: "Play Desk Hop", join: false, disabled: false };
    },
    play,
    update(next) {
      view = next;
      announce();
      game?.update(hop, next);
      frame?.update(next);
    },
    close: () => {
      quiet = true;
      game?.close();
      quiet = false;
    },
    isOpen: () => !!game,
    liveSeed: () => liveRun(hop, client.now())?.run.seed ?? null,
    best: () => hop.best ?? {},
    dispose() {
      disposed = true;
      stop();
      quiet = true;
      game?.close();
    },
  };
}
