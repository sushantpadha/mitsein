// The Arcade's games as one list (arcade.ts): which screens stay up, which one Follow steps into, and when
// "Play minigames" pops the list. The launchers are stand-ins.
import { describe, expect, it, vi } from "vitest";
import { ARCADE_GAMES, arcadeList, createArcade, type ArcadeGame, type GameLauncher } from "../src/arcade";

function fake(over: Partial<GameLauncher> = {}) {
  let open = false;
  const game = {
    play: vi.fn(() => void (open = true)),
    sit: vi.fn(),
    close: vi.fn(() => void (open = false)),
    dispose: vi.fn(),
    update: vi.fn(),
    isOpen: () => open,
    holds: () => false,
    playing: () => false,
    running: () => false,
    seat: () => null,
    label: () => ({ text: "" }),
    ...over,
  };
  return game;
}
const four = (over: Partial<Record<ArcadeGame, Partial<GameLauncher>>> = {}) => {
  const games = Object.fromEntries(ARCADE_GAMES.map((g) => [g, fake(over[g])])) as Record<ArcadeGame, ReturnType<typeof fake>>;
  return { games, arcade: createArcade(games) };
};
const openAll = (games: Record<ArcadeGame, GameLauncher>) => ARCADE_GAMES.forEach((g) => games[g].play());
const up = (games: Record<ArcadeGame, GameLauncher>) => ARCADE_GAMES.filter((g) => games[g].isOpen());

describe("which game screens stay up", () => {
  const stays = (playing: Parameters<ReturnType<typeof four>["arcade"]["settle"]>[0], ranOut: boolean, holds = false) => {
    const { games, arcade } = four({ pool: { holds: () => holds }, flick: { holds: () => holds } });
    openAll(games);
    arcade.settle(playing, ranOut);
    return up(games);
  };
  it("is the one for my Break Activity, and Desk Hop only goes when I pick another", () => {
    expect(stays("tower", false)).toEqual(["tower"]);
    expect(stays("pool", false)).toEqual(["pool"]);
    expect(stays("hop", false)).toEqual(["hop"]);
    expect(stays("couch", false)).toEqual([]);
  });
  it("leaves a run of Desk Hop on whatever my timer does", () => {
    expect(stays(undefined, false)).toEqual(["hop"]);
  });
  it("keeps the Tower, and a match of mine, when my Break runs out", () => {
    expect(stays(undefined, true)).toEqual(["tower", "hop"]);
    expect(stays(undefined, true, true)).toEqual(["tower", "hop", "pool", "flick"]);
  });
  it("doesn't close what isn't open", () => {
    const { games, arcade } = four();
    arcade.settle("couch", false);
    for (const g of ARCADE_GAMES) expect(games[g].close).not.toHaveBeenCalled();
  });
});

describe("the games as one", () => {
  it("say which screen is up, and whether anything on it may not be covered", () => {
    const { games, arcade } = four({ flick: { playing: () => true }, hop: { running: () => true } });
    expect([arcade.current(), arcade.inGame()]).toEqual([undefined, false]);
    games.flick.play();
    expect([arcade.current(), arcade.inGame(), arcade.playing(), arcade.running()]).toEqual(["flick", true, true, true]);
  });

  it("are each drawn, closed and disposed of", () => {
    const { games, arcade } = four();
    arcade.update({} as never);
    arcade.close();
    arcade.dispose();
    for (const g of ARCADE_GAMES) expect([games[g].update, games[g].close, games[g].dispose].map((f) => vi.mocked(f).mock.calls.length)).toEqual([1, 1, 1]);
  });

  it("step Follow into theirs, but into Desk Hop only when there is a run or a wait of theirs", () => {
    let news: string | null = null;
    const { games, arcade } = four({ hop: { news: () => news } });
    arcade.follow({ activity: "tower", sittings: {} });
    arcade.follow({ activity: "hop", sittings: {} });
    arcade.follow({ activity: "couch", sittings: {} });
    expect(up(games)).toEqual(["tower"]);
    expect(arcade.news({ activity: "hop", sittings: {} })).toBeNull();
    news = "-abc";
    expect(arcade.news({ activity: "hop", sittings: {} })).toBe("-abc");
    arcade.follow({ activity: "hop", sittings: {} });
    expect(up(games)).toEqual(["tower", "hop"]);
  });
});

describe("Play minigames", () => {
  it("walks to the Arcade, and pops the list once I stop there", () => {
    const list = arcadeList();
    expect(list.ask("couch", false)).toBe("go");
    // The write is still landing.
    expect(list.see("couch", false)).toBeUndefined();
    expect(list.see("arcade", true)).toBeUndefined();
    expect(list.see("arcade", false)).toEqual({ game: undefined });
    expect(list.see("arcade", false)).toBeUndefined();
  });

  it("is there at once when I am already at the Arcade", () => {
    const list = arcadeList();
    expect(list.ask("arcade", false)).toBe("there");
    expect(list.see("arcade", false)).toEqual({ game: undefined });
  });

  it("does nothing while I am playing, and goes back to the list from a game with no screen", () => {
    expect(arcadeList().ask("pool", true)).toBeUndefined();
    expect(arcadeList().ask("pool", false)).toBe("go");
  });

  it("is dropped by another pick, by the end of my Break, or by a refused write", () => {
    const picked = (then: (l: ReturnType<typeof arcadeList>) => void) => {
      const list = arcadeList();
      list.ask("couch", false);
      then(list);
      return list.see("arcade", false);
    };
    expect(picked((l) => l.see("tower", false))).toBeUndefined();
    expect(picked((l) => (l.see("arcade", true), l.see("couch", true)))).toBeUndefined();
    expect(picked((l) => l.see(undefined, false))).toBeUndefined();
    expect(picked((l) => l.refused())).toBeUndefined();
  });

  it("gives the game Try it out asked for, once, unless something else is used meanwhile", () => {
    const list = arcadeList();
    list.want("hop");
    list.ask("arcade", false);
    expect(list.see("arcade", false)).toEqual({ game: "hop" });
    list.ask("arcade", false);
    expect(list.see("arcade", false)).toEqual({ game: undefined });
    list.want("hop");
    list.forget();
    list.ask("arcade", false);
    expect(list.see("arcade", false)).toEqual({ game: undefined });
  });
});
