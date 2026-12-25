// The saved seat (#117): a Member at a game's table is asking the others to it. Pure, and nothing new is stored: the
// table's own entries say who is there, and each sitting is one entry's key, so what I answered is remembered by key.
import { TABLE_GAMES, type Lobby, type TableGame } from "./team-match";

/** What the seats need to know of a Member (`MemberView`). */
export interface Seatable {
  uid: string;
  name: string;
  isMe: boolean;
  presence: string;
  timer: { phase: string; leftMs: number; endsAt?: number; joinedBreakOf?: string };
  /** The keys of their entries at each table: one per screen, new each time a game is opened. */
  sittings: Partial<Record<TableGame, string[]>>;
}

/** The seat a game has for me: "lobby" when no match is running, "mine" in a running one of mine, else none. */
export type Seat = "lobby" | "mine" | null;

/** What I've done about a sitting, by its key: heard of it, sat down, or said "Not now". */
export type Answers = Record<string, "seen" | "sat" | "no">;
/** How many answers are kept; the oldest go first. */
const KEPT = 40;

export interface SeatCard {
  game: TableGame;
  /** Who is at the table. */
  from: string[];
  /** Each one's sitting. */
  by: Record<string, string[]>;
  /** All of those. */
  keys: string[];
  text: string;
}

/** "Alice", "Alice and Cara", "Alice, Bob and Cara". */
export const nameList = (all: string[]): string => (all.length > 1 ? `${all.slice(0, -1).join(", ")} and ${all[all.length - 1]}` : all[0]);

/** The others at `game`'s table who have a seat there for me. */
export function waitingAt<M extends Seatable>(members: M[], game: TableGame, seat: Seat): M[] {
  if (!seat) return [];
  // Before the match starts, a seat goes with their Break.
  return members.filter((m) => !m.isMe && m.sittings[game]?.length && m.presence !== "offline" && m.timer.phase !== "focus" && (seat === "mine" || m.timer.phase === "break"));
}

const words = (game: TableGame, names: string[]) => {
  if (game === "hop") return names.length > 1 ? `${nameList(names)} are waiting at Desk Hop.` : `${names[0]} saved you a spot in Desk Hop.`;
  const table = game === "pool" ? "Pool" : "Football";
  return names.length > 1 ? `${nameList(names)} are at the ${table} table.` : `${names[0]} saved you a seat at the ${table} table.`;
};

const mark = (answers: Answers, keys: string[], as: Answers[string]): Answers => {
  const next = { ...answers };
  for (const k of keys) next[k] = as;
  return Object.fromEntries(Object.entries(next).slice(-KEPT));
};

/**
 * The card to show me, one at a time and one a table (`cards` holds it, or nothing); `fresh` has it if I hadn't heard of
 * it, and `held` whose Break mustn't be offered beside or in place of it. Returns what to remember.
 */
export function seatCards(o: {
  members: Seatable[];
  seat(game: TableGame): Seat;
  /** Whom I Follow: that walks me to their game by itself. */
  following: string | null;
  /** A match or run of mine is on screen, which nothing covers. */
  playing: boolean;
  /** My Character is on its way somewhere: a card I haven't heard of waits until it arrives. */
  walking?: boolean;
  answers: Answers;
}) {
  const me = o.members.find((m) => m.isMe);
  let answers = o.answers;
  const asking: { card: SeatCard; news: boolean }[] = [];
  const cards: SeatCard[] = [], fresh: SeatCard[] = [], held = new Set<string>();
  if (!me) return { cards, fresh, held, answers };
  // A Focus took me from any table, so what I sat down to may ask again after it. "Not now" holds.
  if (me.timer.phase === "focus") return { cards, fresh, held, answers: Object.fromEntries(Object.entries(answers).filter(([, a]) => a !== "sat")) as Answers };
  for (const game of TABLE_GAMES) {
    const there = waitingAt(o.members, game, o.seat(game));
    if (!there.length) continue;
    const sitting = !!me.sittings[game]?.length;
    let asks = false, news = false;
    for (const m of there) {
      const mine = m.sittings[game]!;
      const had = (["no", "sat", "seen"] as const).find((a) => mine.some((k) => answers[k] === a));
      const is = sitting ? (had === "no" ? "no" : "sat") : had;
      // Their second screen is the same sitting, so it gets the same answer.
      if (is) answers = mine.every((k) => answers[k] === is) ? answers : mark(answers, mine, is);
      if (is === "no") held.add(m.uid);
      // Follow walks me to theirs by itself.
      if (m.uid === o.following || is === "no" || is === "sat") continue;
      asks = true;
      if (!is) news = true;
    }
    if (!asks || o.playing) continue;
    const by = Object.fromEntries(there.map((m) => [m.uid, m.sittings[game]!]));
    asking.push({ card: { game, from: there.map((m) => m.uid), by, keys: Object.values(by).flat(), text: words(game, there.map((m) => m.name)) }, news });
    for (const m of there) held.add(m.uid);
  }
  // One already up stays; the others wait behind it, unheard.
  const next = asking.find((a) => !a.news) ?? (o.walking ? undefined : asking[0]);
  if (next) {
    cards.push(next.card);
    if (next.news) {
      fresh.push(next.card);
      answers = mark(answers, next.card.keys.filter((k) => !answers[k]), "seen");
    }
  }
  return { cards, fresh, held, answers };
}

/** "Sit down": the card goes at once. */
export const sitAnswer = (answers: Answers, card: SeatCard) => mark(answers, card.keys, "sat");

/** "Not now": the card goes, and `tell` is who to say so to: those who haven't had it for this sitting. */
export function decline(answers: Answers, card: SeatCard) {
  return { answers: mark(answers, card.keys, "no"), tell: card.from.filter((uid) => !card.by[uid].some((k) => answers[k] === "no")) };
}

/** The Pair Chat line "Not now" sends. */
export const NOT_NOW = "Not now, maybe later.";

/** When a table entry was made, which its push key starts with. */
const sittingBegan = (key: string) => [...key.slice(0, 8)].reduce((t, c) => t * 64 + "-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz".indexOf(c), 0);

/** Whether that Pair Chat already has my "Not now" for this `sitting`, from any device. */
export function saidNotNow(messages: { from: string; text: string; at: number }[], me: string, sitting: string[]) {
  const since = sittingBegan([...sitting].sort()[0]);
  return messages.some((m) => m.from === me && m.text === NOT_NOW && m.at >= since);
}

/** A Break with no more than this left isn't joined: the game would close almost at once. */
export const JOIN_LEFT_MS = 60_000;

/** Whose Break "Sit down" tries to join, the longest first. */
export function breaksToJoin(members: Seatable[], card: SeatCard) {
  return members
    .filter((m) => card.from.includes(m.uid) && m.timer.phase === "break" && m.timer.leftMs > JOIN_LEFT_MS)
    .sort((a, b) => b.timer.endsAt! - a.timer.endsAt!)
    .map((m) => m.timer.joinedBreakOf ?? m.uid);
}

/** Who my lobby saves a seat for, and a note for each of them in a Focus. */
export function savedFor(members: Seatable[], game: TableGame, teams: Lobby) {
  const them = members.filter((m) => !m.isMe && m.presence !== "offline" && !teams[m.uid] && !m.sittings[game]?.length);
  const notes = them.flatMap((m) => {
    if (m.timer.phase !== "focus") return [];
    const left = Math.max(1, Math.ceil(m.timer.leftMs / 60_000));
    return [`${m.name} is in a Focus for ${left} more minute${left === 1 ? "" : "s"}. They’ll see this when it ends.`];
  });
  return { names: them.map((m) => m.name), notes };
}
/** How long Desk Hop waits for a partner before it starts without them. */
export const HOP_WAIT_MS = 20_000;

/**
 * Whether my Desk Hop screen, waiting `waited` ms, should start the run. Nobody waits for someone Offline or in a
 * Focus. Once a partner is there, one screen starts it: that of whoever sat down first.
 */
export function hopWait(members: Seatable[], waited: number): "wait" | "start" {
  const partners = members.filter((m) => !m.isMe && m.presence !== "offline" && m.timer.phase !== "focus");
  if (!partners.length || waited >= HOP_WAIT_MS) return "start";
  const arrived = partners.flatMap((m) => m.sittings.hop ?? []);
  const mine = members.find((m) => m.isMe)?.sittings.hop ?? [];
  if (!arrived.length || !mine.length) return "wait";
  return [...mine].sort()[0] < [...arrived].sort()[0] ? "start" : "wait";
}
