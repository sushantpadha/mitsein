// The Arcade's minigames on the Room screen: the one lifecycle each game's launcher has, what the screen asks of all of
// them at once, and when "Play minigames" pops their list. Pure; a launcher does the drawing and the writes.
import type { Seat } from "./seats";
import { atArcade, type BreakActivity } from "./timers";
import type { MemberView, RoomView } from "./view-model";

/** In the order the list has them. */
export const ARCADE_GAMES = ["tower", "hop", "pool", "flick"] as const satisfies readonly BreakActivity[];
export type ArcadeGame = (typeof ARCADE_GAMES)[number];

/** A Member whose game Follow may step into. */
type Them = Pick<MemberView, "activity" | "sittings">;

/** One game for one opened Room. */
export interface GameLauncher {
  /** Opens its screen, joining what is going on there. */
  play(): void;
  /** `play`, and takes the seat saved for me. My Break must show the game. */
  sit(): void;
  /** Closes the screen, which isn't the Member leaving. */
  close(): void;
  /** True while its screen is up, waiting or playing. */
  isOpen(): boolean;
  update(view: RoomView): void;
  /** The screen has a match of mine on it, running or just over, so the end of my Break doesn't close it. */
  holds(): boolean;
  /** A match or run of mine is on screen and going, which no card may cover. */
  playing(): boolean;
  /** Taps are moves in it, so the bar under it sends nothing. */
  running(): boolean;
  /** The seat it has for me now (`seats.ts`). */
  seat(): Seat;
  /** What the Arcade's list calls it; `join` when that would join someone else's. */
  label(): { text: string; join?: boolean };
  /** What is new of theirs there, if Follow should only step in for that; null when there is nothing. */
  news?(them: Them): string | number | null;
  dispose(): void;
}

/** Whether a game's screen stays up, with my Break Activity `playing` (none off a Break) or my Break just run out. */
const keeps: Record<ArcadeGame, (playing: BreakActivity | undefined, ranOut: boolean, holds: boolean) => boolean> = {
  tower: (playing, ranOut) => playing === "tower" || ranOut,
  // A Desk Hop run outlasts the Break it started in; it closes only when I pick another Activity.
  hop: (playing) => !playing || playing === "hop",
  pool: (playing, ranOut, holds) => playing === "pool" || (ranOut && holds),
  flick: (playing, ranOut, holds) => playing === "flick" || (ranOut && holds),
};

const isGame = (a: BreakActivity | undefined): a is ArcadeGame => (ARCADE_GAMES as readonly (BreakActivity | undefined)[]).includes(a);

export function createArcade(games: Record<ArcadeGame, GameLauncher>) {
  const all = () => ARCADE_GAMES.map((g) => games[g]);
  /** The game whose screen is up. */
  const current = () => ARCADE_GAMES.find((g) => games[g].isOpen());
  /** What is new of theirs at a game, or null. */
  const news = (them: Them) => all().map((g) => g.news?.(them)).find((n) => n != null) ?? null;
  return {
    games,
    current,
    inGame: () => !!current(),
    playing: () => all().some((g) => g.playing()),
    running: () => all().some((g) => g.running()),
    news,
    /** Follow steps into the game they are at. */
    follow(them: Them) {
      const g = them.activity;
      if (isGame(g) && games[g].news?.(them) !== null) games[g].play();
    },
    update: (view: RoomView) => all().forEach((g) => g.update(view)),
    /** Closes what my timer and Activity have left behind. */
    settle(playing: BreakActivity | undefined, ranOut: boolean) {
      for (const g of ARCADE_GAMES) if (games[g].isOpen() && !keeps[g](playing, ranOut, games[g].holds())) games[g].close();
    },
    close: () => all().forEach((g) => g.close()),
    dispose: () => all().forEach((g) => g.dispose()),
  };
}

/** "Play minigames": walking to the Arcade, and popping the list once my Character stops there. */
export function arcadeList() {
  let asked = false;
  /** Set once my Activity shows the Arcade after I asked; leaving it after that drops the ask. */
  let reached = false;
  /** The Activity I asked from, which is no new pick while the "arcade" write is still landing. */
  let from: BreakActivity | undefined;
  /** The game the menu's "Try it out" asked for. */
  let wanted: ArcadeGame | undefined;
  return {
    /**
     * Asks on a Break: "go" to write the walk there, "there" if I am already, nothing while I am playing. After a reload
     * my Activity can be a game with no screen up (`inGame`): then I go back to the list.
     */
    ask(activity: BreakActivity | undefined, inGame: boolean): "go" | "there" | undefined {
      if (activity !== "arcade" && atArcade(activity) && inGame) return;
      asked = true;
      reached = false;
      from = activity;
      return activity === "arcade" ? "there" : "go";
    },
    /** The walk's write was refused. */
    refused: () => void (asked = false),
    /** Call as the Room changes, with my Break Activity, if I'm on a Break. Gives the list to pop, or the one game. */
    see(playing: BreakActivity | undefined, walking: boolean): { game: ArcadeGame | undefined } | undefined {
      // Kept while the "arcade" write is still landing. The list pops only while I'm at the Arcade still picking;
      // another pick (mine or Follow's) drops the ask.
      if (!playing) asked = false;
      else if (asked && playing === "arcade") {
        reached = true;
        if (walking) return;
        const game = wanted;
        asked = false;
        wanted = undefined;
        return { game };
      } else if (asked && (reached || (atArcade(playing) && playing !== from))) asked = false;
    },
    want: (game: ArcadeGame) => void (wanted = game),
    /** Something else has been used: "Try it out" is off. */
    forget: () => void (wanted = undefined),
  };
}
