// Pure functions: raw Room state + who I am + `now` -> what the UI shows.
import { jamUrl, parseJams, type JamEntry } from "./jam";
import type { RawTable } from "./table/game";
import { shownDecor } from "./decor";
import { festivalOn, type Festivals, type FestivalView } from "./festivals";
import { merchantOn, type MerchantView } from "./merchant";
import { isBirthday, validBirthday } from "./birthdays";
import { dayOf, seasonOf, weatherOn, zoneOr, type Season, type Weather } from "./calendar";
import type { LightPhase } from "./lighting";
import { deskLayout, type DeskSpot } from "./desk-layout";
import { breakStart, deriveTimer, timerChangedAt, type BreakActivity, type Timer, timersNow } from "./timers";
import { AWAY_AFTER, whereAll, type Place, type Where } from "./places";
import { focusSpans, runFrom, type Span, type Together } from "./together";
import type { GoalLog } from "./seasonal-goals";
import type { RawParty } from "./party-start";
import { growCrop, PLOT_COUNT, type PantryItem, type PlotView, type RawCrop } from "./garden/growth";
import type { RawRadio } from "./radio";
import { TABLE_GAMES, type TableGame } from "./team-match";
import { lettersView, type LetterView } from "./letters";
import type { RawCooking } from "./garden/cooking-client";
import type { Found, RawFishing } from "./garden/fishing-client";
import { herd, type Herded } from "./farm/herd";
import type { FarmPlay } from "./farm/client";
import { cuddleOn, cuddleOver, type CuddleKind } from "./couch";
import { counting, fetching, type Fetch, type Throw } from "./farm/fetch";
import { raise, type Raised } from "./farm/growth";
import { animals, type Animal } from "./content/animals";
import { newFinds, type NewFind } from "./finds";
import { drinkOf, type DrinkKind } from "./drinks";
import type { RawDish } from "./garden/serving-client";
import { BOTTLE_FULL, CHAT_SIZE, EVENT_TTL, FRESH_TOWER, GROUP_CHAT, MUG_FULL, pairId, reactionKey, type Ritual, type ActionKind, type Character, type PhysicalKind, type ChatMessage, type Device, type RawChat, type RawEvent, type RawRoom, type RawTower, type RoomState, type RoomTheme } from "./room-client";

export { AWAY_AFTER };
/** Where the Football rests before anyone has kicked it (Room px, its feet): right of the Couch and its Stand spot. */
export const FOOTBALL_HOME = { x: 148, y: 118 };
/** The most Actions in one Bundle; the next one of that sender and kind starts a new Bundle. */
export const BUNDLE_SIZE = 25;

export type Presence = "online" | "away" | "offline";

export interface MemberView {
  uid: string;
  name: string;
  character: Character;
  isMe: boolean;
  desk: number;
  joinedAt: number;
  /** Where this Member's Desk and Character sit for the current Member count. */
  spot: DeskSpot;
  presence: Presence;
  manualAway: boolean;
  /** Their "Working on" line, if set. */
  workingOn?: string;
  /** "MM-DD", if they set one in this Room. */
  birthday?: string;
  /** Today, in the Room's zone, is their birthday. */
  isBirthday: boolean;
  /** When they were last here, if Offline and known. */
  lastSeen?: number;
  /** The device of their most recently active connection. */
  device?: Device;
  /** `sips` left, 0..FULL; `level` is the same as a fraction, for the fill. */
  mug: { sips: number; level: number; /** Offline: grey, with no steam or condensation. */ cooled: boolean; drink: DrinkKind; refilledAt?: number; marshmallow: boolean };
  bottle: { sips: number; level: number; refilledAt?: number };
  /** What they do on a Break; "couch" when not on one, unless `heldAtTable`. */
  activity: BreakActivity;
  /** The games whose table they're at: that game's screen is open on a device of theirs. */
  tables: TableGame[];
  /** Their entries' keys at each of those, one per screen: a new key is a new sitting (`seats.ts`). */
  sittings: Partial<Record<TableGame, string[]>>;
  /** Their Break ran out at a table they're still at, so their Character stays at the Arcade. */
  heldAtTable: boolean;
  timer: Timer;
  /** When their running Focus began. */
  focusSince?: number;
  /** Which Break they're on (`breakStart`). */
  breakSince?: number;
  /** Their Place, while it is newer than their last timer change. */
  place?: Place;
  /** What they show at the Pond, while fishing. */
  fishing?: RawFishing;
  /** Their spot at the Campfire, while cooking. */
  cooking?: RawCooking;
  /** Where their Character is now, the same for every Member. */
  where: Where;
  /** The Dish on their Desk, until it is eaten. */
  dish?: RawDish;
  /** Unreacted Actions waiting over this Member, as Bundles. */
  pending: Bundle[];
}

export type EventView = RawEvent & { id: string };

/** Up to BUNDLE_SIZE unreacted Actions of one kind from one sender. A Reaction covers one Bundle. */
export interface Bundle {
  from: string;
  fromName: string;
  kind: ActionKind;
  count: number;
  ids: string[];
  latestAt: number;
}

/** Physical Actions to me from one sender and kind, newest first. They can't be Reacted to, only dismissed. */
export interface PhysicalLine {
  from: string;
  fromName: string;
  kind: PhysicalKind;
  /** The kind of Dish a serve carried. */
  dish?: string;
  /** The Drink a Fill Mug carried; coffee when the event has none. */
  drink?: DrinkKind;
  count: number;
  latestAt: number;
}

/** A throw that counts is under way for it: where the ball lands, and how far the trip has got. */
export type AnimalView = Animal & Herded & Raised & { fetch?: Fetch; /** Days it has remembered me (farm/bond.ts). */ bond: number };

export interface RoomView {
  roomId: string;
  name: string;
  /** The zone the Room's dates are in (UTC until it has one). */
  tz: string;
  /** Today there ("YYYY-MM-DD"), and its season and weather: the same for every Member. */
  day: string;
  season: Season;
  weather: Weather;
  /** A held Lighting phase (`?edit`); unset, each viewer's own clock decides. */
  light?: LightPhase;
  theme: RoomTheme;
  /** Doom Castle's secret: who has tapped, and when it started (incursion.ts). */
  ritual: Ritual | null;
  /** The Room's shared Jam link, if a Member set one. */
  jamLink?: string;
  jams: JamEntry[];
  joinKey: string;
  members: MemberView[];
  /** Every event in the Room, oldest first. */
  events: EventView[];
  /** My Bundles, newest first. */
  inbox: Bundle[];
  /** My Physical Actions, one line per sender and kind, newest first. */
  physical: PhysicalLine[];
  /** Breaks other Members started themselves that I could join. */
  invitations: { host: string; hostName: string; endsAt: number }[];
  /** The tome's secret: each Member's latest triple tap, and the last show's marker (party-start.ts). */
  party: RawParty | null;
  football: { x: number; y: number; by?: string; at?: number; via?: { x: number; y: number }[] };
  /** The Tower; a fresh one (seq 0) before its first pull. */
  tower: { layers: string; seq: number; by?: string; at?: number; pulled?: { layer: number; slot: number }; fell: boolean; best: number };
  /** The game out on the Games table. */
  gamesTable?: RawTable;
  groupChat?: RawChat;
  /** The `seq` I've read up to, by chat id. */
  lastRead: Record<string, number>;
  /** Each Member's Focuses (logged and running), for together time. */
  focusSpans: Record<string, Span[]>;
  /** The minutes each pair focused together, per day, as stored. */
  together: Together;
  /** When the Room was made, for the scrapbook. */
  createdAt?: number;
  /** What has counted toward the Season goals (seasonal-goals.ts). */
  goals: GoalLog;
  /** The Room's total Focus minutes, which crops and animals grow with. */
  focusTotal: number;
  /** The Room's radio pick, if any. */
  radio?: RawRadio;
  /** The Garden's six Plots, in order; undefined is empty. */
  plots: (PlotView | undefined)[];
  /** The Farm's animals: who they are, where they stand now, and how they have grown. */
  animals: AnimalView[];
  /** The animal each Member last petted or played with. */
  farmPlay: Record<string, FarmPlay>;
  /** What those on the Couch are doing together, if anything. */
  cuddle: CuddleKind | null;
  /** The stored pick's sitting has ended (couch.ts). */
  cuddleOver: boolean;
  /** The throws that count and are not long over: each Member's last one stays, though they have petted since. */
  throws: Throw[];
  /** The shared Pantry, newest first. */
  pantry: PantryItem[];
  /** My Letters, latest opening first: from whom and when, never what they say. */
  letters: LetterView[];
  /** Everything ever found, by kind. */
  found: Record<string, Found>;
  /** The Decorations the Room owns, by kind. */
  decorations: Record<string, { at: number; by: string }>;
  /** Whether the Merchant is here today, its offers, and when it next comes. */
  merchant: MerchantView;
  /** This weekend's festival, on a Saturday or Sunday only; and everything stored of them. */
  festival?: FestivalView;
  festivals: Festivals;
  /** What stands in each shared place (see decor.ts), and on each Member's Desk, by kind. */
  decor: Record<string, string>;
  deskDecor: Record<string, string>;
  /** First finds I haven't been shown yet, oldest first. */
  newFinds: NewFind[];
  /** The biggest catch yet, for the Pond's sign. */
  biggest?: { kind: string; size: number; by: string };
}

const towerOf = (t: RawTower | undefined): RoomView["tower"] =>
  t ? { layers: t.layers, seq: t.seq, by: t.by, at: t.at, pulled: t.pulled, fell: !!t.fell, best: t.best ?? 0 } : { layers: FRESH_TOWER, seq: 0, fell: false, best: 0 };

/** A Mug or Water Bottle's sips and fill; a missing level (a Room from before v3) reads as full. */
const vesselLevel = (level: number | undefined, full: number) => {
  const sips = level ?? full;
  return { sips, level: sips / full };
};

function presenceOf(room: RawRoom, uid: string, now: number) {
  const conns = Object.values(room.connections?.[uid] ?? {});
  const latest = conns.reduce<(typeof conns)[number] | undefined>((a, c) => (!a || c.lastActive > a.lastActive ? c : a), undefined);
  const member = room.members[uid];
  const presence: Presence = !latest
    ? "offline"
    : member.manualAway || now - latest.lastActive > AWAY_AFTER
      ? "away"
      : "online";
  return { presence, device: latest?.device, lastSeen: presence === "offline" ? member.lastSeen : undefined };
}

export function roomView(state: RoomState, me: string, now: number): RoomView {
  const room = state.room, roomId = state.roomId ?? "";
  const tz = zoneOr(room?.meta.tz), day = dayOf(now, tz), season = seasonOf(day);
  const date = { roomId, tz, day, season, weather: weatherOn(roomId, day) };
  if (!room) return { ...date, name: "", theme: "lofi", joinKey: "", members: [], events: [], inbox: [], physical: [], invitations: [], ritual: null, party: null, football: FOOTBALL_HOME, tower: towerOf(undefined), lastRead: {}, focusSpans: {}, together: {}, goals: {}, focusTotal: 0, plots: Array(PLOT_COUNT).fill(undefined), animals: [], farmPlay: {}, cuddle: null, cuddleOver: false, throws: [], pantry: [], found: {}, decorations: {}, merchant: merchantOn(roomId, day, tz), festivals: {}, festival: festivalOn(day), decor: {}, deskDecor: {}, letters: [], newFinds: [], jams: [] };
  const sky = { roomId, tz, day, focusTotal: room.focusTotal ?? 0 };
  const timers = timersNow(room.timers, room.focusLog);
  const plots = Array.from({ length: PLOT_COUNT }, (_, i) => {
    const crop = (room.plots as Record<number, RawCrop> | undefined)?.[i];
    return crop ? growCrop(crop, sky) : undefined;
  });
  const pantry = Object.entries(room.pantry ?? {})
    .map(([id, x]) => ({ ...x, id }))
    .sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1));
  const events: EventView[] = Object.entries(room.events ?? {})
    .map(([id, e]) => ({ ...e, id }))
    .sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const actions = events.filter((e) => e.type === "action");
  /** The Inbox of `uid`: unreacted Actions to them in Bundles, newest first. Only the 7-day expiry limits it. */
  const waiting = (uid: string): Bundle[] => {
    const clearedAt = room.members[uid]?.inboxClearedAt ?? 0;
    const open = new Map<string, EventView[]>();
    const bundles: EventView[][] = [];
    for (const a of actions) {
      // Actions from someone who has left can't be reacted to, so they drop out.
      if (a.to !== uid || a.at <= clearedAt || now - a.at >= EVENT_TTL || room.events?.[reactionKey(a.id)] || !room.members[a.from]) continue;
      const key = `${a.from} ${a.kind}`;
      let b = open.get(key);
      if (!b || b.length === BUNDLE_SIZE) {
        open.set(key, (b = []));
        bundles.push(b);
      }
      b.push(a);
    }
    // Reversed first so that, on equal times, the newer Bundle still comes first.
    return bundles
      .reverse()
      .map((b) => ({ from: b[0].from, fromName: state.profiles[b[0].from]?.name ?? "Someone", kind: b[0].kind as ActionKind, count: b.length, ids: b.map((a) => a.id), latestAt: b[b.length - 1].at }))
      .sort((x, y) => y.latestAt - x.latestAt);
  };
  const members: MemberView[] = Object.entries(room.members ?? {})
    .map(([uid, m]) => {
      const profile = state.profiles[uid];
      const p = presenceOf(room, uid, now);
      const refilledAt = room.mugs?.[uid]?.refilledAt;
      const bottleAt = room.bottles?.[uid]?.refilledAt;
      const timer = deriveTimer(timers[uid], now);
      const tables = TABLE_GAMES.filter((g) => room.atTable?.[g]?.[uid]);
      const stored = timers[uid];
      const heldAtTable = timer.phase === "none" && stored?.phase === "break" && tables.some((g) => g === stored.activity);
      const birthday = validBirthday(room.birthdays?.[uid]) ? room.birthdays![uid] : undefined;
      return {
        uid,
        name: profile?.name ?? "?",
        character: profile?.character,
        isMe: uid === me,
        desk: Number(m.desk),
        joinedAt: m.joinedAt,
        spot: undefined as unknown as DeskSpot,
        ...p,
        manualAway: !!m.manualAway,
        workingOn: m.workingOn,
        birthday,
        isBirthday: isBirthday(birthday, day),
        mug: {
          ...vesselLevel(room.mugs?.[uid]?.level, MUG_FULL),
          cooled: p.presence === "offline",
          drink: drinkOf(room.mugs?.[uid]?.drink),
          refilledAt,
          marshmallow: actions.some((a) => a.to === uid && a.kind === "marshmallow" && a.at > (refilledAt ?? 0)),
        },
        bottle: { ...vesselLevel(room.bottles?.[uid]?.level, BOTTLE_FULL), refilledAt: bottleAt },
        timer,
        place: (room.places?.[uid]?.at ?? 0) > timerChangedAt(timers[uid], now) ? room.places![uid] : undefined,
        // Stale once they stop: from another Break, or left by someone who has gone.
        fishing:
          timer.phase === "break" && timers[uid]?.activity === "fish" && p.presence !== "offline" && (room.fishing?.[uid]?.at ?? 0) >= timerChangedAt(timers[uid], now)
            ? room.fishing![uid]
            : undefined,
        cooking:
          timer.phase === "break" && timers[uid]?.activity === "cook" && p.presence !== "offline" && (room.cooking?.[uid]?.at ?? 0) >= timerChangedAt(timers[uid], now)
            ? room.cooking![uid]
            : undefined,
        dish: room.dishes?.[uid],
        where: undefined as unknown as Where,
        activity: timer.phase === "break" || heldAtTable ? (stored?.activity ?? "couch") : "couch",
        tables,
        sittings: Object.fromEntries(tables.map((g) => [g, Object.keys(room.atTable![g]![uid])])),
        heldAtTable,
        breakSince: timer.phase === "break" ? breakStart(stored) : undefined,
        focusSince: timer.phase === "focus" ? runFrom(Object.values(room.focusLog?.[uid] ?? {}), stored!.startedAt!) : undefined,
        pending: waiting(uid),
      };
    })
    .sort((a, b) => a.desk - b.desk);
  const spots = deskLayout(members.length);
  members.forEach((m, i) => (m.spot = spots[i]));
  // Saving new Lengths starts a new log entry; the Focus goes on from where it began.
  for (const m of members) if (m.timer.openMs !== undefined && m.focusSince !== undefined) m.timer.openMs = Math.max(0, now - m.focusSince);
  const wheres = whereAll(members, room.football ?? FOOTBALL_HOME, room.meta.theme ?? "lofi");
  members.forEach((m, i) => (m.where = wheres[i]));
  const stands = herd(roomId, members, now, room.bonds);
  const inbox = waiting(me);
  const clearedAt = room.members[me]?.inboxClearedAt ?? 0;
  const lines = new Map<string, PhysicalLine>();
  // Newest first, so each line's first event is its newest and the Map keeps lines newest first.
  for (const e of [...events].reverse()) {
    if (e.type !== "physical" || e.to !== me || e.at <= clearedAt || now - e.at >= EVENT_TTL || !room.members[e.from]) continue;
    const drink = e.kind === "fill-mug" ? drinkOf(e.drink) : undefined;
    const key = `${e.from} ${e.kind} ${drink ?? e.dish ?? ""}`;
    const line = lines.get(key);
    if (line) line.count++;
    else lines.set(key, { from: e.from, fromName: state.profiles[e.from]?.name ?? "Someone", kind: e.kind, drink, dish: e.dish, count: 1, latestAt: e.at });
  }
  const physical = [...lines.values()];
  const myTimer = members.find((m) => m.isMe)?.timer;
  // A Break joined from someone else's can't be joined in turn, even after its host has gone.
  // Nor is there one to a Break that ends when mine does, give or take a second: we share it already.
  const myEnd = myTimer?.phase === "break" ? myTimer.endsAt : undefined;
  // None during my Focus: nothing asks me away from it.
  const invitations = (myTimer?.phase === "focus" ? [] : members)
    .filter((m) => !m.isMe && m.timer.phase === "break" && !timers[m.uid]?.joinedBreakOf && myTimer?.joinedBreakOf !== m.uid)
    .filter((m) => myEnd === undefined || Math.abs(m.timer.endsAt! - myEnd) > 1000)
    .map((m) => ({ host: m.uid, hostName: m.name, endsAt: m.timer.endsAt! }));
  // A joined Break or Focus is "with" its host only while the host is still on that same one.
  for (const m of members) {
    const host = members.find((o) => o.uid === m.timer.joinedBreakOf);
    if (m.timer.joinedBreakOf && (host?.timer.phase !== "break" || host.timer.endsAt !== m.timer.endsAt)) delete m.timer.joinedBreakOf;
    const focusHost = members.find((o) => o.uid === m.timer.joinedFocusOf);
    if (m.timer.joinedFocusOf && (focusHost?.timer.phase !== "focus" || focusHost.timer.endsAt !== m.timer.endsAt)) delete m.timer.joinedFocusOf;
  }
  const [biggest] = Object.entries(room.found ?? {})
    .flatMap(([kind, f]) => (f.size ? [{ kind, size: f.size, by: f.sizeBy!, at: f.at }] : []))
    .sort((a, b) => b.size - a.size || a.at - b.at);
  return { ...date, ...(room.gamesTable && { gamesTable: room.gamesTable }), party: room.party ?? null, decorations: room.decorations ?? {}, merchant: merchantOn(roomId, day, tz, room.decorations), festivals: room.festivals ?? {}, festival: festivalOn(day, room.festivals), decor: shownDecor(room.decor), deskDecor: room.deskDecor ?? {}, found: room.found ?? {}, newFinds: newFinds(room.found, room.members[me]), biggest: biggest && { kind: biggest.kind, size: biggest.size, by: biggest.by }, name: room.meta.name, theme: room.meta.theme ?? "lofi", ritual: room.meta.ritual ?? null, jamLink: jamUrl(room.meta.jamLink) ?? undefined, jams: parseJams(room.meta.jams, room.meta.jamLink), joinKey: room.meta.joinKey, members, events, inbox, physical, invitations, football: room.football ?? FOOTBALL_HOME, tower: towerOf(room.tower), groupChat: room.chat?.group, lastRead: room.members[me]?.lastRead ?? {}, focusSpans: Object.fromEntries(members.map((m) => [m.uid, focusSpans(room.focusLog?.[m.uid], timers[m.uid], now)])), together: room.together ?? {}, createdAt: room.meta.createdAt, goals: room.goals ?? {}, focusTotal: room.focusTotal ?? 0, radio: room.radio, plots, animals: animals.map((a) => ({ ...a, name: room.petNames?.[a.id] ?? a.name, bond: room.bonds?.[me]?.[a.id]?.days ?? 0, ...stands[a.id], ...raise(a, room.farm?.[a.id], sky), fetch: fetching(state.throws ?? [], roomId, a.id, now) })), farmPlay: room.farmPlay ?? {}, cuddle: cuddleOn(room.cuddle, members), cuddleOver: cuddleOver(room.cuddle, members), throws: counting(state.throws ?? []), pantry, letters: lettersView(state.letters, state.lettersRead, (u) => state.profiles[u]?.name ?? "Someone", now, clearedAt) };
}

/** A chat's messages, oldest first. */
export function chatMessages(chat: RawChat | null | undefined): ChatMessage[] {
  const seq = chat?.seq ?? 0;
  const out: ChatMessage[] = [];
  for (let i = Math.max(0, seq - CHAT_SIZE); i < seq; i++) {
    const m = chat!.messages?.[i % CHAT_SIZE];
    if (m) out.push(m);
  }
  return out;
}

export interface ChatTab {
  id: string;
  label: string;
  /** A Pair Chat with someone who left: read-only. */
  archived: boolean;
  unread: boolean;
  seq: number;
  messages: (ChatMessage & { name: string; mine: boolean })[];
}

/**
 * The chat selector, in order: my live Pair Chats (the first is the default), the Group Chat, then
 * archived Pair Chats. A Pair Chat I've never been in a Room with is unknown to me, so archived ones
 * come from `lastRead`, which every client fills for its live pairs. `pairs` holds the Pair Chats
 * streamed so far; `names` holds names of people who have left.
 */
export function chatTabs(view: RoomView, me: string, pairs: Record<string, RawChat | null>, names: Record<string, string>): ChatTab[] {
  const name = (uid: string) => view.members.find((m) => m.uid === uid)?.name ?? names[uid] ?? "Someone";
  const tab = (id: string, label: string, archived: boolean, chat: RawChat | null | undefined): ChatTab => {
    const seq = chat?.seq ?? 0;
    return {
      id,
      label,
      archived,
      seq,
      unread: seq > (view.lastRead[id] ?? 0),
      messages: chatMessages(chat).map((m) => ({ ...m, name: name(m.from), mine: m.from === me })),
    };
  };
  const live = view.members.filter((m) => !m.isMe).map((m) => tab(pairId(me, m.uid), m.name, false, pairs[pairId(me, m.uid)]));
  const liveIds = new Set(live.map((t) => t.id));
  const group = view.members.length >= 3 || (view.groupChat?.seq ?? 0) > 0 ? [tab(GROUP_CHAT, "Group", false, view.groupChat)] : [];
  const archived = Object.keys(view.lastRead)
    .filter((id) => id !== GROUP_CHAT && !liveIds.has(id))
    .map((id) => {
      const other = id.split("_").find((u) => u !== me) ?? me;
      return tab(id, name(other), true, pairs[id]);
    });
  return [...live, ...group, ...archived];
}

