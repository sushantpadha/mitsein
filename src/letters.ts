// Letters: what one is and when it opens. Pure.
import { addDays, dayOf, zoneOr } from "./calendar";

export const LETTER_MAX = 500;
/** A Letter is at least this long on its way. The rules hold to it too (and to 3 days at most). */
export const LETTER_WAIT = 4 * 60 * 60_000;
/** The hour it opens, on the reader's clock. */
const OPENS_HOUR = 6;

/** Stored at `letters/$room/$reader/envelopes/$id`: all the reader may know before it opens. */
export interface Envelope {
  from: string;
  sentAt: number;
  opensAt: number;
}
/** A Pantry item as it was when enclosed: all its fields, such as a fish's `size`. */
export interface Enclosed {
  id: string;
  kind: string;
  by: string;
  at: number;
  size?: number;
  gift?: true;
}
/** Stored at `letters/$room/$reader/bodies/$id`, which the database refuses until the Envelope's `opensAt`. */
export interface LetterBody {
  text: string;
  item?: Enclosed;
}

/** A Letter being written. `to` is "" until it has something in it, or someone is picked. */
export interface Draft {
  to: string;
  text: string;
  item?: string;
}
export const emptyDraft = (): Draft => ({ to: "", text: "", item: undefined });
/** Where this device keeps `uid`'s unsent Letter in a Room. */
export const draftKey = (roomId: string, uid: string) => `mitsein:letter:${roomId}:${uid}`;
/**
 * Who the form shows, of `others`; "" asks me to choose. Only a draft with nothing in it takes someone by itself, so
 * words never change hands when a Member leaves.
 */
export const recipientFor = (d: Draft, others: string[]) => (d.to ? (others.includes(d.to) ? d.to : "") : d.text || d.item ? "" : (others[0] ?? ""));
/** `d` after `change`, its recipient fixed as the one `shown` once there is something in it. */
export function edited(d: Draft, change: Partial<Draft>, shown: string): Draft {
  const next = { ...d, ...change };
  if (!next.to && (next.text || next.item)) next.to = shown;
  return next;
}

/** One of my Letters as I see it: never what it says. */
export interface LetterView extends Envelope {
  id: string;
  fromName: string;
  /** Its opening time has passed, so it can be read. */
  arrived: boolean;
  /** I have opened it. */
  read: boolean;
  /** Arrived, unread, and not dismissed from my Inbox. */
  inbox: boolean;
}

/** My Letters, latest opening first. */
export function lettersView(envelopes: Record<string, Envelope> | undefined, read: Record<string, true> | undefined, name: (uid: string) => string, now: number, clearedAt: number): LetterView[] {
  return Object.entries(envelopes ?? {})
    .map(([id, e]) => {
      const arrived = e.opensAt <= now, seen = !!read?.[id];
      return { ...e, id, fromName: name(e.from), arrived, read: seen, inbox: arrived && !seen && e.opensAt > clearedAt };
    })
    .sort((a, b) => b.opensAt - a.opensAt || (a.id < b.id ? 1 : -1));
}

const clocks = new Map<string, Intl.DateTimeFormat>();
/** How far `tz`'s wall clock is ahead of UTC at `at`, in ms. */
function offset(at: number, tz: string): number {
  let f = clocks.get(tz);
  if (!f) clocks.set(tz, (f = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })));
  const p: Record<string, number> = {};
  for (const { type, value } of f.formatToParts(at)) p[type] = Number(value);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(at / 1000) * 1000;
}

/** When `day` ("YYYY-MM-DD") reaches `hour` o'clock in `tz`. */
function atHour(day: string, hour: number, tz: string): number {
  const wall = Date.parse(`${day}T00:00:00Z`) + hour * 3_600_000;
  // The offset a day's clock change leaves at that hour, found by looking again from the first guess.
  return wall - offset(wall - offset(wall, tz), tz);
}

/** The next 06:00 in `tz` that is at least four hours after `now`. An unknown zone counts as UTC. */
export function opensAt(now: number, tz: string): number {
  const zone = zoneOr(tz), earliest = now + LETTER_WAIT;
  let day = dayOf(now, zone);
  let at = atHour(day, OPENS_HOUR, zone);
  while (at < earliest) at = atHour((day = addDays(day, 1)), OPENS_HOUR, zone);
  return at;
}
