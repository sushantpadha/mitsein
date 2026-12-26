// The Tower for one open Room: it has no lobby and no seat, only its screen while I'm at it.
import type { GameLauncher } from "./arcade";
import { client } from "./client";
import { openGameFrame, type GameFrame } from "./game-frame";
import { towerRoom, type TowerRoom } from "./tower-room";
import type { RoomView } from "./view-model";

export function createTowerLauncher(o: {
  roomId: string;
  me: string;
  /** The Room stage the game covers; read when it opens, since Pop out moves it. */
  host(): HTMLElement;
  /** The Member left the screen themselves (Back to Room, Esc), not because the Room closed it. */
  onBack(): void;
}): GameLauncher {
  let view: RoomView | null = null;
  let open: { card: TowerRoom; frame: GameFrame } | null = null;
  const draw = () => open && view && (open.frame.update(view), open.card.update(view));
  function close() {
    open?.card.close();
    open?.frame.close();
    open = null;
  }
  function play() {
    if (open) return;
    const frame = openGameFrame(o.host(), { title: "Tower", game: "tower", onBack: () => (close(), o.onBack()) });
    const card = towerRoom({ me: o.me, write: (t) => client.writeTower(o.roomId, t), addTime: () => client.addBreakTime(o.roomId, "tower") });
    frame.body.append(card.el);
    open = { card, frame };
    draw();
    card.el.focus();
  }
  return {
    play,
    sit: play,
    close,
    isOpen: () => !!open,
    update: (next) => void ((view = next), draw()),
    holds: () => false,
    playing: () => false,
    running: () => false,
    seat: () => null,
    label: () => ({ text: "Tower" }),
    dispose: close,
  };
}
