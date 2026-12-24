// The penalty shootout for one open Room: the shared team-game launcher with the shootout's steps and screen.
import { client } from "../client";
import { createMatchLauncher, type MatchLauncher } from "../team-match-launcher";
import type { SoundId } from "../sound-policy";
import { shootoutScreen } from "./game";
import { nextStep, type RawShootout, type Step } from "./play";

export type ShootoutLauncher = MatchLauncher;

export interface ShootoutOpts {
  roomId: string;
  me: string;
  /** The Room stage the game covers; read when it opens, since Pop out moves it. */
  host(): HTMLElement;
  hear(sound: SoundId, by: string): void;
  /** The Member left the screen themselves (Back to Room, Esc), not because the Room closed it. */
  onBack(): void;
}

export function createShootoutLauncher(o: ShootoutOpts): ShootoutLauncher {
  const warn = (what: string) => (e: unknown) => console.warn(`Shootout: ${what}:`, e);
  return createMatchLauncher<RawShootout, Exclude<Step, null>>({
    roomId: o.roomId,
    me: o.me,
    host: o.host,
    onBack: o.onBack,
    title: "Penalty shootout",
    game: "football",
    noun: "Shootout",
    watch: (roomId, on, onError) => client.watchShootout(roomId, on, onError),
    step: nextStep,
    run: async (step, state, available, now) => {
      if (step === "settle") await client.settleShootout(o.roomId, state, available);
      else if (step === "skip") await client.skipShootoutTurn(o.roomId, state, available, now);
      else await client.endShootout(o.roomId, step === "abandon");
    },
    screen: ({ back, available }) =>
      shootoutScreen({
        me: o.me,
        actions: {
          join: (team) => client.chooseShootoutTeam(o.roomId, team).catch(warn("team")),
          start: () => client.startShootout(o.roomId, available).catch(warn("start")),
          kick: (turn, kick) => client.shootoutKick(o.roomId, turn, kick),
          dive: (turn, dive) => client.shootoutDive(o.roomId, turn, dive),
          again: () => client.openShootoutLobby(o.roomId).catch(warn("again")),
          end: () => client.endShootout(o.roomId, true).catch(warn("end")),
          back,
          hear: o.hear,
        },
      }),
    label: (state, mine) => (state.phase === "play" ? (mine ? "Back to the shootout" : "Watch the shootout") : state.phase === "lobby" ? "Join the shootout" : "Penalty shootout"),
  });
}
