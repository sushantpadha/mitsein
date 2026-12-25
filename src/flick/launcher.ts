// Football for one open Room: the shared team-game launcher with its steps and screen.
import { client } from "../client";
import type { SoundId } from "../sound-policy";
import { createMatchLauncher, type MatchLauncher } from "../team-match-launcher";
import { flickScreen } from "./game";
import { nextStep, type RawFlick, type Step } from "./play";

export type FlickLauncher = MatchLauncher;

export interface FlickOpts {
  roomId: string;
  me: string;
  /** The Room stage the game covers; read when it opens, since Pop out moves it. */
  host(): HTMLElement;
  hear(sound: SoundId, by: string): void;
  /** The Member left the screen themselves (Back to Room, Esc), not because the Room closed it. */
  onBack(): void;
}

export function createFlickLauncher(o: FlickOpts): FlickLauncher {
  const warn = (what: string) => (e: unknown) => console.warn(`Football: ${what}:`, e);
  return createMatchLauncher<RawFlick, Exclude<Step, null>>({
    roomId: o.roomId,
    me: o.me,
    host: o.host,
    onBack: o.onBack,
    title: "Table Football",
    game: "flick",
    noun: "Table Football",
    watch: (roomId, on, onError) => client.watchFlick(roomId, on, onError),
    step: nextStep,
    run: async (step, state, available, now, since) => {
      if (step === "skip") await client.skipFlickTurn(o.roomId, state, available, now, since);
      else await client.endFlick(o.roomId);
    },
    join: (team) => client.chooseFlickTeam(o.roomId, team).catch(warn("team")),
    screen: ({ back, available }) =>
      flickScreen({
        me: o.me,
        actions: {
          join: (team) => client.chooseFlickTeam(o.roomId, team).catch(warn("team")),
          start: () => client.startFlick(o.roomId, available).catch(warn("start")),
          shoot: (state, pid, aim) => client.flickShoot(o.roomId, state, pid, aim, available),
          again: () => client.openFlickLobby(o.roomId).catch(warn("again")),
          end: () => client.endFlick(o.roomId, true).catch(warn("end")),
          addTime: () => client.addBreakTime(o.roomId, "flick"),
          now: () => client.now(),
          back,
          hear: o.hear,
        },
      }),
    label: (state, mine) => (state.phase === "play" ? (mine ? "Back to the match" : "Watch the match") : state.phase === "lobby" ? "Join Table Football" : "Table Football"),
  });
}
