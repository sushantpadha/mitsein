// The mark over the Games table: it is my move, a friend is waiting for someone to sit down, or a game of mine ended
// while I was out. Never during my Focus. Which endings I have seen is kept on the device.
import { pix } from "../assets";
import { h, svg } from "../dom";
import type { RoomView } from "../view-model";
import { tableCall, type Call } from "./game";
import "./table.css";

const key = (roomId: string, uid: string) => `mitsein:table:${uid}:${roomId}`;
/** When the last game whose end this device has shown me was finished. */
export function seenGame(roomId: string, uid: string) {
  try {
    return Number(localStorage.getItem(key(roomId, uid))) || 0;
  } catch {
    return 0;
  }
}
export function sawGame(roomId: string, uid: string, at: number) {
  try {
    localStorage.setItem(key(roomId, uid), String(at));
  } catch {}
}

/** The `gameSig` of the last result this device has shown me. */
export function seenResult(roomId: string, uid: string) {
  try {
    return localStorage.getItem(`${key(roomId, uid)}:result`) ?? "";
  } catch {
    return "";
  }
}
export function sawResult(roomId: string, uid: string, sig: string) {
  try {
    localStorage.setItem(`${key(roomId, uid)}:result`, sig);
  } catch {}
}

const BUBBLE = pix(["ooooooo", "oyyyyyo", "oyykyyo", "oyykyyo", "oyykyyo", "oyyyyyo", "oyykyyo", "oyyyyyo", "ooooooo", "..oyo..", "...o..."], { y: "#ffd34d", k: "#3a2418" });
const says: Record<Call, string> = { turn: "your turn", waiting: "a friend is waiting to play", over: "your game has ended" };

/** Draws `table`'s mark and name for `view`. */
export function tableMark(table: HTMLElement, view: RoomView) {
  const me = view.members.find((m) => m.isMe);
  const call = !me || me.timer.phase === "focus" ? undefined : tableCall(view.gamesTable, me.uid, new Set(view.members.map((m) => m.uid)), seenGame(view.roomId, me.uid));
  const mark = table.querySelector(".table-mark");
  if (call && !mark) table.append(h("i", { class: "table-mark", "aria-hidden": "true" }, svg(BUBBLE)));
  else if (!call) mark?.remove();
  const label = call ? `Games table, ${says[call]}` : "Games table";
  if (table.getAttribute("aria-label") !== label) table.setAttribute("aria-label", label);
}
