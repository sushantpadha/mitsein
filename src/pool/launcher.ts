// Pool for one open Room: the shared team-game launcher with pool's steps and screen.
import { client } from "../client";
import type { SoundId } from "../sound-policy";
import { createMatchLauncher, type MatchLauncher } from "../team-match-launcher";
import { poolScreen } from "./game";
import { nextStep, type RawPool, type Step } from "./play";

export type PoolLauncher = MatchLauncher;

export interface PoolOpts {
  roomId: string;
  me: string;
  /** The Room stage the game covers; read when it opens, since Pop out moves it. */
  host(): HTMLElement;
  hear(sound: SoundId, by: string): void;
  /** The Member left the screen themselves (Back to Room, Esc), not because the Room closed it. */
  onBack(): void;
}

export function createPoolLauncher(o: PoolOpts): PoolLauncher {
  const warn = (what: string) => (e: unknown) => console.warn(`Pool: ${what}:`, e);
  return createMatchLauncher<RawPool, Exclude<Step, null>>({
    roomId: o.roomId,
    me: o.me,
    host: o.host,
    onBack: o.onBack,
    title: "Pool",
    game: "pool",
    noun: "Pool",
    watch: (roomId, on, onError) => client.watchPool(roomId, on, onError),
    step: nextStep,
    run: async (step, state, available, now, since) => {
      if (step === "skip") await client.skipPoolTurn(o.roomId, state, available, now, since);
      else await client.endPool(o.roomId);
    },
    join: (team) => client.choosePoolTeam(o.roomId, team).catch(warn("team")),
    screen: ({ back, available }) =>
      poolScreen({
        me: o.me,
        actions: {
          join: (team) => client.choosePoolTeam(o.roomId, team).catch(warn("team")),
          start: () => client.startPool(o.roomId, available).catch(warn("start")),
          shoot: (state, aim, cue) => client.poolShoot(o.roomId, state, aim, available, cue),
          again: () => client.openPoolLobby(o.roomId).catch(warn("again")),
          end: () => client.endPool(o.roomId, true).catch(warn("end")),
          addTime: () => client.addBreakTime(o.roomId, "pool"),
          now: () => client.now(),
          back,
          hear: o.hear,
        },
      }),
    label: (state, mine) => (state.phase === "play" ? (mine ? "Back to the match" : "Watch the match") : state.phase === "lobby" ? "Join the pool match" : "Pool"),
  });
}
