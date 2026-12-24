// The penalty shootout for one open Room: it watches the shootout's state, keeps the match moving whoever has the
// screen open (settling a shot, handing on a stuck turn, ending a match with an empty team), and opens the game screen.
import { client } from "../client";
import { openGameFrame, type GameFrame } from "../game-frame";
import type { SoundId } from "../sound-policy";
import type { RoomView } from "../view-model";
import { shootoutScreen, type ShootoutScreen } from "./game";
import { nextStep, type Available, type RawShootout } from "./play";

export interface ShootoutLauncher {
  /** Opens the game screen: the lobby, or the match to watch or play. */
  open(): void;
  close(): void;
  isOpen(): boolean;
  update(view: RoomView): void;
  /** What the Football's popup offers. */
  label(): string;
  dispose(): void;
}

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
  let state: RawShootout = {};
  let view: RoomView | null = null;
  let screen: ShootoutScreen | null = null;
  let frame: GameFrame | null = null;
  let acting = false;
  let tried = "";
  let triedAt = 0;

  /** Who can take a turn: here and not on a Focus. */
  const available: Available = (uid) => {
    const m = view?.members.find((x) => x.uid === uid);
    return !!m && m.presence !== "offline" && m.timer.phase !== "focus";
  };
  const warn = (what: string) => (e: unknown) => console.warn(`Shootout: ${what}:`, e);

  /** Every Member's screen runs this: the rules let only one write of each kind land. */
  async function drive() {
    const mine = view?.members.find((m) => m.isMe);
    if (acting || !mine || mine.presence === "offline") return;
    const now = client.now();
    const step = nextStep(state, o.me, available, now);
    if (!step) return;
    // The same attempt isn't repeated for a few seconds, even if it is refused.
    const key = `${step}:${state.turn?.n}:${state.turn?.k}:${state.phase}`;
    if (key === tried && now - triedAt < 3000) return;
    tried = key;
    triedAt = now;
    acting = true;
    try {
      if (step === "settle") await client.settleShootout(o.roomId, state, available);
      else if (step === "skip") await client.skipShootoutTurn(o.roomId, state, available, now);
      else await client.endShootout(o.roomId, step === "abandon");
    } catch {
      // Another screen got there first.
    } finally {
      acting = false;
    }
  }

  function open() {
    if (screen || !view) return;
    const f = (frame = openGameFrame(o.host(), { title: "Penalty shootout", game: "football", onBack: () => (close(), o.onBack()) }));
    const s = (screen = shootoutScreen({
      me: o.me,
      actions: {
        join: (team) => client.chooseShootoutTeam(o.roomId, team).catch(warn("team")),
        start: () => client.startShootout(o.roomId, available).catch(warn("start")),
        kick: (turn, kick) => client.shootoutKick(o.roomId, turn, kick),
        dive: (turn, dive) => client.shootoutDive(o.roomId, turn, dive),
        again: () => client.openShootoutLobby(o.roomId).catch(warn("again")),
        end: () => client.endShootout(o.roomId, true).catch(warn("end")),
        back: () => (close(), o.onBack()),
        hear: o.hear,
      },
    }));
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

  const stop = client.watchShootout(
    o.roomId,
    (next) => {
      state = next;
      if (view) screen?.update(view, state, available);
      void drive();
    },
    (e) => console.warn("Shootout data:", e),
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
    label() {
      const mine = !!state.teams?.[o.me];
      return state.phase === "play" ? (mine ? "Back to the shootout" : "Watch the shootout") : state.phase === "lobby" ? "Join the shootout" : "Penalty shootout";
    },
    dispose() {
      stop();
      close();
    },
  };
}
