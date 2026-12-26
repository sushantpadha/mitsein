// The end of a Focus (#126): which of mine ran to its end, what the card says of it, and when it shows. Pure but for
// the storage passed in; focus-ui.ts draws it. Nothing is stored in the database.
import { animals, species } from "./content/animals";
import { cropOf } from "./content/crops";
import { goods } from "./content/goods";
import { raise, type RawAnimal } from "./farm/growth";
import { growCrop, type PlotView, type Sky } from "./garden/growth";
import type { RawRoom } from "./room-client";
import { inARow, rowWords } from "./rounds";
import { DEFAULT_BREAK_MIN, roundBreakOf, type RawTimer, timersNow } from "./timers";
import { focusMinutes, runFrom, togetherTime, type FocusLog } from "./together";
import type { RoomView } from "./view-model";

const MIN = 60_000;
/** A shorter Focus gets no card. */
export const CARD_MIN = 5;
/** How long the card waits for the Focus logs of those who finished with me, so that what grew includes their minutes. */
export const SETTLE_MS = 5000;
/** A log entry lands a write before the Room's total moves for it, so the card gives the total that long. */
export const GRACE_MS = 1000;

export interface EndCard {
  /** When the Focus ended, which says which card this is. */
  end: number;
  minutes: number;
  sentence: string;
  /** "Your carrot is ripe, and Clover has milk for you.", or "" if nothing changed. */
  grew: string;
  /** The Pantry kinds to draw over `grew`. */
  items: string[];
  /** Offers a longer Break after enough Focus in a row, or "". */
  longer: string;
}

/** The last entry of a Focus of mine: where its log entry starts, when it was to end, and the Break after it. */
export interface Run {
  s: number;
  e: number;
  breakMin: number;
  /** It had no end set, so it is done whenever it is stopped. */
  open?: true;
}

/**
 * My last Focus, if it ran to its end. The Timer says so while it still holds the Focus, or holds the Break written out
 * the moment it ran out; once rewritten, the log does, with `seen` (what this device watched running) and `theirEnds`
 * (when others' Focuses end or ended).
 */
export function finishedRun(raw: RawTimer | undefined, log: FocusLog | undefined, seen: Run | undefined, now: number, theirEnds: number[] = []): Run | null {
  if (raw?.phase === "focus") return raw.endsAt! <= now ? { s: raw.startedAt!, e: raw.endsAt!, breakMin: roundBreakOf(raw) } : null;
  const stopped = seen?.open && log?.[`f${seen.s}`];
  if (stopped) return { s: seen.s, e: stopped.e, breakMin: seen.breakMin };
  const rolled = raw?.phase === "break" ? Object.values(log ?? {}).find((x) => x.e === raw.startedAt) : undefined;
  if (rolled) return { s: rolled.s, e: rolled.e, breakMin: raw!.breakMin ?? DEFAULT_BREAK_MIN };
  // A Break joined or started since. My last entry ran out if it lasted the whole Length, or ended just when another's
  // Focus did, as a joined one does; not if this device saw it was to run longer.
  if (raw?.phase === "break") {
    const spans = Object.values(log ?? {});
    const last = spans.sort((a, b) => b.e - a.e)[0];
    const cut = last && seen?.s === last.s && seen.e > last.e;
    if (last && !cut && (last.e - runFrom(spans, last.s) >= raw.focusMin * MIN || theirEnds.includes(last.e))) return { s: last.s, e: last.e, breakMin: raw.breakMin };
  }
  // Ended early, its entry stops short of when it was to end.
  return seen && now >= seen.e && log?.[`f${seen.s}`]?.e === seen.e ? seen : null;
}

/** Another Member's share of my Focus: the minutes, whether it was all of it, and whether theirs still runs. */
export interface Companion {
  name: string;
  min: number;
  full: boolean;
  still: boolean;
}
const list = (names: string[]) => new Intl.ListFormat("en-GB").format(names);

/** `union` is the minutes at least one of them was with me. */
export function focusSentence(minutes: number, companions: Companion[], union: number) {
  const you = `You focused for ${minutes} minutes`;
  if (!companions.length) return `${you}.`;
  const names = companions.map((c) => c.name);
  if (companions.every((c) => c.full)) return `${list(["You", ...names])} focused together for ${minutes} minutes.`;
  if (union >= minutes) return `${you} with ${list(names)}.`;
  const still = companions.every((c) => c.still) ? `, who ${names.length > 1 ? "are" : "is"} still going` : "";
  return `${you}, ${union} of them with ${list(names)}${still}.`;
}

/** What the last `gained` minutes up to `sky` changed: Plots that reached a new stage, animals with something new. */
export function grownWords(o: { plots: (PlotView | undefined)[]; farm?: Record<string, RawAnimal>; sky: Sky; gained: number; me: string; name(uid: string): string | undefined }) {
  const before = { ...o.sky, focusTotal: o.sky.focusTotal - o.gained };
  const ripe: string[] = [], staged: string[] = [], has: string[] = [], items: string[] = [];
  for (const plot of o.plots) {
    if (!plot) continue;
    const { stage } = growCrop(plot, o.sky);
    if (growCrop(plot, before).stage === stage) continue;
    const whose = plot.by === o.me ? "your" : o.name(plot.by) ? `${o.name(plot.by)}'s` : "the";
    const crop = `${whose} ${(cropOf(plot.kind)?.name ?? plot.kind).toLowerCase()}`;
    if (stage === "ripe") (ripe.push(`${crop} is ripe`), items.push(plot.kind));
    else staged.push(`${crop} ${stage === "sprout" ? "has sprouted" : "is growing"}`);
  }
  for (const [kind, good] of Object.entries(goods)) {
    const names = animals.filter((a) => species[a.species].gives === kind && raise(a, o.farm?.[a.id], o.sky).ready && !raise(a, o.farm?.[a.id], before).ready);
    if (!names.length) continue;
    has.push(`${list(names.map((a) => a.name))} ${names.length > 1 ? "have" : "has"} ${kind === "egg" && names.length > 1 ? "eggs" : good.some} for you`);
    items.push(kind);
  }
  let said = [...ripe, ...has, ...staged];
  if (said.length > 3) said = [said[0], said[1], "more has grown"];
  const text = said.length < 2 ? said.join("") : `${said.slice(0, -1).join(", ")}, and ${said[said.length - 1]}`;
  return { grew: text && `${text[0].toUpperCase()}${text.slice(1)}.`, items: [...new Set(items)] };
}

/** What the screen knows of its end card: `pending` while one is up or on its way, and everything else waits behind it. */
export interface EndState {
  pending: boolean;
  card?: EndCard;
  /** Said once, as the card first shows. */
  fresh?: true;
}

export function focusEnd(me: string, storage: { get(k: string): string | null; set(k: string, v: string): void }, key: string) {
  /** `seen`: the Focus last watched; `closed`: the end of the one whose card was closed. */
  type Memo = { seen?: Run; closed?: number };
  let memo: Memo = {};
  const load = () => {
    try {
      return (memo = JSON.parse(storage.get(key) ?? "null") ?? memo);
    } catch {
      return memo;
    }
  };
  const save = (next: Memo) => {
    if (JSON.stringify(next) === JSON.stringify(memo)) return;
    storage.set(key, JSON.stringify((memo = next)));
  };
  /** The card as first shown: it never changes under a finger. */
  let shown: EndCard | undefined;
  /** When the card was first due, and when the logs it waits for were first all in. */
  let since: { end: number; at: number; logged?: number } | undefined;

  return {
    see({ view, room, now, walking }: { view: RoomView; room: RawRoom; now: number; walking: boolean }): EndState {
      load();
      const timers = timersNow(room.timers, room.focusLog);
      const raw = timers[me], log = room.focusLog?.[me];
      if (raw?.phase === "focus") save({ ...memo, seen: { s: raw.startedAt!, e: raw.endsAt!, breakMin: roundBreakOf(raw), ...(raw.open ? { open: true as const } : {}) } });
      const theirEnds = [
        ...Object.entries(room.focusLog ?? {}).flatMap(([uid, l]) => (uid === me ? [] : Object.values(l).map((x) => x.e))),
        ...Object.entries(timers).flatMap(([uid, t]) => (uid === me || t.phase !== "focus" ? [] : [t.endsAt!])),
      ];
      const run = finishedRun(raw, log, memo.seen, now, theirEnds);
      if (!run || memo.closed === run.e) return ((shown = undefined), { pending: false });
      save({ ...memo, seen: run });
      if (shown?.end === run.e) return { pending: true, card: shown };
      shown = undefined;
      const from = runFrom(Object.values(log ?? {}), run.s);
      const minutes = Math.round((run.e - from) / MIN);
      // With the Break over, only Together time keeps it.
      if (minutes < CARD_MIN || now >= run.e + run.breakMin * MIN) return { pending: false };
      if (since?.end !== run.e) since = { end: run.e, at: now };

      const others = view.members.filter((m) => !m.isMe);
      const unlogged = others.some((m) => {
        const t = timers[m.uid];
        return t?.phase === "focus" && Math.abs(t.endsAt! - run.e) <= MIN && !room.focusLog?.[m.uid]?.[`f${t.startedAt}`];
      });
      if (!unlogged && log?.[`f${run.s}`]?.e === run.e) since.logged ??= now;
      const counted = since.logged !== undefined && now - since.logged >= GRACE_MS;
      if (walking || (!counted && now - since.at < SETTLE_MS)) return { pending: true };

      const together = togetherTime([{ s: from, e: run.e }], Object.fromEntries(others.map((m) => [m.uid, view.focusSpans[m.uid] ?? []])), from, run.e);
      const companions = others.flatMap((m): Companion[] => {
        const ms = together.withEach[m.uid], min = Math.round(ms / MIN);
        const still = m.timer.phase === "focus" && m.timer.endsAt! > run.e + MIN;
        return min ? [{ name: m.name, min, full: ms >= run.e - from - MIN, still }] : [];
      });
      // Minutes the Room's total took from this Focus: mine, and those who finished with me.
      const mine = Object.values(log ?? {}).filter((x) => x.s >= from && x.e <= run.e);
      const theirs = others.flatMap((m) => Object.values(room.focusLog?.[m.uid] ?? {}).filter((x) => Math.abs(x.e - run.e) <= MIN));
      // Those who finished later are in the Room's total too, and their minutes are no part of this card's growth.
      const later = Object.values(room.focusLog ?? {}).flatMap((l) => Object.values(l).filter((x) => x.e - run.e > MIN));
      const grown = grownWords({
        plots: view.plots,
        farm: room.farm,
        sky: { roomId: view.roomId, tz: view.tz, day: view.day, focusTotal: view.focusTotal - later.reduce((sum, x) => sum + focusMinutes(x), 0) },
        gained: [...mine, ...theirs].reduce((sum, x) => sum + focusMinutes(x), 0),
        me,
        name: (uid) => view.members.find((m) => m.uid === uid)?.name,
      });
      shown = { end: run.e, minutes, sentence: focusSentence(minutes, companions, Math.round(together.total / MIN)), ...grown, longer: view.members.find((m) => m.isMe)?.timer.phase === "break" ? rowWords(inARow(view.focusSpans[me] ?? [], run.e)) : "" };
      return { pending: true, card: shown, fresh: true };
    },
    close() {
      if (shown) save({ ...memo, closed: shown.end });
      shown = undefined;
    },
  };
}
