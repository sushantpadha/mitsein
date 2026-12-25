// What a running Focus says: whole minutes, rounded up, on the sign, the cards, the panel and the tab title, and the
// question before ending one early. Pure.
import type { Timer } from "./timers";

const MIN = 60_000;

/** The minutes a Focus has left, as everything says them: never 0 while it runs. */
export const wholeMin = (ms: number) => Math.max(1, Math.ceil(ms / MIN));

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
/** A Focus with no end, by how long it has run. */
export const countingText = (openMs: number) => `${Math.floor(openMs / MIN)} min and counting`;
/** "Focus 21 min", or a Break's "Break 4:59". */
export const timerText = (t: { phase: string; leftMs: number; openMs?: number }) =>
  t.openMs !== undefined ? `Focus ${countingText(t.openMs)}` : t.phase === "focus" ? `Focus ${wholeMin(t.leftMs)} min` : t.phase === "break" ? `Break ${clock(t.leftMs)}` : "";

/** As much of a Member as these need. */
interface Timed {
  name: string;
  isMe: boolean;
  /** When their running Focus began. */
  focusSince?: number;
  timer: Pick<Timer, "phase" | "leftMs" | "endsAt" | "openMs">;
}

export interface Sign {
  /** "21 min", or "38 min and counting" with no end set. */
  text: string;
  /** How much of my Focus is left, 0..1; absent with no end set. */
  left?: number;
  /** "Bob has 13 min": with two in the Room, while their time differs from mine. */
  other?: string;
}

/** The sign over the Room, or null outside a Focus of mine. */
export function signOf(members: Timed[]): Sign | null {
  const me = members.find((m) => m.isMe);
  if (me?.timer.phase !== "focus") return null;
  const { leftMs, endsAt = 0 } = me.timer;
  const length = endsAt - (me.focusSince ?? endsAt - leftMs);
  const them = members.length === 2 ? members.find((m) => !m.isMe) : undefined;
  // Ends within a minute of each other are the same time: a few seconds apart would show and hide the line each minute.
  const differs = them?.timer.phase === "focus" && Math.abs(them.timer.endsAt! - endsAt) >= MIN;
  const open = me.timer.openMs, theirs = them?.timer.openMs;
  const other = !differs ? undefined : theirs !== undefined ? `${them.name}: ${countingText(theirs)}` : `${them.name} has ${wholeMin(them.timer.leftMs)} min`;
  return open !== undefined ? { text: countingText(open), other } : { text: `${wholeMin(leftMs)} min`, left: Math.min(1, leftMs / length), other };
}

/** Whose Focus "Focus with" joins: `target`'s own if they have one, else anyone's. None during mine, which it would replace. */
export function focusToJoin<M extends { uid: string; isMe: boolean; timer: Pick<Timer, "phase" | "joinedFocusOf"> }>(members: M[], target?: string | null) {
  if (members.some((m) => m.isMe && m.timer.phase === "focus")) return undefined;
  const focusing = members.filter((m) => !m.isMe && m.timer.phase === "focus" && !m.timer.joinedFocusOf);
  return focusing.find((m) => m.uid === target) ?? focusing[0];
}

/** The tab's title; `done` while the card for a Focus of mine is waiting. The unread count goes in front (notifier.ts). */
export const tabTitle = (room: string, mine: Pick<Timer, "phase" | "leftMs" | "openMs"> | undefined, done: boolean) =>
  mine?.phase === "focus" ? `${mine.openMs === undefined ? wholeMin(mine.leftMs) : Math.floor(mine.openMs / MIN)} min · ${room}` : done ? `Focus done · ${room}` : `${room} · Mitsein`;

/** The question before ending my Focus early, and who carries on. Null with under a minute left, or with no end to be early for: then it isn't asked. */
export function askWords(members: Timed[]) {
  const me = members.find((m) => m.isMe);
  if (me?.timer.phase !== "focus" || me.timer.leftMs < MIN || me.timer.openMs !== undefined) return null;
  const min = wholeMin(me.timer.leftMs);
  const names = members.filter((m) => !m.isMe && m.timer.phase === "focus").map((m) => m.name);
  return {
    ask: `End your Focus with ${min} minute${min === 1 ? "" : "s"} left?`,
    others: names.length ? `${new Intl.ListFormat("en-GB").format(names)} ${names.length > 1 ? "carry" : "carries"} on with their Focus either way.` : "",
  };
}
