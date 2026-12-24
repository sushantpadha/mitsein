// A team game for one open Room, whatever the game: it watches the match's state, keeps the match moving whoever has the
// screen open (settling a shot, handing on a stuck turn, ending a match with an empty team), and opens the game screen.
// A game gives it how to watch and what to do about a step, and draws its own screen.
import { client } from "./client";
import { openGameFrame, type GameFrame } from "./game-frame";
import type { Available, RawLobbyState } from "./team-match";
import { isAvailable } from "./team-match";
import type { BreakActivity } from "./timers";
import type { RoomView } from "./view-model";

export interface MatchLauncher {
  /** Opens the game screen: the lobby, or the match to watch or play. */
  open(): void;
  close(): void;
  isOpen(): boolean;
  update(view: RoomView): void;
  /** What the game's popup offers. */
  label(): string;
  dispose(): void;
}

export interface MatchScreen<S> {
  el: HTMLElement;
  update(view: RoomView, state: S, available: Available): void;
  close(): void;
}

export interface MatchOpts<S extends RawLobbyState & { turn?: { n: number; k: number } }, Step extends string> {
  roomId: string;
  me: string;
  /** The Room stage the game covers; read when it opens, since Pop out moves it. */
  host(): HTMLElement;
  /** The Member left the screen themselves (Back to Room, Esc), not because the Room closed it. */
  onBack(): void;
  title: string;
  /** The Break Activity whose players the frame lists. */
  game: BreakActivity;
  /** Names the game in a console warning. */
  noun: string;
  watch(roomId: string, on: (s: S) => void, onError: (e: Error) => void): () => void;
  /** What I should do about the state now, if anything; every screen asks. */
  step(state: S, me: string, available: Available, now: number): Step | null;
  /** Does it. The rules let one write of each kind land, so a refused one is dropped. */
  run(step: Step, state: S, available: Available, now: number): Promise<void>;
  /** Draws the game; `back` leaves the screen, and `available` is who can take a turn now. */
  screen(ctx: { back(): void; available: Available }): MatchScreen<S>;
  label(state: S, onTeam: boolean): string;
}

export function createMatchLauncher<S extends RawLobbyState & { turn?: { n: number; k: number } }, Step extends string>(o: MatchOpts<S, Step>): MatchLauncher {
  let state = {} as S;
  let view: RoomView | null = null;
  let screen: MatchScreen<S> | null = null;
  let frame: GameFrame | null = null;
  let acting = false;
  let tried = "";
  let triedAt = 0;

  /** Who can take a turn: here (or only just gone) and not on a Focus. */
  const available: Available = (uid) => isAvailable(view?.members.find((x) => x.uid === uid), client.now());

  /** Every Member's screen runs this: the rules let only one write of each kind land. */
  async function drive() {
    const mine = view?.members.find((m) => m.isMe);
    if (acting || !mine || mine.presence === "offline") return;
    const now = client.now();
    const step = o.step(state, o.me, available, now);
    if (!step) return;
    // The same attempt isn't repeated for a few seconds, even if it is refused.
    const key = `${step}:${state.turn?.n}:${state.turn?.k}:${state.phase}`;
    if (key === tried && now - triedAt < 3000) return;
    tried = key;
    triedAt = now;
    acting = true;
    try {
      await o.run(step, state, available, now);
    } catch {
      // Another screen got there first.
    } finally {
      acting = false;
    }
  }

  function open() {
    if (screen || !view) return;
    const f = (frame = openGameFrame(o.host(), { title: o.title, game: o.game, onBack: () => (close(), o.onBack()) }));
    const s = (screen = o.screen({ back: () => (close(), o.onBack()), available }));
    f.body.append(s.el);
    f.update(view);
    s.update(view, state, available);
    s.el.focus({ preventScroll: true });
  }
  function close() {
    screen?.close();
    frame?.close();
    screen = frame = null;
  }

  const stop = o.watch(
    o.roomId,
    (next) => {
      state = next;
      if (view) screen?.update(view, state, available);
      void drive();
    },
    (e) => console.warn(`${o.noun} data:`, e),
  );

  return {
    open,
    close,
    isOpen: () => !!screen,
    update(next) {
      view = next;
      screen?.update(next, state, available);
      frame?.update(next);
      void drive();
    },
    label: () => o.label(state, !!state.teams?.[o.me]),
    dispose() {
      stop();
      close();
    },
  };
}
