// The game screen: one frame for every minigame, laid over the Room stage
// while a game is open. Header with the game's name, its players and Back
// to Room; the body is the game's own 176x144 stage.
import { onBack } from "./back";
import { h } from "./dom";
import { characterSprite } from "./room-scene";
import type { BreakActivity } from "./timers";
import type { RoomView } from "./view-model";

/** Sent to the stage as a game screen comes or goes, so the Room can put its bar under it at once. */
export const GAME_SCREEN = "gamescreen";

export interface GameFrame {
  /** Where the game mounts; positioned, fills the frame below the header. */
  body: HTMLElement;
  /** Shows the Members on a Break with this game as their Activity, or at its table. */
  update(view: RoomView): void;
  /** Removes the frame. Doesn't call `onBack`. */
  close(): void;
}

export function openGameFrame(stage: HTMLElement, o: { title: string; game: BreakActivity; onBack(): void }): GameFrame {
  const players = h("div", { class: "game-players", role: "list", "aria-label": "Players" });
  const back = h("button", { class: "btn small", onclick: () => o.onBack() }, "◂ Back to Room");
  const body = h("div", { class: "game-body" });
  const el = h(
    "div",
    { class: "game-frame", role: "dialog", "aria-label": o.title, onkeydown: (e: KeyboardEvent) => e.key === "Escape" && (e.stopPropagation(), o.onBack()) },
    h("div", { class: "game-head" }, back, h("h2", { class: "game-title" }, o.title), players),
    body,
  );
  stage.append(el);
  const offBack = onBack(() => o.onBack());
  stage.dispatchEvent(new Event(GAME_SCREEN));
  let key = "";
  return {
    body,
    update(view) {
      const ms = view.members.filter((m) => m.tables.some((t) => t === o.game) || (m.timer.phase === "break" && m.activity === o.game));
      const next = JSON.stringify(ms.map((m) => [m.uid, m.name, m.character]));
      if (next === key) return;
      key = next;
      players.replaceChildren(
        ...ms.map((m) => h("span", { class: `game-player${m.isMe ? " me" : ""}`, role: "listitem" }, h("span", { class: "game-player-art" }, characterSprite(m.character)), m.isMe ? "You" : m.name)),
      );
    },
    close() {
      offBack();
      el.remove();
      stage.dispatchEvent(new Event(GAME_SCREEN));
    },
  };
}
