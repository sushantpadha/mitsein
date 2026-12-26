// The only module that knows about Rooms. It reads and writes them through a Store (Firebase or in memory).
import { jamUrl } from "./jam";
import { validBirthday } from "./birthdays";
import { deviceZone, isZone } from "./calendar";
import { EXISTS, increment, serverTimestamp, type Expect, type Store } from "./store";
import { cleanWorkingOn } from "./working-on";
import type { RawParty } from "./party-start";
import { endingFocus, focusMinutes, focusSpans, grownDays, LOG_KEEP, type DayFigure, type FocusLog, type Together, type Span } from "./together";
import type { RawRadio } from "./radio";
import { breakStart, deriveTimer, OPEN_MAX, timerChangedAt, type BreakActivity, type RawTimer, endedWithHost, timersNow } from "./timers";
import { AWAY_AFTER, PLACE_MAX, type Place } from "./places";
import { drinkOf, type DrinkKind } from "./drinks";
import { basketFor } from "./garden/basket";
import { gardenClient } from "./garden/client";
import { merchantClient } from "./garden/merchant-client";
import { festivalClient } from "./garden/festival-client";
import { FESTIVAL_KEEP, type Festivals } from "./festivals";
import type { Envelope } from "./letters";
import { lettersClient, watchLetters } from "./letters-client";
import { fishingClient, type Found, type RawFishing } from "./garden/fishing-client";
import { farmClient, type FarmPlay } from "./farm/client";
import type { Bonds } from "./farm/bond";
import type { CuddleKind, RawCuddle } from "./couch";
import { remember, type Throw } from "./farm/fetch";
import type { RawAnimal } from "./farm/growth";
import { cookingClient, type RawCooking } from "./garden/cooking-client";
import { servingClient, type RawDish } from "./garden/serving-client";
import type { PantryItem, RawCrop } from "./garden/growth";
import { collectionClient, trackingFinds } from "./collection-client";
import { goalsClient } from "./goals-client";
import type { GoalLog } from "./seasonal-goals";
import { decorClient } from "./decor-client";
import { poolClient } from "./pool/client";
import { flickClient } from "./flick/client";
import { tableClient } from "./team-match-client";
import { gamesTableClient } from "./table/client";
import type { RawTable } from "./table/game";
import { TABLE_GAMES, type TableGame } from "./team-match";

export type Base = "cat" | "dog" | "octopus";
export interface Character {
  base: Base;
  tint: string;
  head: string;
  face: string;
  neck: string;
}
export interface Profile {
  name: string;
  character: Character;
  rooms?: Record<string, true>;
}
export type Device = "phone" | "desktop";
export interface RawMember {
  desk: string;
  joinedAt: number;
  lastSeen?: number;
  manualAway?: boolean;
  /** The Member's "Working on" line for this Room. */
  workingOn?: string;
  inboxClearedAt?: number;
  /** Their own time zone, stored on connect: Letters to them open on their morning. */
  tz?: string;
  /** Kinds whose first find I have been shown. */
  foundSeen?: Record<string, true>;
  /** The `seq` I've read up to, by chat id. */
  lastRead?: Record<string, number>;
}
export interface RawConnection {
  device: Device;
  lastActive: number;
}
export const actionKinds = ["smile", "heart", "hug", "kiss", "drink-water", "marshmallow"] as const;
export type ActionKind = (typeof actionKinds)[number];
export const reactionKinds = ["aww", "haha", "thanks", "return-it"] as const;
export type ReactionKind = (typeof reactionKinds)[number];
/** Physical Actions: the sender's Character walks over to do them. A separate list from `actionKinds`. */
export const physicalKinds = ["kiss", "hug", "fill-mug", "fill-water", "serve"] as const;
export type PhysicalKind = (typeof physicalKinds)[number];
export type RawEvent =
  | { type: "action"; from: string; to: string; kind: ActionKind; at: number }
  | { type: "physical"; from: string; to: string; kind: PhysicalKind; at: number; drink?: DrinkKind; /** The kind of Dish served. */ dish?: string }
  | { type: "reaction"; from: string; to: string; kind: ReactionKind; at: number; replyTo: string };

export interface RawRoom {
  meta: { name: string; createdAt: number; joinKey: string; theme?: RoomTheme; ritual?: Ritual; jamLink?: string; /** The IANA zone the Room's dates are in. Any Member can change it. */ tz?: string };
  desks: Record<string, string> | string[];
  members: Record<string, RawMember>;
  connections?: Record<string, Record<string, RawConnection>>;
  /** By game, then Member: an entry for each of their tabs that has that game's screen open. */
  atTable?: Partial<Record<TableGame, Record<string, Record<string, true>>>>;
  /** `level` is sips left, 0..FULL; a Room from before v3 has none, which reads as full. */
  mugs?: Record<string, { level?: number; refilledAt: number; drink?: DrinkKind }>;
  bottles?: Record<string, { level?: number; refilledAt: number }>;
  /** The tome's secret (party.ts, party-start.ts): each Member's latest triple tap, and the last show's marker. */
  party?: RawParty;
  /** The one Football: where it rests (Room px, its feet), who kicked it last and when. */
  football?: { x: number; y: number; by: string; at: number; via?: { x: number; y: number }[] };
  /** The Tower: absent until its first pull, which reads as a fresh Tower. */
  tower?: RawTower;
  /** The game out on the Games table. */
  gamesTable?: RawTable;
  events?: Record<string, RawEvent>;
  timers?: Record<string, RawTimer>;
  /** Each Member's birthday in this Room, "MM-DD". Only Members can read it. */
  birthdays?: Record<string, string>;
  /** What Members gave to each weekend's festival. Kept after they leave; old weeks are trimmed. */
  festivals?: Festivals;
  /** Where each Member last sent their Character. */
  places?: Record<string, Place>;
  /** Each Member's finished Focuses, for together time. */
  focusLog?: Record<string, FocusLog>;
  /** The minutes each pair focused together, per day, kept for good. A leaver's pairs stay. */
  together?: Together;
  /** The Pantry items noted toward each week's Season goals (seasonal-goals.ts). */
  goals?: GoalLog;
  /** The Room's total Focus minutes, which crops and animals grow with. */
  focusTotal?: number;
  /** The Room's radio: the last track picked on a Radio Break. */
  radio?: RawRadio;
  chat?: { group?: RawChat };
  /** The Garden's six Plots, by index; an empty one is absent. */
  plots?: Record<string, RawCrop> | (RawCrop | undefined)[];
  /** The shared Pantry, by item id. */
  pantry?: Record<string, Omit<PantryItem, "id">>;
  /** What each angler shows at the Pond. */
  fishing?: Record<string, RawFishing>;
  cooking?: Record<string, RawCooking>;
  /** The Farm's animals, by id; absent until first fed or collected from. */
  farm?: Record<string, RawAnimal>;
  /** The animal each Member last petted or played with. */
  farmPlay?: Record<string, FarmPlay>;
  /** What those on the Couch are doing together (couch.ts). */
  cuddle?: RawCuddle;
  /** The animals' names where the Room has given one, and who each animal remembers (farm/bond.ts). */
  petNames?: Partial<Record<string, string>>;
  bonds?: Bonds;
  /** The Dish on each Member's Desk. */
  dishes?: Record<string, RawDish>;
  /** Everything ever found in the Room, by kind. */
  found?: Record<string, Found>;
  /** The Decorations the Room owns, by kind. */
  decorations?: Record<string, { at: number; by: string }>;
  /** What stands in each shared place, and on each Member's Desk, by kind. */
  decor?: Record<string, string>;
  deskDecor?: Record<string, string>;
}
/**
 * The Tower, a stack of layers of three blocks each. `layers` has one digit per layer, bottom first:
 * a bitmask of the blocks still there, 4 left, 2 middle, 1 right (so "7" is a full layer).
 * `seq` goes up by one with every write, so two pulls at once can't both land.
 */
export interface RawTower {
  layers: string;
  seq: number;
  by: string;
  at: number;
  /** The last pull: which layer (0 is the bottom) and slot (0 left, 1 middle, 2 right). */
  pulled?: { layer: number; slot: number };
  /** The last pull knocked it over. Only a rebuild to a fresh Tower follows. */
  fell?: true;
  /** The tallest the Tower has stood in this Room, in layers. */
  best?: number;
}
export const FRESH_TOWER = "7".repeat(18);

/** A Desk Hop run: everyone who joins plays the same world, made from `seed`, from `startsAt` (server ms). Stored at `hop/$roomId`. */
export interface HopRun {
  seed: number;
  startsAt: number;
  by: string;
}
export type HopState = "play" | "down" | "out";
/** One player in a run, written on every hop. Players whose `seed` isn't the run's are from an older run. */
export interface HopPlayer {
  seed: number;
  row: number;
  col: number;
  state: HopState;
  score: number;
  /** How many Gates this player's Chain has opened. Written by whichever member saw the Chain all on its plates. Absent is 0. */
  gates?: number;
  /** Joined after the countdown, so plays as a Chain of one. Absent is false. */
  late?: boolean;
  at: number;
}
export interface RawHop {
  run?: HopRun;
  players?: Record<string, HopPlayer>;
  /** Each Member's best score. */
  best?: Record<string, number>;
}

/** Everything a Member's client streams about one Room. */
/** Doom Castle's secret: how long the first triple tap waits for a second Member's (the rules have the same 30000). */
export const RITUAL_WINDOW = 30_000;
/** Who tapped first and when, then who joined and when it started. Kept until the theme changes, so the Room stays gold. */
export type Ritual = { first: string; at: number; second?: string; started?: number };
/** The Room's backdrop: Lofi night (the default), the Punder Meowfflin office, Cold Christmas, Beach, Doom Castle, the Rooftop or the Eclipse Observatory. */
export type RoomTheme = "eclipse" | "court" | "rooftop" | "lofi" | "office" | "christmas" | "beach";

export interface RoomState {
  /** Which Room; the client sets it, and the weather is seeded by it. */
  roomId?: string;
  room: RawRoom | null;
  profiles: Record<string, Profile>;
  /** My Letters' envelopes, and which I have read; they are stored outside the Room. */
  letters?: Record<string, Envelope>;
  lettersRead?: Record<string, true>;
  /** The Farm's throws still under way, kept here as a Member's `farmPlay` holds only their last play. Mine are in once the server has answered. */
  throws?: Throw[];
}

export interface ChatMessage {
  from: string;
  text: string;
  at: number;
}
/** A ring buffer: message n lives at key n % CHAT_SIZE; seq counts every message ever sent. */
export interface RawChat {
  seq: number;
  // Firebase hands numeric keys back as an array, which this also fits.
  messages?: Record<number, ChatMessage | null>;
}
export const CHAT_SIZE = 20;
export const CHAT_MAX = 200;
export const GROUP_CHAT = "group";
/** A Pair Chat's id: both uids, sorted. */
export const pairId = (a: string, b: string) => [a, b].sort().join("_");
/** Pair Chats live outside the Room, because a Room's read rule would let every Member read them. */
export const chatPath = (roomId: string, chatId: string) => (chatId === GROUP_CHAT ? `rooms/${roomId}/chat/group` : `pairChats/${roomId}/${chatId}`);

export const EVENT_TTL = 7 * 24 * 60 * 60_000;
/** Sips in a full Mug and a full Water Bottle. */
export const MUG_FULL = 8;
export const BOTTLE_FULL = 5;
/** The two things a Member drinks from. A Drink is only the beverage in a Mug. */
export type Vessel = "mug" | "bottle";
const FULL = { mug: MUG_FULL, bottle: BOTTLE_FULL };

/** A Reaction's key is derived from its Action's, so the rules allow only one. */
export const reactionKey = (actionId: string) => `${actionId}_r`;

export const defaultCharacter: Character = { base: "cat", tint: "#f2c48d", head: "", face: "", neck: "" };

/** Per-Member branches of a Room, cleared when a Member leaves. */
const memberParts = ["members", "connections", "mugs", "bottles", "timers", "focusLog", "places", "birthdays", "fishing", "cooking", "dishes", "deskDecor", "farmPlay"];

export type RoomErrorCode = "full" | "invalid-link" | "already-member";
export class RoomError extends Error {
  constructor(
    readonly code: RoomErrorCode,
    readonly roomId?: string,
  ) {
    super(code);
  }
}

function newJoinKey() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => abc[b % abc.length]).join("");
}

export interface Presence {
  /** Marks this connection as just used (call on activity, throttled). */
  markActive(): Promise<void>;
  /** Closes this connection's presence and stamps last seen. */
  disconnect(): Promise<void>;
}

export type RoomClient = ReturnType<typeof roomClient>;

/** Who is signed in; Firebase's `Auth` fits. */
export interface SignedIn {
  currentUser: { uid: string; displayName: string | null; email: string | null } | null;
}

export function roomClient(auth: SignedIn, raw: Store, zone: () => string | undefined = deviceZone) {
  const { store, findPending } = trackingFinds(raw);
  const uid = () => {
    const u = auth.currentUser;
    if (!u) throw new Error("not signed in");
    return u.uid;
  };
  /** The Drink in my Mug now; coffee if it has none. */
  const myDrink = async (roomId: string) => drinkOf(await store.get(`rooms/${roomId}/mugs/${uid()}/drink`));
  /** This client's open presence connections, by roomId. */
  const presences = new Map<string, Presence>();
  /** By roomId: resolves once the last presence write, which may forget my Place, has been made. */
  const settled = new Map<string, Promise<unknown>>();
  const now = () => store.now();
  const lastRead = (roomId: string, chatId: string) => `rooms/${roomId}/members/${uid()}/lastRead/${chatId}`;
  /** Adds a child with a new key under `path`. */
  const add = (path: string, value: unknown) => store.set(`${path}/${store.newKey(path)}`, value);
  /** `changes` with their paths under `base`. */
  const within = (base: string, changes: Record<string, unknown>) => Object.fromEntries(Object.entries(changes).map(([k, v]) => [`${base}/${k}`, v]));

  /**
   * Keeps what I focused together with each other Member, per day, from the days both Focus logs still hold.
   * Only a figure that grew is written, so running it again, or on two devices, changes nothing.
   */
  const saveTogether = async (roomId: string) => {
    const at = `rooms/${roomId}`;
    const [members, logs, timers, kept] = await Promise.all(["members", "focusLog", "timers", "together"].map((part) => store.get(`${at}/${part}`)));
    const stand = timersNow(timers ?? {}, logs ?? {});
    const spans = Object.fromEntries(Object.keys(members ?? {}).map((u) => [u, focusSpans(logs?.[u], stand[u], now())]));
    const grown = grownDays(kept ?? undefined, spans, uid(), now());
    await Promise.allSettled(grown.map(({ a, b, d, m }) => store.transaction(`${at}/together/${a}/${b}/d${d}`, (old: DayFigure | null) => ((old?.m ?? 0) < m ? { d, m } : undefined))));
  };

  /** `who`'s timer as it stands: a Focus with no end that they joined is over when the host's is. */
  const timerOf = async (roomId: string, who: string): Promise<RawTimer | undefined> => {
    const raw: RawTimer | undefined = (await store.get(`rooms/${roomId}/timers/${who}`)) ?? undefined;
    const host = raw?.open && raw.joinedFocusOf;
    if (!raw || !host) return raw;
    const [theirs, log] = await Promise.all([store.get(`rooms/${roomId}/timers/${host}`), store.get(`rooms/${roomId}/focusLog/${host}`)]);
    return endedWithHost(raw, theirs ?? undefined, log ?? undefined);
  };

  /**
   * Logs a Focus of mine and adds it to the Room's total in one write, so it is never logged but not counted. The entry
   * is keyed by its start and written once, so two devices ending one Focus count it once.
   */
  const logSpan = async (roomId: string, span: Span) => {
    const entry = `rooms/${roomId}/focusLog/${uid()}/f${span.s}`;
    if ((await store.get(entry)) !== null) return;
    const minutes = focusMinutes(span);
    try {
      await store.update({ [entry]: span, ...(minutes ? { [`rooms/${roomId}/focusTotal`]: increment(minutes) } : {}) }, { [entry]: null });
    } catch (e) {
      // Another device's entry landed first, and counted it.
      if ((await store.get(entry)) === null) throw e;
      return;
    }
    // Not awaited: the timer write shouldn't wait for it, and opening the Room saves it again.
    void saveTogether(roomId).catch(() => {});
  };

  /** Logs the Focus my next timer write ends, if any, and returns my timer's lengths. Call it before every write to my timer. `at` is when it ends, else now. */
  const myTimer = async (roomId: string, at?: number) => {
    const raw = await timerOf(roomId, uid());
    const span = endingFocus(raw, at ?? now());
    if (span) await logSpan(roomId, span);
    return deriveTimer(raw, 0);
  };

  /** By roomId: settles once the last change to my timer has sent its write. */
  const turns = new Map<string, Promise<unknown>>();
  /**
   * Makes the changes to my timer one at a time, in the order they were asked for, so none writes over a later one.
   * Each holds the next back only until its write is sent: reads see it from then, answered by the server or not.
   */
  const inTurn = async (roomId: string, change: () => Promise<{ sent: Promise<unknown> } | void>): Promise<void> => {
    const turn = (turns.get(roomId) ?? Promise.resolve()).then(change);
    turns.set(roomId, turn.catch(() => {}));
    await (await turn)?.sent;
  };

  /**
   * My running Break as a raw timer. A Focus that rolled into a Break is still
   * stored as a Focus, which the rules don't count, so `rolled` says it must be
   * written out as a Break first.
   */
  const myBreak = async (roomId: string) => {
    const raw = await timerOf(roomId, uid());
    const t = deriveTimer(raw, now());
    if (!raw || t.phase !== "break") throw new Error("not on a Break");
    if (raw.phase === "break") return { timer: raw, rolled: false };
    await myTimer(roomId);
    // It changed when the Focus ran out, not now, so a Place sent since still counts.
    const timer: RawTimer = { phase: "break", startedAt: raw.endsAt, changedAt: raw.endsAt, endsAt: t.endsAt, focusMin: t.focusMin, breakMin: t.breakMin };
    return { timer, rolled: true };
  };

  /** The host a timer was joined from, while they're still a Member: the rules refuse one who has left. */
  const stillHere = async (roomId: string, t: Pick<RawTimer, "joinedBreakOf" | "joinedFocusOf">) => {
    const host = t.joinedBreakOf ?? t.joinedFocusOf;
    if (!host || (await store.get(`rooms/${roomId}/members/${host}`)) === null) return {};
    return t.joinedBreakOf ? { joinedBreakOf: host } : { joinedFocusOf: host };
  };

  const fishing = fishingClient(store, uid);
  const cooking = cookingClient(store, uid);
  const farm = farmClient(store, uid);
  /** What a Break Activity with a spot of its own writes beside it. */
  const spotEntry = async (roomId: string, activity?: BreakActivity) => (activity === "fish" ? fishing.fishingEntry(roomId) : activity === "cook" ? cooking.cookingEntry(roomId) : undefined);

  return {
    /** The server's clock, as best this client knows it. */
    now,
    ...gardenClient(store, uid),
    ...farm,
    /** Picks what those on the Couch do together, for all of them; null is just sitting. */
    setCuddle(roomId: string, kind: CuddleKind | null) {
      return store.set(`rooms/${roomId}/cuddle`, kind && { kind, by: uid(), at: serverTimestamp() });
    },
    ...goalsClient(store),
    ...servingClient(store, uid),
    ...merchantClient(store, uid),
    ...festivalClient(store, uid),
    ...lettersClient(store, uid),
    ...fishing,
    ...cooking,
    ...gamesTableClient(store, uid),
    findPending,
    saveTogether,
    ...collectionClient(store, uid),
    ...decorClient(store, uid),
    ...flickClient(store, uid),
    ...poolClient(store, uid),
    ...tableClient(store, uid),

    /** Creates the profile on first sign-in. */
    async ensureProfile() {
      const me = uid();
      if ((await store.get(`profiles/${me}/name`)) !== null) return;
      const u = auth.currentUser!;
      const name = (u.displayName || u.email?.split("@")[0] || "Someone").slice(0, 60);
      await store.update(within(`profiles/${me}`, { name, character: defaultCharacter }));
    },

    /** With the welcome basket, all in one write; if that is refused, the Room is made without it. */
    async createRoom(name: string, gifts = true) {
      const me = uid();
      const roomId = store.newKey("rooms");
      const joinKey = newJoinKey();
      const tz = zone();
      const make = (extra: object) =>
        store.update({
          [`rooms/${roomId}`]: {
            meta: { name, createdAt: serverTimestamp(), joinKey, ...(tz ? { tz } : {}) },
            desks: { 0: me },
            members: { [me]: { desk: "0", joinedAt: serverTimestamp(), joinKey } },
            mugs: { [me]: { level: MUG_FULL, refilledAt: serverTimestamp(), drink: "coffee" } },
            bottles: { [me]: { level: BOTTLE_FULL, refilledAt: serverTimestamp() } },
            ...extra,
          },
          [`joinKeys/${joinKey}`]: roomId,
          [`profiles/${me}/rooms/${roomId}`]: true,
        });
      if (gifts) {
        try {
          await make(basketFor(me, () => store.newKey(`rooms/${roomId}/pantry`)));
          return { roomId, joinKey };
        } catch (e) {
          if (!/permission/i.test(String(e))) throw e;
          console.warn("No welcome basket:", e);
        }
      }
      await make({});
      return { roomId, joinKey };
    },

    /** Resolves to the roomId, or rejects with a RoomError. */
    async joinRoom(joinKey: string): Promise<string> {
      const me = uid();
      const roomId: string | null = await store.get(`joinKeys/${joinKey}`);
      if (!roomId) throw new RoomError("invalid-link");
      if ((await store.get(`rooms/${roomId}/members/${me}`)) !== null) throw new RoomError("already-member", roomId);
      // Non-Members can't see which Desks are free, so try each; the rules
      // only let a Desk be claimed while it is empty.
      for (let desk = 0; desk < 4; desk++) {
        try {
          const claim = {
            [`rooms/${roomId}/desks/${desk}`]: me,
            [`rooms/${roomId}/members/${me}`]: { desk: String(desk), joinedAt: serverTimestamp(), joinKey },
            [`rooms/${roomId}/mugs/${me}`]: { level: MUG_FULL, refilledAt: serverTimestamp(), drink: "coffee" },
            [`rooms/${roomId}/bottles/${me}`]: { level: BOTTLE_FULL, refilledAt: serverTimestamp() },
            [`profiles/${me}/rooms/${roomId}`]: true,
          };
          await store.update(claim, { [`rooms/${roomId}/desks/${desk}`]: null, [`rooms/${roomId}/meta/joinKey`]: joinKey });
          return roomId;
        } catch (e) {
          if (!/permission/i.test(String(e))) throw e;
        }
      }
      throw new RoomError("full", roomId);
    },

    async listMyRooms() {
      const ids = Object.keys((await store.get(`profiles/${uid()}/rooms`)) ?? {});
      const rooms = await Promise.all(
        ids.map(async (roomId) => {
          try {
            const name: string | null = await store.get(`rooms/${roomId}/meta/name`);
            return name === null ? null : { roomId, name };
          } catch {
            return null;
          }
        }),
      );
      return rooms.filter((x) => x !== null);
    },

    async setCharacter(character: Character) {
      await store.set(`profiles/${uid()}/character`, character);
    },

    async renameRoom(roomId: string, name: string) {
      await store.set(`rooms/${roomId}/meta/name`, name);
    },

    async setTheme(roomId: string, theme: RoomTheme) {
      const path = `rooms/${roomId}/meta`;
      await store.update({ [`${path}/theme`]: theme, ...(theme === "court" ? {} : { [`${path}/ritual`]: null }) });
    },

    /** My triple tap on Doom Castle's tome: the first waits for another Member's, which starts the Incursion for everyone. */
    async invokeCourt(roomId: string) {
      const who = uid(), path = `rooms/${roomId}/meta`;
      if ((await store.get(`${path}/theme`)) !== "court") return;
      await store.transaction(`${path}/ritual`, (r: Ritual | null) => {
        const at = now();
        if (r?.started != null) return;
        if (!r || at - r.at > RITUAL_WINDOW) return { first: who, at };
        if (r.first !== who && at >= r.at) return { ...r, second: who, started: at };
      });
    },

    /** Any Member can change the Room's time zone, to one this device knows. */
    async setTimeZone(roomId: string, tz: string) {
      if (!isZone(tz)) throw new Error("not a time zone");
      await store.set(`rooms/${roomId}/meta/tz`, tz);
    },

    /** Any Member can set the Jam link (only what `jamUrl` allows) or clear it with null. */
    async setJamLink(roomId: string, link: string | null) {
      const url = link === null ? null : jamUrl(link);
      if (link !== null && !url) throw new Error("not a music link");
      await store.set(`rooms/${roomId}/meta/jamLink`, url);
    },

    /** Replaces the share link; the old one stops working. Returns the new joinKey. */
    async resetLink(roomId: string) {
      const old: string = await store.get(`rooms/${roomId}/meta/joinKey`);
      const joinKey = newJoinKey();
      await store.update({
        [`rooms/${roomId}/meta/joinKey`]: joinKey,
        [`joinKeys/${joinKey}`]: roomId,
        [`joinKeys/${old}`]: null,
      });
      return joinKey;
    },

    /** Leaves the Room, freeing my Desk. The last Member out deletes the Room. */
    async leaveRoom(roomId: string) {
      const me = uid();
      // My last days with the others, before my Focus log goes.
      await saveTogether(roomId).catch(() => {});
      await presences.get(roomId)?.disconnect();
      const room: RawRoom | null = await store.get(`rooms/${roomId}`);
      const changes: Record<string, null> = { [`profiles/${me}/rooms/${roomId}`]: null };
      const expect: Expect = {};
      const mine = room?.members?.[me];
      if (room && mine) {
        // ponytail: two last Members leaving at the same instant can strand an empty Room; fine at this scale.
        if (Object.keys(room.members).length === 1) {
          changes[`rooms/${roomId}`] = null;
          changes[`pairChats/${roomId}`] = null;
          changes[`hop/${roomId}`] = null;
          changes[`flick/${roomId}`] = null;
          changes[`pool/${roomId}`] = null;
          changes[`letters/${roomId}`] = null;
          changes[`joinKeys/${room.meta.joinKey}`] = null;
          // Someone who just joined keeps the Room.
          for (let desk = 0; desk < 4; desk++) if (String(desk) !== mine.desk) expect[`rooms/${roomId}/desks/${desk}`] = null;
        } else {
          for (const part of memberParts) changes[`rooms/${roomId}/${part}/${me}`] = null;
          changes[`rooms/${roomId}/desks/${mine.desk}`] = null;
          // Letters to me go; the ones I sent are the readers'.
          changes[`letters/${roomId}/${me}`] = null;
          for (const game of TABLE_GAMES) changes[`rooms/${roomId}/atTable/${game}/${me}`] = null;
        }
      }
      await store.update(changes, expect);
    },

    /** Sets or clears my "Working on" line. */
    async setWorkingOn(roomId: string, text: string) {
      await store.set(`rooms/${roomId}/members/${uid()}/workingOn`, cleanWorkingOn(text));
    },

    /** Sets my birthday in this Room ("MM-DD"), or clears it with null. */
    async setBirthday(roomId: string, birthday: string | null) {
      if (birthday !== null && !validBirthday(birthday)) throw new Error("not a date");
      await store.set(`rooms/${roomId}/birthdays/${uid()}`, birthday);
    },

    /** Coming back from appearing Away also forgets my Place, so I start at my Desk. */
    async setManualAway(roomId: string, away: boolean) {
      await store.update(within(`rooms/${roomId}`, { [`members/${uid()}/manualAway`]: away, ...(away ? {} : { [`places/${uid()}`]: null }) }));
    },

    /**
     * Sends my Character to `to` (a tap on the floor). With no timer the Place alone says so; on a Break my Activity
     * becomes "stand" in the same write. Does nothing on a Focus.
     */
    async walkTo(roomId: string, to: Omit<Place, "at">): Promise<void> {
      const me = uid();
      // Coming online or back from Away forgets my Place; let that land first.
      await settled.get(roomId)?.catch(() => {});
      return inTurn(roomId, async () => {
      const phase = deriveTimer(await timerOf(roomId, me), now()).phase;
      if (phase === "focus") return;
      const within16 = (n: number, max: number) => Math.min(max, Math.max(0, Math.round(n)));
      const place = { scene: to.scene, x: within16(to.x, PLACE_MAX.x), y: within16(to.y, PLACE_MAX.y), at: serverTimestamp() };
      if (phase === "none") return { sent: store.set(`rooms/${roomId}/places/${me}`, place) };
      const { timer, rolled } = await myBreak(roomId);
      return {
        sent: store.update(
          within(`rooms/${roomId}`, {
            ...(rolled ? { [`timers/${me}`]: { ...timer, activity: "stand" } } : { [`timers/${me}/activity`]: "stand" }),
            [`places/${me}`]: place,
          }),
        ),
      };
      });
    },

    /** Forgets my Place: back to my Desk. */
    async sitDown(roomId: string) {
      await settled.get(roomId)?.catch(() => {});
      await store.set(`rooms/${roomId}/places/${uid()}`, null);
    },

    /** Fills my Mug with `drink` (default: what it last held), replacing whatever was left. */
    async refill(roomId: string, drink?: DrinkKind) {
      const d = drink ?? (await myDrink(roomId));
      await store.set(`rooms/${roomId}/mugs/${uid()}`, { level: MUG_FULL, refilledAt: serverTimestamp(), drink: d });
    },

    async refillBottle(roomId: string): Promise<void> {
      await store.set(`rooms/${roomId}/bottles/${uid()}`, { level: BOTTLE_FULL, refilledAt: serverTimestamp() });
    },
    /** Takes one sip from my Mug or Water Bottle. A missing level counts as full; an empty one stays empty. */
    async sip(roomId: string, vessel: Vessel): Promise<void> {
      await store.transaction(`rooms/${roomId}/${vessel}s/${uid()}/level`, (level: number | null) => {
        const old = level ?? FULL[vessel];
        return old > 0 ? old - 1 : undefined;
      });
    },
    /** Sets my Break Activity. Only while I'm on a Break. */
    setBreakActivity(roomId: string, activity: BreakActivity): Promise<void> {
      return inTurn(roomId, async () => {
        const { timer } = await myBreak(roomId);
        const next = { ...timer, activity };
        const entry = await spotEntry(roomId, activity);
        if (!entry) return { sent: store.set(`rooms/${roomId}/timers/${uid()}`, next) };
        return { sent: store.update(within(`rooms/${roomId}`, { [`timers/${uid()}`]: next, ...entry })) };
      });
    },
    /**
     * "Add 5 minutes" (or `minutes`), to my timer alone: a running Break ends that much later, and one that has run out starts
     * again for it, at `activity`. Either way it is the same Break (`breakStart`). Does nothing on a Focus.
     */
    addBreakTime(roomId: string, activity: BreakActivity, minutes = 5): Promise<void> {
      return inTurn(roomId, async () => {
        const path = `rooms/${roomId}/timers/${uid()}`;
        const t = now(), more = minutes * 60_000;
        const raw = await timerOf(roomId, uid());
        const phase = deriveTimer(raw, t).phase;
        if (phase === "focus") return;
        if (phase === "break") {
          const { timer } = await myBreak(roomId);
          const { joinedBreakOf, ...own } = timer;
          return { sent: store.set(path, { ...own, ...(await stillHere(roomId, { joinedBreakOf })), endsAt: timer.endsAt! + more, activity }) };
        }
        const { focusMin, breakMin } = await myTimer(roomId);
        return { sent: store.set(path, { phase: "break", startedAt: breakStart(raw) ?? t, endsAt: t + more, focusMin, breakMin, activity, changedAt: serverTimestamp() }) };
      });
    },

    /** Moves the Football to x, y (Room px), rolling through the bounce points `via` (at most 2). Only while I'm on a Break. */
    /** Picks the track for everyone on my Radio Break. */
    setRadio(roomId: string, track: number): Promise<void> {
      return inTurn(roomId, async () => {
        const { timer, rolled } = await myBreak(roomId);
        if (rolled || timer.activity !== "radio") throw new Error("not on a Radio Break");
        return { sent: store.set(`rooms/${roomId}/radio`, { track, by: uid(), at: serverTimestamp(), endsAt: timer.endsAt }) };
      });
    },

    /** My triple tap on the tome. `finishes`: it completes the group, so it also sets the marker that keeps the next show away (refused within 30 seconds of the last). */
    tapParty: (roomId: string, finishes: boolean): Promise<void> =>
      store.update(within(`rooms/${roomId}/party`, { [`taps/${uid()}`]: serverTimestamp(), ...(finishes ? { by: uid(), at: serverTimestamp() } : {}) })),

    kickFootball(roomId: string, x: number, y: number, via: { x: number; y: number }[] = []): Promise<void> {
      return inTurn(roomId, async () => {
        const me = uid();
        const { timer, rolled } = await myBreak(roomId);
        return {
          sent: store.update(
            within(`rooms/${roomId}`, {
              ...(rolled ? { [`timers/${me}`]: timer } : {}),
              football: { x, y, by: me, at: serverTimestamp(), ...(via.length ? { via } : {}) },
            }),
          ),
        };
      });
    },

    /**
     * Writes the Tower after my pull (or a rebuild) on my Break. `seq` must be one more than the stored one,
     * so a pull that raced another is rejected; read `tower.seq` from the view and pass it plus one.
     */
    writeTower(roomId: string, tower: Omit<RawTower, "by" | "at">): Promise<void> {
      return inTurn(roomId, async () => {
        const me = uid();
        const { timer, rolled } = await myBreak(roomId);
        return {
          sent: store.update(
            within(`rooms/${roomId}`, {
              ...(rolled ? { [`timers/${me}`]: timer } : {}),
              tower: { ...tower, by: me, at: serverTimestamp() },
            }),
            { [`rooms/${roomId}/tower/seq`]: tower.seq - 1 || null },
          ),
        };
      });
    },

    /** Starts a new Desk Hop run on my Break, `delayMs` from now so others can join at the start. */
    async startHop(roomId: string, seed: number, delayMs = 3000): Promise<HopRun> {
      const me = uid();
      let run!: HopRun;
      await inTurn(roomId, async () => {
        const { timer, rolled } = await myBreak(roomId);
        run = { seed, startsAt: now() + delayMs, by: me };
        return { sent: store.update({ ...(rolled ? { [`rooms/${roomId}/timers/${me}`]: timer } : {}), [`hop/${roomId}/run`]: run }) };
      });
      return run;
    },
    /** Writes where I am in the run. Not tied to a Break, so a run outlasts the Break it started in. */
    async hopMove(roomId: string, p: Omit<HopPlayer, "at">): Promise<void> {
      await store.set(`hop/${roomId}/players/${uid()}`, { ...p, at: serverTimestamp() });
    },
    /** Saves `score` as my best if it beats it. */
    async hopBest(roomId: string, score: number): Promise<void> {
      await store.transaction(`hop/${roomId}/best/${uid()}`, (old: number | null) => (old === null || score > old ? score : undefined));
    },
    /** Streams `hop/$roomId`. Returns unsubscribe. */
    watchHop(roomId: string, onHop: (h: RawHop) => void, onError: (e: Error) => void = () => {}) {
      return store.watch(`hop/${roomId}`, (h) => onHop(h ?? {}), onError);
    },

    /**
     * Registers presence for this connection. The server removes it (and
     * stamps lastSeen) if the connection drops, even if the client crashed.
     */
    connect(roomId: string, device: Device): Presence {
      const me = uid();
      const connections = `rooms/${roomId}/connections/${me}`;
      const conn = `${connections}/${store.newKey(connections)}`;
      const lastSeen = `rooms/${roomId}/members/${me}/lastSeen`;
      // The rules refuse these writes once I've left the Room.
      const member = { [`rooms/${roomId}/members/${me}/desk`]: EXISTS };
      const place = `rooms/${roomId}/places/${me}`;
      const announce = (forgetPlace: boolean) => store.update({ [conn]: { device, lastActive: serverTimestamp() }, ...(forgetPlace ? { [place]: null } : {}) }, member);
      /** No connection of mine was used lately (so none at all, coming online), or I chose to appear Away. */
      const wasAway = async () => {
        const [conns, manual] = await Promise.all([store.get(connections), store.get(`rooms/${roomId}/members/${me}/manualAway`)]);
        return !!manual || !Object.values((conns ?? {}) as Record<string, RawConnection>).some((c) => now() - c.lastActive <= AWAY_AFTER);
      };
      // Until the first announce, which forgets my Place unless another device kept me Online, `walkTo` waits.
      let announced = () => {};
      settled.set(roomId, new Promise<void>((resolve) => (announced = resolve)));
      let stopped = false;
      let gone: Promise<void> | undefined;
      const stop = store.watchConnected(async (connected) => {
        if (!connected) return;
        try {
          await store.onDisconnect(conn).remove();
          await store.onDisconnect(lastSeen, member).set(serverTimestamp());
          // disconnect() may have run while we awaited; don't re-announce.
          const away = await wasAway().catch(() => true);
          if (!stopped) await announce(away);
        } catch {
          // Not a Member any more; nothing to announce.
        }
        announced();
      });
      const presence: Presence = {
        markActive() {
          const before = settled.get(roomId) ?? Promise.resolve();
          const done = before.catch(() => {}).then(async () => {
            const away = await wasAway().catch(() => false);
            if (!stopped) await announce(away);
          });
          settled.set(roomId, done);
          return done;
        },
        // Once: the screen asks again after I've left the Room, and the rules refuse that write, which Firebase logs.
        disconnect: () =>
          (gone ??= (async () => {
            announced();
            if (presences.get(roomId) === presence) presences.delete(roomId);
            stopped = true;
            stop();
            await Promise.all([store.onDisconnect(conn).cancel(), store.onDisconnect(lastSeen).cancel()]);
            await store.update({ [conn]: null, [lastSeen]: serverTimestamp() }, member).catch(() => {});
          })()),
      };
      presences.set(roomId, presence);
      const tz = zone(), path = `rooms/${roomId}/meta/tz`;
      // My own zone, for the Letters sent to me.
      if (tz) void store.update({ [`rooms/${roomId}/members/${me}/tz`]: tz }, member).catch(() => {});
      // A Room from before time zones takes its first opener's. The transaction only writes over null, so it never undoes a chosen zone.
      if (tz)
        void store
          .get(path)
          .then((old) => (old === null ? store.transaction(path, (v) => (v === null ? tz : undefined)) : undefined))
          .catch(() => {}); // not a Member, or another device got there first
      return presence;
    },

    async sendAction(roomId: string, to: string, kind: ActionKind) {
      const me = uid();
      if (to === me) throw new Error("can't send an Action to yourself");
      await add(`rooms/${roomId}/events`, { type: "action", from: me, to, kind, at: serverTimestamp() });
    },

    /**
     * Sends a Physical Action. The rules refuse a Kiss or Hug while the receiver is Offline; a fill also fills their Mug or
     * Water Bottle in the same write. Fill Mug carries `drink` (default: my own Mug's) and works on a full Mug.
     */
    async sendPhysical(roomId: string, to: string, kind: Exclude<PhysicalKind, "serve">, drink?: DrinkKind) {
      if (to === uid()) throw new Error("can't send an Action to yourself");
      const vessel: Vessel | null = kind === "fill-mug" ? "mug" : kind === "fill-water" ? "bottle" : null;
      const d = vessel === "mug" ? (drink ?? (await myDrink(roomId))) : undefined;
      const event = { type: "physical", from: uid(), to, kind, at: serverTimestamp(), ...(d ? { drink: d } : {}) };
      if (!vessel) return add(`rooms/${roomId}/events`, event);
      const id = store.newKey(`rooms/${roomId}/events`);
      await store.update(
        within(`rooms/${roomId}`, {
          [`events/${id}`]: event,
          [`${vessel}s/${to}/level`]: FULL[vessel],
          ...(d ? { [`mugs/${to}/drink`]: d } : {}),
        }),
      );
    },

    /** Reacts to one or more Actions sent to me. return-it also sends each Action back. */
    async react(roomId: string, actionIds: string[], kind: ReactionKind) {
      const me = uid();
      const actions = await Promise.all(actionIds.map(async (id) => [id, (await store.get(`rooms/${roomId}/events/${id}`)) as RawEvent | null] as const));
      const changes: Record<string, unknown> = {};
      // An Action takes one Reaction; the rules refuse a second.
      const unanswered: Record<string, null> = {};
      for (const [id, a] of actions) {
        if (a?.type !== "action" || a.to !== me) throw new Error("not an Action sent to me");
        unanswered[`rooms/${roomId}/events/${reactionKey(id)}`] = null;
        changes[`rooms/${roomId}/events/${reactionKey(id)}`] = { type: "reaction", from: me, to: a.from, kind, at: serverTimestamp(), replyTo: id };
        if (kind === "return-it") {
          changes[`rooms/${roomId}/events/${store.newKey(`rooms/${roomId}/events`)}`] = { type: "action", from: me, to: a.from, kind: a.kind, at: serverTimestamp() };
        }
      }
      await store.update(changes, unanswered);
    },

    /** Sends a chat message. The rules refuse a stale seq, so a clash with another sender retries. */
    async sendChat(roomId: string, chatId: string, text: string) {
      const me = uid();
      const path = chatPath(roomId, chatId);
      for (let tries = 1; ; tries++) {
        const stored: number | null = await store.get(`${path}/seq`);
        const seq = stored ?? 0;
        try {
          const message = { from: me, text, at: serverTimestamp() };
          await store.update(within(path, { seq: seq + 1, [`messages/${seq % CHAT_SIZE}`]: message }), { [`${path}/seq`]: stored });
          await store.set(lastRead(roomId, chatId), seq + 1);
          return;
        } catch (e) {
          if (tries === 5 || !/permission/i.test(String(e))) throw e;
        }
      }
    },

    /** Streams one chat. Returns unsubscribe. */
    watchChat(roomId: string, chatId: string, onChat: (c: RawChat | null) => void, onError: (e: Error) => void = () => {}) {
      return store.watch(chatPath(roomId, chatId), onChat, onError);
    },

    /** Marks a chat read up to `seq`, on every device. */
    async markRead(roomId: string, chatId: string, seq: number) {
      await store.set(lastRead(roomId, chatId), seq);
    },

    /** A name for someone who may have left the Room. */
    async profileName(who: string): Promise<string> {
      return (await store.get(`profiles/${who}/name`)) ?? "Someone";
    },

    /** Clears my Inbox without reacting, on every device. */
    async dismissInbox(roomId: string) {
      await store.set(`rooms/${roomId}/members/${uid()}/inboxClearedAt`, serverTimestamp());
    },

    /** Housekeeping on opening a Room: saves the hours focused together, then deletes events older than 7 days, my Focus log older than 8, and festivals older than 14. */
    async trimEvents(roomId: string) {
      // First, while my old log entries are still there.
      await saveTogether(roomId).catch(() => {});
      const old = await store.childrenUpTo(`rooms/${roomId}/events`, "at", now() - EVENT_TTL);
      // One by one, so an event the server thinks is still fresh can't block the rest.
      const deletes = Object.keys(old).map((id) => store.set(`rooms/${roomId}/events/${id}`, null));
      const log: FocusLog | null = await store.get(`rooms/${roomId}/focusLog/${uid()}`);
      // The Focus still on my Timer keeps its entry, or my next timer change would count it again.
      const timer: RawTimer | null = await store.get(`rooms/${roomId}/timers/${uid()}`);
      const current = timer?.phase === "focus" ? `f${timer.startedAt}` : undefined;
      for (const [k, x] of Object.entries(log ?? {})) if (k !== current && x.e < now() - LOG_KEEP) deletes.push(store.set(`rooms/${roomId}/focusLog/${uid()}/${k}`, null));
      const weeks: Festivals = (await store.get(`rooms/${roomId}/festivals`)) ?? {};
      for (const [week, entries] of Object.entries(weeks))
        for (const [who, x] of Object.entries(entries)) if (x.at < now() - FESTIVAL_KEEP) deletes.push(store.set(`rooms/${roomId}/festivals/${week}/${who}`, null));
      await Promise.allSettled(deletes);
    },

    /**
     * Logs my Focus once it has run out, so that the Room's crops and animals grow then and not at my next timer change.
     * The Timer stays as it is. One that ended before the log's keep is left to that change: its entry may have been
     * tidied away, and writing it again would count it twice.
     */
    logFocus(roomId: string): Promise<void> {
      return inTurn(roomId, async () => {
        const path = `rooms/${roomId}/timers/${uid()}`;
        const t = await timerOf(roomId, uid());
        if (t?.phase !== "focus" || t.endsAt! > now() || t.endsAt! <= now() - LOG_KEEP) return;
        const { focusMin, breakMin } = await myTimer(roomId);
        // One the host ended is still stored as running: write the stop, as of when theirs was.
        const stored: number | null = await store.get(`${path}/endsAt`);
        if (stored !== t.endsAt) return { sent: store.set(path, { phase: "none", focusMin, breakMin, changedAt: t.endsAt }) };
      });
    },

    /** Starts my own Focus, of my own Length or with no end. */
    startFocus(roomId: string, noEnd = false) {
      return inTurn(roomId, async () => {
        const { focusMin, breakMin } = await myTimer(roomId);
        const t = now();
        return { sent: store.set(`rooms/${roomId}/timers/${uid()}`, { phase: "focus", startedAt: t, endsAt: t + (noEnd ? OPEN_MAX : focusMin * 60_000), ...(noEnd ? { open: true } : {}), focusMin, breakMin, changedAt: serverTimestamp() }) };
      });
    },

    /** Starts my own Break now, which invites the Room. Also ends a running Focus, and then lasts as long as that round's Break. */
    startBreak(roomId: string, activity?: BreakActivity) {
      return inTurn(roomId, async () => {
        const { focusMin, breakMin, endsAt, roundBreak } = await myTimer(roomId);
        const t = now();
        const timer = { phase: "break", startedAt: t, endsAt: t + ((endsAt! > t && roundBreak) || breakMin) * 60_000, focusMin, breakMin, changedAt: serverTimestamp(), ...(activity ? { activity } : {}) };
        const entry = await spotEntry(roomId, activity);
        if (!entry) return { sent: store.set(`rooms/${roomId}/timers/${uid()}`, timer) };
        return { sent: store.update(within(`rooms/${roomId}`, { [`timers/${uid()}`]: timer, ...entry })) };
      });
    },

    /** Joins another Member's Break, sharing its end time, at `activity` if given. */
    joinBreak(roomId: string, host: string, activity?: BreakActivity) {
      return inTurn(roomId, async () => {
        const t = now();
        const hostTimer = deriveTimer(await timerOf(roomId, host), t);
        if (hostTimer.phase !== "break" || hostTimer.joinedBreakOf) throw new Error("no open Break to join");
        const { focusMin, breakMin } = await myTimer(roomId);
        return { sent: store.set(`rooms/${roomId}/timers/${uid()}`, { phase: "break", startedAt: t, endsAt: hostTimer.endsAt, focusMin, breakMin, joinedBreakOf: host, changedAt: serverTimestamp(), ...(activity ? { activity } : {}) }) };
      });
    },

    /** Joins another Member's Focus, sharing its end time and the length of the Break after it. Joining a joined Focus joins its host. */
    joinFocus(roomId: string, host: string) {
      return inTurn(roomId, async () => {
        const t = now();
        const hostTimer = deriveTimer(await timerOf(roomId, host), t);
        if (hostTimer.phase !== "focus") throw new Error("no Focus to join");
        const { focusMin, breakMin } = await myTimer(roomId);
        // The rules only accept a host who is still a Member.
        const root = hostTimer.joinedFocusOf && (await store.get(`rooms/${roomId}/members/${hostTimer.joinedFocusOf}`)) !== null ? hostTimer.joinedFocusOf : host;
        const rest = hostTimer.roundBreak ?? hostTimer.breakMin;
        // The rules cap a Focus with no end at OPEN_MAX from its start, and my clock may be a little behind the host's.
        const startedAt = hostTimer.openMs !== undefined ? Math.max(t, hostTimer.endsAt! - OPEN_MAX) : t;
        // Kept even where it matches my own, so that changing my Lengths leaves the Break we share alone.
        const round = { ...(hostTimer.openMs !== undefined ? { open: true } : {}), roundBreak: rest };
        return { sent: store.set(`rooms/${roomId}/timers/${uid()}`, { phase: "focus", startedAt, endsAt: hostTimer.endsAt, focusMin, breakMin, ...round, joinedFocusOf: root, changedAt: serverTimestamp() }) };
      });
    },

    stopTimer(roomId: string) {
      return inTurn(roomId, async () => {
        const { focusMin, breakMin } = await myTimer(roomId);
        return { sent: store.set(`rooms/${roomId}/timers/${uid()}`, { phase: "none", focusMin, breakMin, changedAt: serverTimestamp() }) };
      });
    },

    /**
     * Changes my Focus and Break lengths. A running timer keeps its end time:
     * the current phase is written out as derived, so a Focus that already
     * rolled into a Break doesn't move that Break's end (others may have joined it).
     */
    setTimerLengths(roomId: string, focusMin: number, breakMin: number) {
      return inTurn(roomId, async () => {
        // A running Focus restarts from now, so what ran so far is logged. One moment ends that entry and starts the next,
        // or a slow connection would leave a gap and the two would count as two Focuses.
        const at = now();
        await myTimer(roomId, at);
        const raw = await timerOf(roomId, uid());
        const t = deriveTimer(raw, at);
        const host = await stillHere(roomId, t);
        // The same Break goes on, so its Activity does too.
        const activity = t.phase === "break" && raw?.phase === "break" && raw.activity ? { activity: raw.activity } : {};
        const startedAt = (t.phase === "break" && breakStart(raw)) || at;
        const round = t.phase === "focus" ? { ...(raw?.open ? { open: true } : {}), ...(raw?.roundBreak ? { roundBreak: raw.roundBreak } : {}) } : {};
        const running = t.phase === "none" ? {} : { startedAt, endsAt: t.endsAt, ...round, ...host, ...activity };
        // New lengths are not a start or a stop, so they send nobody home.
        const changedAt = timerChangedAt(raw, at);
        return { sent: store.set(`rooms/${roomId}/timers/${uid()}`, { phase: t.phase, ...running, focusMin, breakMin, ...(changedAt ? { changedAt } : {}) }) };
      });
    },

    /** Streams the raw Room state plus every Member's profile. Returns unsubscribe. */
    subscribe(roomId: string, onState: (s: RoomState) => void, onError: (e: Error) => void = () => {}) {
      const state: RoomState = { roomId, room: null, profiles: {}, throws: [] };
      const profileSubs = new Map<string, () => void>();
      let loaded = false;
      const emit = () => {
        const uids = Object.keys(state.room?.members ?? {});
        if (loaded && uids.every((u) => u in state.profiles)) onState({ ...state });
      };
      const keep = () => (state.throws = remember(state.throws!, state.room?.farmPlay ?? {}, { now: store.now(), me: uid(), unsettled: farm.playUnanswered(roomId) }));
      // Once the server has answered, my play counts, and with its time.
      const stopAnswers = farm.onPlayAnswered((r) => r === roomId && (keep(), emit()));
      const watchProfile = (u: string) => {
        if (profileSubs.has(u)) return;
        profileSubs.set(
          u,
          store.watch(`profiles/${u}`, (p) => {
            state.profiles = { ...state.profiles, [u]: p ?? { name: "?", character: defaultCharacter } };
            emit();
          }),
        );
      };
      const stopRoom = store.watch(
        `rooms/${roomId}`,
        (room) => {
          loaded = true;
          state.room = room;
          keep();
          Object.keys(state.room?.members ?? {}).forEach(watchProfile);
          emit();
        },
        onError,
      );
      // Whoever wrote to me has a name too, Member still or not.
      const stopLetters = watchLetters(store, roomId, uid(), (mail) => {
        Object.assign(state, mail);
        Object.values(mail.letters ?? {}).forEach((e) => watchProfile(e.from));
        emit();
      });
      return () => {
        stopAnswers();
        stopRoom();
        stopLetters();
        for (const stop of profileSubs.values()) stop();
      };
    },
  };
}
