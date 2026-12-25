// Rounds of Focus (#127): the card that offers the next one or a friend's, two people starting at once, and how many were
// in a row. Pure; round-cards.ts draws, and nothing here starts anything by itself.
import { wholeMin } from "./focus-sign";
import { roundBreakOf, type RawTimer, type Timer } from "./timers";
import { runFrom, type Span } from "./together";

const MIN = 60_000;
/** Two Focuses started this close together become one. */
export const SAME_START = MIN;
/** How long after my Break the next Focus is offered. */
export const NEXT_FOR = 60 * MIN;
/** A friend's Focus with less left isn't offered. */
export const JOIN_MIN = 2 * MIN;
/** Focuses with a longer gap between them aren't in a row: a longer Break ends the row. */
export const ROW_GAP = 15 * MIN;
/** From this much Focus in a row, the end card offers a longer Break. */
export const ROW_LONG = 100 * MIN;
/** A Focus shorter than this isn't counted as one of the row. */
const ROW_LEAST = 5 * MIN;

/** The lengths offered above Start Focus. */
export const presets = [{ focus: 25, rest: 5 }, { focus: 50, rest: 10 }];

export interface Rounder {
  uid: string;
  name: string;
  isMe: boolean;
  manualAway?: boolean;
  presence?: string;
  focusSince?: number;
  timer: Pick<Timer, "phase" | "leftMs" | "endsAt" | "openMs" | "joinedFocusOf">;
}

export interface RoundCard {
  /** What "Not now" answers: `ids[0]` is this very card. */
  ids: string[];
  text: string;
  /** Whose Focus to join, or none to start my own. */
  host?: string;
  yes: string;
  no: string;
}

/** When my last Break ran out, if it did. */
function breakOver(raw: RawTimer | undefined, now: number): number | undefined {
  if (raw?.endsAt === undefined || raw.phase === "none" || raw.open) return undefined;
  const end = raw.phase === "break" ? raw.endsAt : raw.endsAt + roundBreakOf(raw) * MIN;
  return end <= now ? end : undefined;
}

/**
 * The card to show me, or none: a friend's Focus to join, else my Break being over. In a match only a friend's Focus is
 * said, and the match goes on. Nothing during a Focus of mine, or while I've set myself Away.
 */
export function roundCard(o: { members: Rounder[]; raw?: RawTimer; now: number; answered: string[]; following?: string | null; playing: boolean; noEnd: boolean }): RoundCard | undefined {
  const me = o.members.find((m) => m.isMe);
  if (!me || me.manualAway || me.timer.phase === "focus") return undefined;
  const over = me.timer.phase === "none" ? breakOver(o.raw, o.now) : undefined;
  const mine = over !== undefined && o.now - over < NEXT_FOR ? `break ${over}` : undefined;
  const host = o.members.find(
    (m) =>
      // Following them joins it without asking, but never out of a match.
      !m.isMe && (o.playing || o.following !== m.uid) && m.presence !== "offline" && m.timer.phase === "focus" && !m.timer.joinedFocusOf && m.timer.leftMs >= JOIN_MIN && !o.answered.includes(`focus ${m.uid} ${m.focusSince}`),
  );
  if (host) {
    const started = `${host.name} started a Focus${host.timer.openMs === undefined || o.playing ? "." : " with no end set."}`;
    const left = host.timer.openMs === undefined ? ` There are ${wholeMin(host.timer.leftMs)} minutes left.` : "";
    return {
      // Not now to a Focus is not now to the next round too.
      ids: [`focus ${host.uid} ${host.focusSince}`, ...(mine ? [mine] : [])],
      text: o.playing ? started : started + left,
      host: host.uid,
      yes: o.playing ? "Join" : `Focus with ${host.name}`,
      no: o.playing ? "Play on" : "Not now",
    };
  }
  if (!mine || o.playing || o.answered.includes(mine)) return undefined;
  const min = o.raw!.focusMin;
  return { ids: [mine], text: `Your Break is over. Ready for another ${o.noEnd ? "Focus" : min === 1 ? "minute" : `${min} minutes`}?`, yes: "Start Focus", no: "Not now" };
}

/**
 * Whose Focus mine should be: one that began up to a minute before `at`, the earliest if there are several. Asked as I
 * press Start, and again of my own Focus's start, since two presses can cross on their way. Of two that began at the
 * same moment the lower uid's stands, so both screens agree.
 */
export function startToShare(members: Rounder[], at: number, me?: string): string | undefined {
  return members
    .filter((m) => !m.isMe && m.timer.phase === "focus" && !m.timer.joinedFocusOf && m.focusSince !== undefined && at - m.focusSince <= SAME_START && (m.focusSince < at || (m.focusSince === at && (me === undefined || m.uid < me))))
    .sort((a, b) => a.focusSince! - b.focusSince! || (a.uid < b.uid ? -1 : 1))[0]?.uid;
}
/** The Focus mine should move to because the two presses crossed; only just after mine began. */
export function crossedStart(members: Rounder[], now: number): string | undefined {
  const me = members.find((m) => m.isMe);
  if (me?.timer.phase !== "focus" || me.timer.joinedFocusOf || me.focusSince === undefined || now - me.focusSince > SAME_START) return undefined;
  return startToShare(members, me.focusSince, me.uid);
}

/** My Focuses up to the one ending at `end`, with only short gaps between them: how many, and their length in all. */
export function inARow(spans: Span[], end: number): { count: number; ms: number } {
  // Entries that run into one another are one Focus.
  const runs = new Map<number, number>();
  for (const x of spans) if (x.e <= end) runs.set(runFrom(spans, x.s), Math.max(runs.get(runFrom(spans, x.s)) ?? 0, x.e));
  let count = 0, ms = 0, before = end;
  for (const [s, e] of [...runs].sort((a, b) => b[1] - a[1])) {
    if (e - s < ROW_LEAST) continue;
    if (before - e > ROW_GAP) break;
    (count++, (ms += e - s), (before = s));
  }
  return { count, ms };
}
const NUMBERS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** The end card's line that offers a longer Break, or "". */
export function rowWords({ count, ms }: { count: number; ms: number }): string {
  if (ms < ROW_LONG) return "";
  return `${count > 1 ? `That makes ${NUMBERS[count] ?? count} in a row` : "That was a long one"}, so stay a while longer if you like.`;
}
