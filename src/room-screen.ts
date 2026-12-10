// The Room screen: header, the scaled Room scene and (later) panels.
import type { User } from "firebase/auth";
import { h } from "./dom";
import { client } from "./firebase";
import { fitScale, renderScene, ROOM_H, ROOM_W } from "./room-scene";
import { roomView, type RoomView } from "./view-model";

export const shareLink = (joinKey: string) => `${location.origin}${location.pathname}#/j/${joinKey}`;

export function openRoom(root: HTMLElement, roomId: string, me: User, opts: { gone(): void }) {
  let view: RoomView | null = null;
  const title = h("h1", { class: "room-name" });
  const copy = h("button", { class: "btn small", onclick: () => view && navigator.clipboard?.writeText(shareLink(view.joinKey)) }, "Copy link");
  const stage = h("div", { class: "stage" });
  const screen = h("div", { class: "room-screen" }, h("header", { class: "room-header" }, h("a", { class: "btn small", href: "#/", "aria-label": "My Rooms" }, "◂"), title, copy), stage);
  root.append(screen);

  const fit = () => {
    const box = stage.firstElementChild as HTMLElement | null;
    if (!box) return;
    const k = fitScale(stage.clientWidth, stage.clientHeight);
    box.style.setProperty("--scene-w", `${ROOM_W * k}px`);
    box.style.setProperty("--scene-h", `${ROOM_H * k}px`);
    (box.firstElementChild as HTMLElement).style.transform = `scale(${k})`;
  };
  const ro = new ResizeObserver(fit);
  ro.observe(stage);

  const render = () => {
    if (!view) return;
    title.textContent = view.name;
    stage.replaceChildren(h("div", { class: "scene-box" }, renderScene(view)));
    fit();
  };

  const stop = client.subscribe(
    roomId,
    (s) => {
      if (!s.room?.members?.[me.uid]) return opts.gone();
      view = roomView(s, me.uid, Date.now());
      render();
    },
    () => opts.gone(),
  );

  return () => {
    stop();
    ro.disconnect();
  };
}
