// Opt-in alerts about the Room, beyond Actions: who comes Online, starts a Break or invites me.
// `roomAlerts` is pure; the per-device choices live in localStorage, like Sounds.
import type { RoomView } from "./view-model";

export type AlertKind = "online" | "break" | "invite" | "letter";
export type AlertPrefs = Record<AlertKind, boolean>;
export const alertLabels: Record<AlertKind, string> = { online: "comes Online", break: "starts a Break", invite: "invites me to a Break or a game", letter: "writes me a Letter that arrives" };
/** An Offline gap shorter than this (a dropped connection) doesn't alert when they come back. */
export const ONLINE_GAP = 5 * 60_000;
const KEY = "mitsein.alerts";
const none: AlertPrefs = { online: false, break: false, invite: false, letter: false };

/** What to alert about, going from `prev` to `next`. Nothing on the first view (`prev` null). */
export function roomAlerts(prev: RoomView | null, next: RoomView, prefs: AlertPrefs, now: number): string[] {
  if (!prev) return [];
  const out: string[] = [];
  // Only one I saw on its way: the first look at my Letters is history.
  if (prefs.letter)
    for (const l of next.letters) if (l.arrived && !l.read && prev.letters.some((p) => p.id === l.id && !p.arrived)) out.push(`A Letter from ${l.fromName} has arrived`);
  const invited = new Set<string>();
  if (prefs.invite)
    for (const i of next.invitations)
      if (!prev.invitations.some((p) => p.host === i.host && p.endsAt === i.endsAt)) {
        invited.add(i.host);
        out.push(`${i.hostName} invites you to a Break`);
      }
  for (const m of next.members) {
    const was = prev.members.find((p) => p.uid === m.uid);
    if (m.isMe || !was) continue;
    if (prefs.online && was.presence === "offline" && m.presence !== "offline" && (was.lastSeen === undefined || now - was.lastSeen >= ONLINE_GAP)) out.push(`${m.name} is Online`);
    const newBreak = m.timer.phase === "break" && (was.timer.phase !== "break" || was.timer.endsAt !== m.timer.endsAt);
    if (prefs.break && newBreak && !invited.has(m.uid)) out.push(`${m.name} started a Break`);
  }
  return out;
}

export function loadAlertPrefs(): AlertPrefs {
  try {
    return { ...none, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { ...none };
  }
}

export function saveAlertPrefs(p: AlertPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {}
}
