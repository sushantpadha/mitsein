// A team game for one open Room, whatever the game: it watches the match's state, keeps the match moving whoever has the
// screen open (settling a shot, handing on a stuck turn), opens the game screen, and notes that I'm at the table.
// A game gives it how to watch and what to do about a step, and draws its own screen.
import { client } from "./client";
import { openGameFrame, type GameFrame } from "./game-frame";
import type { Seat } from "./seats";
import { paused, savedTeam, tableWatch, type Available, type RawLobbyState, type TableGame, type Team } from "./team-match";
import type { RoomView } from "./view-model";

export interface MatchLauncher {
  /** Opens the game screen: the lobby, or the match to watch or play. */
  open(): void;
  close(): void;
  isOpen(): boolean;
  /** The screen has a match of mine on it, running or just over, so the end of my Break doesn't close it. */
  holds(): boolean;
  /** The seat the game has for me now (`seats.ts`); null until the match's state has arrived. */
  seat(): Seat;
  /** A match of mine is on screen and going, which no card may cover. */
  playing(): boolean;
  /** Opens the screen and takes the saved seat: joins the empty team before a match. My Break must show the game. */
  sit(): void;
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

export interface MatchOpts<S extends RawLobbyState & { turn?: { n: number; k: number; kicker: string } }, Step extends string> {
  roomId: string;
  me: string;
  /** The Room stage the game covers; read when it opens, since Pop out moves it. */
  host(): HTMLElement;
  /** The Member left the screen themselves (Back to Room, Esc), not because the Room closed it. */
  onBack(): void;
  title: string;
  /** Its Break Activity, and the table I sit at while the screen is open. */
  game: TableGame;
  /** Names the game in a console warning. */
  noun: string;
  watch(roomId: string, on: (s: S) => void, onError: (e: Error) => void): () => void;
  /** What I should do about the state now, if anything; every screen asks. */
  step(state: S, me: string, available: Available, now: number, since: number): Step | null;
  /** Does it. The rules let one write of each kind land, so a refused one is dropped. */
  run(step: Step, state: S, available: Available, now: number, since: number): Promise<void>;
  /** Puts me on a team, opening the lobby if need be. */
  join(team: Team): void;
  /** Draws the game; `back` leaves the screen, and `available` is who can take a turn now. */
  screen(ctx: { back(): void; available: Available }): MatchScreen<S>;
  label(state: S, onTeam: boolean): string;
}

export function createMatchLauncher<S extends RawLobbyState & { turn?: { n: number; k: number; kicker: string } }, Step extends string>(o: MatchOpts<S, Step>): MatchLauncher {
  let state = {} as S;
  let loaded = false;
  let view: RoomView | null = null;
  let screen: MatchScreen<S> | null = null;
  let frame: GameFrame | null = null;
  let acting = false;
  let tried = "";
  let triedAt = 0;

  const watchTable = tableWatch(o.game);
  let here = new Set<string>();
  /** Stands me up from the table; set while the screen is open. */
  let stand: (() => Promise<void>) | null = null;
  let held = false;
  /** When the turn last waited for someone to come back; its time limit runs from then. */
  let since = client.now();

  /** Who can take a turn: at the table and not on a Focus. My own open screen counts before its entry is back. */
  const available: Available = (uid) => (uid === o.me && screen ? view?.members.find((x) => x.uid === uid)?.timer.phase !== "focus" : here.has(uid));
  const draw = () => {
    if (!screen || !view) return;
    held = state.phase === "play" ? !!state.teams?.[o.me] : held && state.phase === "over";
    screen.update(view, state, available);
  };

  /** Every Member's screen runs this: the rules let only one write of each kind land. */
  async function drive() {
    const mine = view?.members.find((m) => m.isMe);
    const now = client.now();
    if (state.turn && (paused(state.teams ?? {}, available) || !available(state.turn.kicker))) since = now;
    if (acting || !mine || mine.presence === "offline") return;
    const step = o.step(state, o.me, available, now, since);
    if (!step) return;
    // The same attempt isn't repeated for a few seconds, even if it is refused.
    const key = `${step}:${state.turn?.n}:${state.turn?.k}:${state.phase}`;
    if (key === tried && now - triedAt < 3000) return;
    tried = key;
    triedAt = now;
    acting = true;
    try {
      await o.run(step, state, available, now, since);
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
    stand = client.sitAtTable(o.roomId, o.game);
    draw();
    s.el.focus({ preventScroll: true });
  }
  function close() {
    screen?.close();
    frame?.close();
    screen = frame = null;
    held = false;
    void stand?.();
    stand = null;
  }

  const stop = o.watch(
    o.roomId,
    (next) => {
      state = next;
      loaded = true;
      draw();
      void drive();
    },
    (e) => console.warn(`${o.noun} data:`, e),
  );

  return {
    open,
    close,
    isOpen: () => !!screen,
    holds: () => held,
    seat: () => (!loaded ? null : state.phase !== "play" ? "lobby" : state.teams?.[o.me] ? "mine" : null),
    playing: () => !!screen && state.phase === "play" && !!state.teams?.[o.me] && !paused(state.teams, available),
    sit() {
      open();
      if (state.phase === "play") return;
      const mine = state.teams?.[o.me];
      if (state.phase !== "lobby" || !mine) o.join(mine ?? savedTeam(state.teams ?? {}));
    },
    update(next) {
      view = next;
      here = watchTable(next.members, client.now());
      draw();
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
