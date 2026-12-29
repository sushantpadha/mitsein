// The sandbox's scenes: named Rooms built on the in-memory store, for `?sandbox` and for tests.
// Build them with real Room client calls, so they can't drift from the product. Adding one: add to `scenes`.
import { cuddles, type CuddleKind } from "../couch";
import { BOND_DAYS } from "../farm/bond";
import { addDays, dayOf, seasonOf, weatherOn, weekKey, zoneOr, type Season, type Weather } from "../calendar";
import { createClock, type Clock } from "../clock";
import { activities } from "../content/activities";
import { basics } from "../content/guide";
import { PANTRY_CAP, PLOT_COUNT, type PantryItem } from "../garden/growth";
import { crops, type CropKind } from "../content/crops";
import { decorations } from "../content/decorations";
import { gives, merchantOn } from "../merchant";
import { GAMES_TABLE_SPOT } from "../desk-layout";
import { replay, type GameKind, type RawTable } from "../table/game";
import { weekFor } from "../festivals";
import type { GiftOf } from "../garden/festival-client";
import { animals, type AnimalId } from "../content/animals";
import { FARM_GATE_PORCH, STANDS } from "../farm/layout";
import { GARDEN_DOOR_SPOT, MAILBOX_SPOT, MERCHANT_SPOT, plotSpot, PLOTS } from "../garden/layout";
import { memoryServer } from "../memory-store";
import { defaultCharacter, roomClient, type Character, type Presence, type RoomTheme } from "../room-client";
import type { BreakActivity } from "../timers";
import type { ForcedFish } from "../garden/fishing-ui";
import { bothPlay as flickBothPlay, playOut as flickPlayOut, playUntil as flickPlayUntil, redScores } from "../flick/sim";
import { groupLeft, type Standing as StandingNow } from "../pool/play";
import { bothPlay, playOut as poolPlayOut, playUntil as poolPlayUntil, redPots } from "../pool/sim";

/** Marks sandbox code, so `scripts/doctor.sh` can check it isn't in a production build. */
export const SANDBOX_MARKER = "mitsein-sandbox";

/** Every scene starts at this local time (an afternoon) unless it sets `at`. */
export const SCENE_START = "2026-03-04T14:00:00";
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/** Selectors for the tour scenes: "?" in the header, and a "Show me" button in the guide. */
const HELP = '[aria-label="How to use Mitsein"]';
const TOUR = (title: string) => `[data-tour="${title}"]`;

/** Join order is Desk order. */
const characters = {
  alice: { base: "cat", tint: "#f2c48d", head: "bow", face: "", neck: "" },
  bob: { base: "octopus", tint: "#5fb7e5", head: "", face: "glasses", neck: "scarf" },
  cara: { base: "dog", tint: "#c98b5a", head: "", face: "", neck: "" },
  dev: { base: "cat", tint: "#8fd18a", head: "", face: "", neck: "" },
} satisfies Record<string, Character>;
export type Name = keyof typeof characters;

export interface Scene {
  name: string;
  title: string;
  /** The first is who you are unless `&as=` says otherwise. */
  people: Name[];
  /** Local time the clock starts at. */
  at?: string;
  build?(stage: Stage): Promise<void>;
  /** Runs once the Room shows, before the clicks: for what must arrive while it is open (history at open doesn't count). */
  after?(stage: Stage): Promise<void>;
  /** CSS selectors the page clicks in turn once the Room shows, to open something. */
  clicks?: string[];
  /** Runs once the clicks are done and a game screen is up. */
  late?(stage: Stage): Promise<void>;
  /** Keys pressed on whatever has the focus once the clicks are done, as a keyboard player would. */
  keys?: string[];
  /** Ms the clock moves on once the clicks are done, for what a Break's end does to an open screen. */
  later?: number;
  /** The "Highlight things you can use" switch is on. */
  glow?: true;
  /** Desk Hop has never been played on this device, so its controls show first. */
  firstHop?: true;
  /** The Room keeps its welcome basket, as a new one does (an ordinary scene starts empty). */
  basket?: true;
  /** The first-time welcome and walkthroughs are on, from a clean device (an ordinary scene never shows them). */
  tour?: true;
  /** A game at the Pond forced after the clicks, as `?edit` does. */
  fire?: ForcedFish;
}

export type Stage = Awaited<ReturnType<typeof openScene>>;

/** Builds `scene` on a fresh in-memory server. Everyone in it is Online until the scene says otherwise. */
export async function openScene(scene: Scene, clock: Clock = createClock()) {
  clock.set(Date.parse(scene.at ?? SCENE_START));
  const server = memoryServer(clock);
  const presences = new Map<Name, Presence>();
  const signIn = async (name: Name) => {
    const uid = `uid-${name}`;
    const displayName = name[0].toUpperCase() + name.slice(1);
    const user = { uid, displayName, email: `${name}@sandbox.test` };
    const store = server.connect();
    const client = roomClient({ currentUser: user }, store);
    await client.ensureProfile();
    await client.setCharacter(characters[name]);
    return { name, uid, user, client, store };
  };
  const people = {} as Record<Name, Awaited<ReturnType<typeof signIn>>>;
  for (const name of scene.people) people[name] = await signIn(name);
  const { roomId, joinKey } = await people[scene.people[0]].client.createRoom(scene.name === "iron-court" ? scene.title : "Our Room", !!scene.basket);
  for (const name of scene.people) {
    if (name !== scene.people[0]) await people[name].client.joinRoom(joinKey);
    const presence = people[name].client.connect(roomId, "desktop");
    await presence.markActive();
    presences.set(name, presence);
  }
  const stage = {
    roomId,
    joinKey,
    clock,
    people,
    /** Runs `fn` with the clock `ms` back, for history. */
    async ago(ms: number, fn: () => Promise<unknown>) {
      clock.advance(-ms);
      await fn();
      clock.advance(ms);
    },
    /** `name` goes Offline. */
    async leave(name: Name) {
      await presences.get(name)?.disconnect();
      presences.delete(name);
    },
    /** Keeps everyone still here Online, and where they stand. Call it after moving the clock. */
    async keepOnline() {
      // Jumping the clock is not being Away, which would send them back to their Desks.
      const store = people[scene.people[0]].store, path = `rooms/${roomId}/places`;
      const places = await store.get(path);
      await Promise.all([...presences.values()].map((p) => p.markActive()));
      if (places) await store.set(path, places);
    },
  };
  await scene.build?.(stage);
  return stage;
}

/** The first day from the scenes' start on which this Room has that season and weather. */
export function dayWith(roomId: string, season: Season, weather: Weather) {
  let day = SCENE_START.slice(0, 10);
  for (let i = 0; i < 1000; i++, day = addDays(day, 1)) if (seasonOf(day) === season && weatherOn(roomId, day) === weather) return day;
  throw new Error(`no ${season} day with ${weather}`);
}

/** `theme`'s Room on such an afternoon, `alice` in Focus and `bob` not. */
function outside(theme: RoomTheme, season: Season, weather: Weather, title: string, name: string): Scene {
  return {
    name,
    title,
    people: ["alice", "bob"],
    async build({ roomId, clock, keepOnline, people: { alice } }) {
      await alice.client.setTheme(roomId, theme);
      clock.set(Date.parse(`${dayWith(roomId, season, weather)}T14:00:00`));
      await keepOnline();
      await alice.client.startFocus(roomId);
    },
  };
}

/** `alice` and `bob` out in the Garden on such an afternoon. */
function garden(season: Season, weather: Weather, title: string): Scene {
  return {
    name: `garden-${season}`,
    title,
    people: ["alice", "bob"],
    async build({ roomId, clock, keepOnline, people: { alice, bob } }) {
      clock.set(Date.parse(`${dayWith(roomId, season, weather)}T14:00:00`));
      await keepOnline();
      await alice.client.walkTo(roomId, { scene: "garden", ...plotSpot(PLOTS[1]) });
      await bob.client.walkTo(roomId, { scene: "garden", x: 72, y: 118 });
    },
  };
}

/**
 * `bob` logs `minutes` of Focus, which grows every crop. The clock ends where it was; call inside `ago` to leave time
 * for it.
 */
async function logFocus({ roomId, clock, people }: Stage, minutes: number) {
  const { bob } = people;
  for (let left = minutes; left > 0; left -= 180) {
    const run = Math.min(180, left);
    await bob.client.setTimerLengths(roomId, run, 5);
    // The run ends now, not later: a stop dated ahead would keep sending `bob` back to his Desk.
    clock.advance(-run * MIN);
    await bob.client.startFocus(roomId);
    clock.advance(run * MIN);
    await bob.client.stopTimer(roomId);
  }
  await bob.client.setTimerLengths(roomId, 25, 5);
}

/** `alice` and `bob` out by the Plots, after `build`. */
function plots(name: string, title: string, build: (s: Stage) => Promise<void>, clicks?: string[]): Scene {
  return {
    name,
    title,
    people: ["alice", "bob"],
    clicks,
    async build(s) {
      const { roomId, keepOnline, people: { alice, bob } } = s;
      await build(s);
      await keepOnline();
      await alice.client.walkTo(roomId, { scene: "garden", ...plotSpot(PLOTS[1]) });
      await bob.client.walkTo(roomId, { scene: "garden", x: 72, y: 118 });
    },
  };
}

/** A crop at each stage and one empty Plot: the Focus logged after each planting decides its stage. */
async function everyStage(s: Stage) {
  const { roomId, people: { alice, bob } } = s;
  // Planted first, grown longest.
  await alice.client.plant(roomId, 0, "carrot");
  await alice.client.plant(roomId, 2, "sunflower");
  await logFocus(s, 200);
  await bob.client.plant(roomId, 1, "tomato");
  await bob.client.plant(roomId, 3, "sunflower");
  await logFocus(s, 210);
  await alice.client.plant(roomId, 4, "carrot");
}

/** Every Plot ripe. */
async function ripe(s: Stage) {
  const { roomId, people: { alice, bob } } = s;
  for (let i = 0; i < PLOT_COUNT; i++) await (i % 2 ? bob : alice).client.plant(roomId, i, ["carrot", "tomato", "sunflower"][i % 3]);
  await logFocus(s, 600);
}

/** A season's own two crops, each as a sprout, growing and ripe. */
function seasonal(season: Season, a: CropKind, b: CropKind): Scene {
  const stages = [0.5, 0.8, 1];
  return plots(`garden-seeds-${season}`, `The ${season} crops, sprout to ripe`, async (s) => {
    const { roomId, clock, keepOnline, people: { alice } } = s;
    clock.set(Date.parse(`${dayWith(roomId, season, "clear")}T14:00:00`));
    await keepOnline();
    // The one with the most growing to do goes in first, and the Focus logged between plantings sets each stage.
    const rows = [a, b].flatMap((kind, row) => stages.map((part, i) => ({ kind, plot: row * 3 + i, grown: Math.ceil(crops[kind].minutes * part) }))).sort((x, y) => y.grown - x.grown);
    for (const [i, row] of rows.entries()) {
      await alice.client.plant(roomId, row.plot, row.kind);
      const gap = row.grown - (rows[i + 1]?.grown ?? 0);
      if (gap) await logFocus(s, gap);
    }
  });
}

/** A full Pantry, with every Plot ripe again. */
async function fullPantry(s: Stage) {
  const { roomId, people: { alice, bob } } = s;
  for (let n = 0; n < PANTRY_CAP; n += PLOT_COUNT) {
    for (let i = 0; i < PLOT_COUNT; i++) await (i % 2 ? bob : alice).client.plant(roomId, i, "carrot");
    await logFocus(s, 100);
    const made = await alice.store.get(`rooms/${roomId}/plots`);
    for (let i = 0; i < PLOT_COUNT; i++) await alice.client.harvest(roomId, i, made[i].id);
  }
  await ripe(s);
}

/** `alice` and `bob` at the Farm on such an afternoon, after `build`. */
function farm(name: string, title: string, o: { season?: Season; weather?: Weather; build?(s: Stage): Promise<void>; at?: { x: number; y: number }; clicks?: string[] } = {}): Scene {
  return {
    name,
    title,
    people: ["alice", "bob"],
    clicks: o.clicks,
    async build(s) {
      const { roomId, clock, keepOnline, people: { alice, bob } } = s;
      clock.set(Date.parse(`${dayWith(roomId, o.season ?? "spring", o.weather ?? "clear")}T14:00:00`));
      await keepOnline();
      await o.build?.(s);
      await keepOnline();
      await alice.client.walkTo(roomId, { scene: "farm", ...(o.at ?? FARM_GATE_PORCH) });
      await bob.client.walkTo(roomId, { scene: "farm", x: 112, y: 112 });
    },
  };
}

/** Walks up to an animal, opens its bubble and presses `act` there. */
const animalOpen = (id: AnimalId, act?: string) => [`[data-thing="animal-${id}"]`, ".popup-bubble", ...(act ? [`.popup [data-act="${act}"]`] : [])];

/** One each of what the animals eat in the Pantry, and what they don't. */
async function snacks({ roomId, clock, people: { alice, bob } }: Stage) {
  for (const kind of ["carrot", "corn", "pumpkin", "sunflower", "leek", "tulip"])
    await alice.store.set(`rooms/${roomId}/pantry/${alice.client.newItemId(roomId)}`, { kind, by: bob.uid, at: clock.now() });
}

/** An egg, milk and wool from every animal, collected by `bob`, and a tomato. */
async function farmGoods(s: Stage) {
  const { roomId, clock, people: { alice, bob } } = s;
  await logFocus(s, 400);
  for (const a of animals) await bob.client.collect(roomId, a.id, 0);
  await alice.store.set(`rooms/${roomId}/pantry/${alice.client.newItemId(roomId)}`, { kind: "tomato", by: alice.uid, at: clock.now() });
  await s.keepOnline();
  await alice.client.seenFinds(roomId, ["egg", "milk", "wool", "tomato"]);
}

/** A carrot grown by `bob` into the Pantry. */
async function carrot(s: Stage) {
  const { roomId, people: { bob } } = s;
  await bob.client.plant(roomId, 0, "carrot");
  await logFocus(s, 100);
  await bob.client.harvest(roomId, 0, (await bob.store.get(`rooms/${roomId}/plots/0`)).id);
}

/** The Room owns every piece there is. */
async function everyPiece({ roomId, people: { alice } }: Stage) {
  for (const kind of Object.keys(decorations)) await alice.client.grantDecoration(roomId, kind);
}

/** A handful of pieces placed across the Room, Garden and Farm, and both Desks filled. */
async function everyPlace(s: Stage) {
  const { roomId, people: { alice, bob } } = s;
  await everyPiece(s);
  const placed: [string, "room" | "garden" | "farm", number, number][] = [
    ["wall-painting", "room", 12, 25],
    ["wall-wreath", "room", 161, 25],
    ["rug-stripes", "room", 22, 96],
    ["rug-daisy", "room", 156, 96],
    ["lamp-mushroom", "room", 12, 74],
    ["lamp-reading", "room", 166, 74],
    ["desk-duck", "room", 90, 118],
    ["garden-gnome", "garden", 31, 68],
    ["garden-birdbath", "garden", 22, 132],
    ["garden-pinwheel", "garden", 92, 37],
    ["garden-scarecrow", "farm", 70, 95],
  ];
  for (const [kind, scene, x, y] of placed) await alice.client.placeDecorSpot(roomId, kind, { scene, x, y });
  await alice.client.setDeskDecor(roomId, "desk-cactus");
  await bob.client.setDeskDecor(roomId, "desk-duck");
}

/** `alice` at the Mailbox, after `build`, which may send her Letters. */
function atMailbox(name: string, title: string, build: (s: Stage) => Promise<void>, clicks: string[]): Scene {
  return {
    name,
    title,
    people: ["alice", "bob"],
    clicks: ['[data-thing="mailbox"]', ...clicks],
    async build(s) {
      await build(s);
      await s.keepOnline();
      await s.people.alice.client.walkTo(s.roomId, { scene: "garden", ...MAILBOX_SPOT });
    },
  };
}

/** Three of each year-round crop and three fish in the Pantry. */
async function stocked(s: Stage) {
  const { roomId, people: { alice, bob } } = s;
  for (let i = 0; i < PLOT_COUNT; i++) await (i % 2 ? bob : alice).client.plant(roomId, i, ["carrot", "tomato", "sunflower"][i % 3]);
  await logFocus(s, 600);
  const made = await alice.store.get(`rooms/${roomId}/plots`);
  for (let i = 0; i < PLOT_COUNT; i++) await alice.client.harvest(roomId, i, made[i].id);
  await ripe(s);
  const again = await alice.store.get(`rooms/${roomId}/plots`);
  for (let i = 0; i < 3; i++) await bob.client.harvest(roomId, i, again[i].id);
  for (const [kind, size] of [["minnow", 8], ["perch", 30], ["pike", 82]] as const) await bob.client.keepFish(roomId, bob.client.newItemId(roomId), kind, size);
}

/** `alice` in front of the Merchant (or its trail), and `bob` out on the lawn, after `build`. The scenes start on a Wednesday. */
function market(name: string, title: string, build: (s: Stage) => Promise<void>, clicks?: string[]): Scene {
  return {
    name,
    title,
    people: ["alice", "bob"],
    clicks,
    async build(s) {
      const { roomId, keepOnline, people: { alice, bob } } = s;
      await build(s);
      await keepOnline();
      await alice.client.walkTo(roomId, { scene: "garden", ...MERCHANT_SPOT });
      await bob.client.walkTo(roomId, { scene: "garden", x: 72, y: 118 });
    },
  };
}

/** A Letter to `alice` from `bob`, sent `ago` ms back, with a carrot if `item`. */
async function post(s: Stage, ago: number, item = false) {
  const { roomId, people: { alice, bob } } = s;
  await s.ago(ago, async () => {
    if (item) await carrot(s);
    const id = item ? Object.keys(await bob.store.get(`rooms/${roomId}/pantry`))[0] : undefined;
    await bob.client.sendLetter(roomId, alice.uid, "Good morning.\nI saved you the first one.", id);
  });
}

/** In the Pantry, oldest first: two carrots, a tomato, a sunflower and two fish, all seen in the Collection. */
async function larder(s: Stage) {
  const { roomId, people: { alice, bob } } = s;
  const kinds = ["carrot", "carrot", "tomato", "sunflower"];
  for (const [i, kind] of kinds.entries()) await (i % 2 ? bob : alice).client.plant(roomId, i, kind);
  await logFocus(s, 600);
  const made = await alice.store.get(`rooms/${roomId}/plots`);
  for (let i = 0; i < kinds.length; i++) await alice.client.harvest(roomId, i, made[i].id);
  await bob.client.keepFish(roomId, bob.client.newItemId(roomId), "minnow", 8);
  await bob.client.keepFish(roomId, bob.client.newItemId(roomId), "perch", 31);
  await bob.client.foundUpdate(roomId, "minnow", 8);
  await bob.client.foundUpdate(roomId, "perch", 31);
  await s.keepOnline();
  await alice.client.seenFinds(roomId, ["carrot", "tomato", "sunflower", "minnow", "perch"]);
}

/** Two fish of `who`'s own, cooked into a Dish. */
async function cookDish({ roomId, people: { alice, bob } }: Stage, who: typeof alice, kinds = ["minnow", "perch"]) {
  const ids: string[] = [];
  for (const kind of kinds) {
    const id = who.client.newItemId(roomId);
    await who.client.keepFish(roomId, id, kind, 20);
    ids.push(id);
  }
  await who.client.cook(roomId, ids);
  for (const p of [alice, bob]) await p.client.seenFinds(roomId, ["dish-skewers", "dish-mystery-stew"]);
}

/** `alice` cooks and serves `to`. */
async function served(s: Stage, to: Name) {
  const { roomId, people } = s;
  await cookDish(s, people.alice);
  const dish = Object.entries((await people.alice.store.get(`rooms/${roomId}/pantry`)) as Record<string, { kind: string }>).find(([, x]) => x.kind === "dish-skewers")![0];
  await people.alice.client.serve(roomId, people[to].uid, dish);
}

// The Send tab is open from the start; pressing an open tab folds the panel on a phone.
const SERVE = ['[aria-label="Physical"] [data-kind="serve"]'];

/** `alice` on a Break at the Campfire with a Pantry to cook from, after `build`. */
function atCampfire(name: string, title: string, clicks: string[], build?: (s: Stage) => Promise<void>): Scene {
  return {
    name,
    title,
    people: ["alice", "bob"],
    clicks: ['[data-thing="campfire"]', ...clicks],
    async build(s) {
      await larder(s);
      await build?.(s);
      await s.keepOnline();
      await s.people.alice.client.startBreak(s.roomId, "cook");
    },
  };
}

/** `alice` on a Break doing `activity`, `bob` in Focus. */
async function onBreak({ roomId, people: { alice, bob } }: Stage, activity: BreakActivity) {
  // The minigames start from the Arcade: the page picks one there, which opens its screen.
  if (activity === "tower" || activity === "hop" || activity === "pool" || activity === "flick") activity = "arcade";
  await bob.client.startFocus(roomId);
  await alice.client.startBreak(roomId);
  await alice.client.setBreakActivity(roomId, activity);
}

/** Both sitting on the Couch on one Break. */
async function couple({ roomId, people: { alice, bob } }: Stage) {
  await alice.client.startBreak(roomId);
  await bob.client.startBreak(roomId);
}

const ARCADE_GAME = ['.scene [data-thing="arcade"]'];

const allHere = () => true;

const POOL_GO = [...ARCADE_GAME, ".arcade-game:nth-of-type(3)"];
const FLICK_GO = [...ARCADE_GAME, ".arcade-game:nth-of-type(4)"];
/** Everyone on a Break, the first (who the page is) at the Arcade ready to pick `game`, the rest already at its table (but for `away`), and the teams picked. */
async function gameTeams(game: "pool" | "flick", { roomId, people }: Stage, red: Name[], blue: Name[], away: Name[] = []) {
  const names = Object.keys(people) as Name[];
  for (const [i, n] of names.entries()) {
    await people[n].client.startBreak(roomId);
    await people[n].client.setBreakActivity(roomId, i === 0 ? "arcade" : game);
    if (i > 0 && !away.includes(n)) people[n].client.sitAtTable(roomId, game);
  }
  for (const [team, who] of [["red", red], ["blue", blue]] as const)
    for (const n of who) await (game === "pool" ? people[n].client.choosePoolTeam(roomId, team) : people[n].client.chooseFlickTeam(roomId, team));
}
const poolTeams = (s: Stage, red: Name[], blue: Name[]) => gameTeams("pool", s, red, blue);
const flickTeams = (s: Stage, red: Name[], blue: Name[]) => gameTeams("flick", s, red, blue);

const HUG = ['[aria-label="Physical"] [data-kind="hug"]'];

/** Everyone starts a Focus, a few minutes apart, `alice` last. */
async function bothFocus({ roomId, ago, people }: Stage) {
  for (const [i, p] of Object.values(people).reverse().entries()) await ago((12 - 4 * i) * MIN, () => p.client.startFocus(roomId));
}

/** One scene per Break Activity. A new Activity doesn't type-check until it has a row here. */
const breaks: Record<BreakActivity, { title: string; build?: Scene["build"]; clicks?: string[] }> = {
  couch: { title: "on the Couch" },
  football: { title: "kicking the Football", build: (s) => s.people.alice.client.kickFootball(s.roomId, 60, 120) },
  stand: { title: "standing" },
  desk: { title: "sitting at the Desk" },
  fish: { title: "fishing at the Pond" },
  cook: { title: "cooking at the Campfire" },
  radio: { title: "at the Radio", build: (s) => s.people.alice.client.setRadio(s.roomId, 1) },
  arcade: { title: "at the Arcade", clicks: ARCADE_GAME },
  pool: { title: "playing Pool", clicks: POOL_GO },
  flick: { title: "playing Table Football", clicks: FLICK_GO },
  tower: { title: "playing the Tower", clicks: [...ARCADE_GAME, ".arcade-game:nth-of-type(1)"] },
  hop: {
    title: "playing Desk Hop",
    build: async (s) => void (await s.people.alice.client.startHop(s.roomId, 1)),
    clicks: [...ARCADE_GAME, ".arcade-game:nth-of-type(2)"],
  },
};

/**
 * The Saturday of `season`'s week, with `gifts` given in turn (an "item" gives the next thing in the Pantry), then
 * everyone out on the lawn, or left in the Room.
 */
function festival(name: string, title: string, season: Season, people: Name[], gifts: (Name | [Name, GiftOf | "item"])[], o: { indoors?: true; theme?: RoomTheme; clicks?: string[] } = {}): Scene {
  return {
    name,
    title,
    people,
    clicks: o.clicks,
    async build(s) {
      const { roomId, clock, keepOnline } = s;
      clock.set(Date.parse(`${addDays(weekFor(SCENE_START.slice(0, 10), season), 5)}T14:00:00`));
      await keepOnline();
      await larder(s);
      if (o.theme) await s.people.alice.client.setTheme(roomId, o.theme);
      for (const g of gifts) {
        if (typeof g === "string") continue;
        const [who, gift] = g, { client, store } = s.people[who];
        const id = Object.keys((await store.get(`rooms/${roomId}/pantry`)) ?? {})[0];
        await client.takePart(roomId, gift === "item" ? { item: id } : gift);
      }
      await keepOnline();
      const stand = [{ x: 24, y: 112 }, { x: 108, y: 120 }, { x: 62, y: 80 }, { x: 108, y: 90 }];
      if (!o.indoors) for (const [i, who] of people.entries()) await s.people[who].client.walkTo(roomId, { scene: "garden", ...stand[i] });
    },
  };
}
const four: Name[] = ["alice", "bob", "cara", "dev"];

/**
 * The Room as `main` stored it, before anything on this branch: no time zones, Places, Garden or Letters, timers
 * without `changedAt`, a Mug with no level and no Water Bottle of `bob`'s.
 */
async function oldRoom({ roomId, joinKey, clock, keepOnline, people: { alice, bob } }: Stage) {
  const { store } = alice, now = clock.now(), a = alice.uid, b = bob.uid, pair = [a, b].sort().join("_");
  const conn = (uid: string) => ({ [`old-${uid}`]: { device: "desktop", lastActive: now } });
  await store.set(`rooms/${roomId}`, {
    meta: { name: "Old Room", createdAt: now - 30 * 24 * HOUR, joinKey, theme: "office", jamLink: "https://open.spotify.com/jam" },
    desks: { 0: a, 1: b },
    members: {
      [a]: { desk: "0", joinedAt: now - 30 * 24 * HOUR, joinKey, workingOn: "thesis", lastRead: { group: 1, [pair]: 1 } },
      [b]: { desk: "1", joinedAt: now - 29 * 24 * HOUR, joinKey, lastSeen: now - HOUR },
    },
    connections: { [a]: conn(a), [b]: conn(b) },
    mugs: { [a]: { level: 3, refilledAt: now - HOUR, drink: "tea" }, [b]: { refilledAt: now - HOUR } },
    bottles: { [a]: { level: 2, refilledAt: now - HOUR } },
    football: { x: 60, y: 120, by: a, at: now - HOUR, via: [{ x: 40, y: 100 }] },
    tower: { layers: "7".repeat(17) + "51", seq: 4, by: b, at: now - HOUR, pulled: { layer: 3, slot: 1 }, best: 19 },
    radio: { track: 2, by: a, at: now - 2 * HOUR, endsAt: now - HOUR },
    events: {
      "old-event-heart": { type: "action", from: b, to: a, kind: "heart", at: now - 3 * HOUR },
      "old-event-fill": { type: "physical", from: b, to: a, kind: "fill-mug", drink: "tea", at: now - 2 * HOUR },
      "old-event-smile": { type: "action", from: a, to: b, kind: "smile", at: now - 2 * HOUR },
      "old-event-smile_r": { type: "reaction", from: b, to: a, kind: "aww", replyTo: "old-event-smile", at: now - HOUR },
    },
    timers: {
      [a]: { phase: "none", focusMin: 50, breakMin: 10 },
      [b]: { phase: "focus", startedAt: now - 10 * MIN, endsAt: now + 40 * MIN, focusMin: 50, breakMin: 10 },
    },
    focusLog: { [a]: { [`f${now - 3 * HOUR}`]: { s: now - 3 * HOUR, e: now - 2 * HOUR } } },
    focusTotal: 1234,
    chat: { group: { seq: 1, messages: { 0: { from: b, text: "hello, room", at: now - HOUR } } } },
  });
  await store.set(`pairChats/${roomId}/${pair}`, { seq: 1, messages: { 0: { from: b, text: "just us", at: now - HOUR } } });
  await store.set(`hop/${roomId}`, { best: { [a]: 42 } });
  await keepOnline();
}

/** Bob sends Alice a Heart and a Hug once her Room is open, and the page waits for the bell to show it. */
async function sendsToAlice({ roomId, people: { alice, bob } }: Stage) {
  await bob.client.sendAction(roomId, alice.uid, "heart");
  await bob.client.sendAction(roomId, alice.uid, "hug");
  for (const end = Date.now() + 5000; Date.now() < end && !document.querySelector(".bell.unread"); ) await new Promise((r) => setTimeout(r, 50));
}

/** Sets `kind` out on the Games table, `host` first and `guest` sitting down, and plays until it is `turn`'s move after `moves`. */
async function played({ roomId, people }: Stage, kind: GameKind, host: Name, guest: Name, moves: number, turn?: Name) {
  await people[host].client.setOutGame(roomId, kind);
  await people[guest].client.sitAtGame(roomId);
  for (let n = 0; ; n++) {
    const t = (await people[host].store.get(`rooms/${roomId}/gamesTable`)) as RawTable;
    if (t.over || (n >= moves && (!turn || t.turn === people[turn].uid))) return;
    const { legal } = replay(kind, t.log);
    // Middling picks, so the board fills unevenly, as a real one does.
    await people[t.turn === people[host].uid ? host : guest].client.playMove(roomId, legal[(n * 5 + 2) % legal.length]);
  }
}

/** `alice` already at the Games table, which the page taps, after `build`. */
function atGames(name: string, title: string, build: (s: Stage) => Promise<unknown> = async () => {}): Scene {
  return {
    name,
    title,
    people: ["alice", "bob"],
    clicks: ['[data-thing="table"]', ".gt"],
    async build(s) {
      await build(s);
      await s.people.alice.client.walkTo(s.roomId, { scene: "room", ...GAMES_TABLE_SPOT });
    },
  };
}

/** Notes what is in the Pantry toward this week's Season goals, as an open Room does. */
async function countGoals({ roomId, people: { alice } }: Stage) {
  const [pantry, goals, tz] = await Promise.all(["pantry", "goals", "meta/tz"].map((path) => alice.store.get(`rooms/${roomId}/${path}`)));
  await alice.client.countGoals(roomId, { pantry: Object.entries((pantry ?? {}) as Record<string, Omit<PantryItem, "id">>).map(([id, x]) => ({ ...x, id })), goals: goals ?? {}, tz: zoneOr(tz) });
}

/** Minutes `alice` and `bob` focused together on each of the days `back` days ago, as kept. */
async function togetherOn({ roomId, clock, people: { alice, bob } }: Stage, days: [back: number, minutes: number][]) {
  const [a, b] = [alice.uid, bob.uid].sort();
  for (const [back, m] of days) {
    const d = Math.floor(clock.now() / DAY) - back;
    await alice.store.set(`rooms/${roomId}/together/${a}/${b}/d${d}`, { d, m });
  }
}

/** A year of a Room: finds, hours together, and marks from two earlier weeks. */
async function aYear(s: Stage) {
  const { roomId, clock, keepOnline, people: { alice, bob } } = s;
  await larder(s);
  await cookDish(s, alice);
  const now = clock.now();
  await alice.store.set(`rooms/${roomId}/meta/createdAt`, Date.parse("2025-03-04T12:00:00"));
  await alice.store.set(`rooms/${roomId}/members/${alice.uid}/joinedAt`, Date.parse("2025-03-04T12:00:00"));
  await alice.store.set(`rooms/${roomId}/members/${bob.uid}/joinedAt`, Date.parse("2025-03-09T12:00:00"));
  await togetherOn(s, [[1, 95], [9, 250], [16, 340], [30, 180], [60, 75]]);
  const week = weekKey(dayOf(now, zoneOr(await alice.store.get(`rooms/${roomId}/meta/tz`))));
  await alice.store.set(`rooms/${roomId}/goals/${addDays(week, -7)}`, { a: "minnow", b: "perch", c: "carp" });
  await alice.store.set(`rooms/${roomId}/goals/${addDays(week, -14)}`, { a: "minnow", b: "perch", c: "carp", d: "strawberry", e: "tulip", f: "strawberry" });
  await keepOnline();
}

export const scenes: Scene[] = [
  // The Games table: its mark in the Room, then each state of its board.
  { name: "table-mark", title: "A Games table with my move waiting", people: ["alice", "bob"], build: (s) => played(s, "othello", "bob", "alice", 6, "alice") },
  atGames("table-empty", "The Games table with nothing on it"),
  atGames("table-waiting", "A game I set out, waiting for someone", (s) => s.people.alice.client.setOutGame(s.roomId, "othello")),
  atGames("table-sit", "A friend's game, with a seat saved for me", (s) => s.people.bob.client.setOutGame(s.roomId, "four")),
  atGames("table-othello", "Othello, my turn", (s) => played(s, "othello", "bob", "alice", 9, "alice")),
  atGames("table-othello-wait", "Othello, my friend's turn", (s) => played(s, "othello", "bob", "alice", 9, "bob")),
  atGames("table-othello-over", "Othello, finished", (s) => played(s, "othello", "bob", "alice", 40)),
  atGames("table-four", "Drop four, my turn", (s) => played(s, "four", "bob", "alice", 9, "alice")),
  atGames("table-four-over", "Drop four, finished", (s) => played(s, "four", "bob", "alice", 42)),
  // The Season goals (#136) and the scrapbook (#135), at the back of the Collection.
  {
    name: "season-goals",
    title: "This week's Season goals, part done (detached modal)",
    people: ["alice", "bob"],
    async build(s) {
      const { roomId, keepOnline, people: { alice, bob } } = s;
      // The week of the scenes' start is a summer one.
      await alice.client.plant(roomId, 0, "blueberry");
      await bob.client.plant(roomId, 1, "blueberry");
      await logFocus(s, 240);
      const made = await alice.store.get(`rooms/${roomId}/plots`);
      for (const i of [0, 1]) await alice.client.harvest(roomId, i, made[i].id);
      for (const [kind, size] of [["minnow", 8], ["perch", 31], ["bass", 40]] as const) await bob.client.keepFish(roomId, bob.client.newItemId(roomId), kind, size);
      await countGoals(s);
      await togetherOn(s, [[0, 140]]);
      await keepOnline();
      await alice.client.seenFinds(roomId, ["blueberry", "minnow", "perch", "bass"]);
    },
    clicks: ['[data-thing="book"]', '[data-act="goals"]'],
  },
  { name: "scrapbook-first", title: "The Collection's first page, with the ways to the goals and scrapbook", people: ["alice", "bob"], build: aYear, clicks: ['[data-thing="book"]', ".popup-modal"] },
  { name: "scrapbook", title: "The scrapbook after a year (detached modal)", people: ["alice", "bob"], build: aYear, clicks: ['[data-thing="book"]', '[data-act="scrapbook"]'] },
  { name: "scrapbook-marks", title: "The scrapbook's Season marks (detached modal)", people: ["alice", "bob"], build: aYear, clicks: ['[data-thing="book"]', '[data-act="scrapbook"]', '[aria-label="Next page"]', '[aria-label="Next page"]'] },
  { name: "scrapbook-new", title: "The scrapbook of a new Room (detached modal)", people: ["alice"], clicks: ['[data-thing="book"]', '[data-act="scrapbook"]'] },
  outside("lofi", "spring", "rain", "Spring rain, Lofi night", "weather-rain"),
  outside("christmas", "winter", "snow", "Snow, Cold Christmas", "weather-snow"),
  outside("office", "autumn", "wind", "Autumn wind, the office", "weather-wind"),
  outside("beach", "summer", "cloudy", "A cloudy summer day on the Beach", "weather-cloudy"),
  outside("beach", "winter", "snow", "A snowy day on the Beach", "weather-frost"),
  // "Highlight things you can use" on: the Room with no timer, the Office in a Focus, the Garden in snow, the Farm at night.
  { name: "glow-room", title: "The glow on, in the Room with no timer", people: ["alice"], glow: true },
  { ...outside("office", "spring", "clear", "The glow on, in the Office in a Focus: only what a Focus allows", "glow-office"), glow: true },
  { ...garden("winter", "snow", "The glow on, in the Garden under snow"), name: "glow-garden", glow: true },
  {
    ...farm("glow-farm", "The glow on, at the Farm at night"),
    glow: true,
    async build(s) {
      await farm("x", "").build!(s);
      s.clock.set(Date.parse(`${dayWith(s.roomId, "spring", "clear")}T22:00:00`));
      await s.keepOnline();
    },
  },
  outside("eclipse", "summer", "clear", "The Eclipse Observatory", "eclipse"),
  { name: "iron-court", title: "Doom Castle", people: ["alice", "cara"], build: ({ people, roomId }) => people.alice.client.setTheme(roomId, "court") },
  { name: "new-room", title: "A new Room, just you", people: ["alice"] },
  { name: "member-open", title: "A friend's row opened in the list of Members", people: ["alice", "bob", "cara"], clicks: [".chip:not(.me) .chip-select"] },
  { name: "invite-popup", title: "Alone, with the invite from the strip open", people: ["alice"], clicks: [".invite-chip .btn"] },
  { name: "invite-settings", title: "Settings with a friend in and room for two more", people: ["alice", "bob"], clicks: ['[aria-label="Room settings"]'] },
  { name: "settings-sound", title: "Settings, the Sound tab", people: ["alice", "bob"], clicks: ['[aria-label="Your settings"]', "#set-tab-sound"] },
  { name: "settings-room", title: "Settings, the This Room tab", people: ["alice", "bob"], clicks: ['[aria-label="Room settings"]'] },
  { name: "settings-account", title: "Settings, the Account tab", people: ["alice", "bob"], clicks: ['[aria-label="Your settings"]', "#set-tab-account"] },
  // The first-time welcome and walkthroughs (#89): the welcome as a newcomer gets it, a step of the basics, one feature.
  { name: "tour-welcome", title: "The welcome, for someone new", people: ["alice"], tour: true },
  { name: "tour-look", title: "Picking a look before the welcome, with two friends in", people: ["alice", "bob", "cara"], tour: true, build: ({ people }) => people.alice.client.setCharacter(defaultCharacter) },
  { name: "tour-look-done", title: "The same popup, turned into the welcome", people: ["alice", "bob"], tour: true, build: ({ people }) => people.alice.client.setCharacter(defaultCharacter), clicks: [".tour-look .btn.primary"] },
  { name: "tour-basics", title: "The basics, from the first step (with a friend)", people: ["alice", "bob"], tour: true, clicks: [HELP, TOUR(basics.title)] },
  { name: "tour-basics-alone", title: "The basics, from the first step (alone)", people: ["alice"], tour: true, clicks: [HELP, TOUR(basics.title)] },
  { name: "tour-menu", title: "The menu of activities after the basics", people: ["alice", "bob"], tour: true, clicks: [HELP, TOUR(basics.title), ...Array(5).fill(".tour .btn.primary")] },
  // "Try it out": a Break is offered where one is needed, by the Door for the Garden's things and at the Arcade for a game.
  { name: "tour-try-fishing", title: "The menu's Try it out for Fishing, with no Break running", people: ["alice", "bob"], tour: true, clicks: [HELP, "[data-things]", '[data-activity="fishing"]', ".tour-show .row > .btn.primary"] },
  { name: "tour-try-pool", title: "The menu's Try it out for Pool, with no Break running", people: ["alice", "bob"], tour: true, clicks: [HELP, "[data-things]", '[data-activity="arcade"]', '[data-game="pool"]', ".tour-show .row > .btn.primary"] },
  // One scene for each demo in the menu.
  ...activities.map((a): Scene => ({ name: `tour-${a.id}`, title: `The menu's ${a.name} demo`, people: ["alice", "bob"], tour: true, clicks: [HELP, TOUR(basics.title), ...Array(5).fill(".tour .btn.primary"), `[data-activity="${a.id}"]`] })),
  { name: "tour-breaks", title: "A feature's walkthrough: Breaks and minigames", people: ["alice", "bob"], tour: true, clicks: [HELP, TOUR("Breaks and minigames")], build: (s) => onBreak(s, "couch") },
  {
    name: "rooftop", title: "Rooftop at dusk", people: ["alice", "bob"], at: "2026-03-04T18:30:00",
    async build({ roomId, people: { alice } }) {
      await alice.client.setTheme(roomId, "rooftop");
      await alice.client.startFocus(roomId);
    },
  },
  {
    name: "working",
    title: "Two people working",
    people: ["alice", "bob"],
    async build({ roomId, ago, people: { alice, bob } }) {
      await ago(12 * MIN, () => bob.client.startFocus(roomId));
      await ago(4 * MIN, () => alice.client.startFocus(roomId));
      await alice.client.setWorkingOn(roomId, "Thesis, chapter 2");
      await bob.client.setWorkingOn(roomId, "Invoices");
    },
  },
  ...Object.entries(breaks).map(([activity, b]): Scene => ({
    name: `break-${activity}`,
    title: `A Break, ${b.title}`,
    people: ["alice", "bob"],
    async build(stage) {
      await onBreak(stage, activity as BreakActivity);
      await b.build?.(stage);
    },
    clicks: b.clicks,
  })),
  // The sign, the question and the end of a Focus (#126). "working" has the sign with a partner's time.
  { name: "focus-folded", title: "A Focus with the panel folded", people: ["alice", "bob"], build: bothFocus, clicks: [".tab.fold"] },
  { name: "focus-ask", title: "Ending a Focus early: the question", people: ["alice", "bob"], build: bothFocus, clicks: ["#tab-timer", ".end-focus"] },
  { name: "focus-three", title: "A Focus in a Room of three", people: ["alice", "bob", "cara"], build: bothFocus },
  { name: "focus-four", title: "A Focus in a Room of four", people: four, build: bothFocus },
  {
    name: "focus-done",
    title: "A Focus just ended: the card, with what grew",
    people: ["alice", "bob"],
    async build({ roomId, ago, keepOnline, people: { alice, bob } }) {
      // A carrot and the cows 30 minutes short, which the two Focuses cover.
      await alice.client.plant(roomId, 0, "carrot");
      await alice.store.set(`rooms/${roomId}/focusTotal`, 160);
      await alice.store.set(`rooms/${roomId}/plots/0/focus`, 90);
      await ago(26 * MIN, async () => {
        await alice.client.startFocus(roomId);
        await bob.client.startFocus(roomId);
      });
      // Bob's screen isn't this one.
      await bob.client.logFocus(roomId);
      await keepOnline();
    },
  },
  // The next round (#127).
  {
    name: "round-next",
    title: "My Break is over: ready for another 25 minutes?",
    people: ["alice", "bob"],
    async build({ roomId, ago, keepOnline, people: { alice } }) {
      await ago(6 * MIN, () => alice.client.startBreak(roomId));
      await keepOnline();
    },
  },
  {
    name: "round-custom",
    title: "Custom on the Break-over card: my Lengths, open to type in",
    people: ["alice", "bob"],
    async build({ roomId, ago, keepOnline, people: { alice } }) {
      await ago(6 * MIN, () => alice.client.startBreak(roomId));
      await keepOnline();
    },
    clicks: ["#tab-timer", ".focus-lengths .btn:last-child"],
  },
  {
    name: "round-friend",
    title: "Bob started a Focus: join it, or not now",
    people: ["alice", "bob"],
    build: ({ roomId, ago, people: { bob } }) => ago(MIN, () => bob.client.startFocus(roomId)),
  },
  {
    name: "round-match",
    title: "Bob started a Focus while we play Pool: Join, or Play on",
    people: ["alice", "cara", "bob"],
    async build(s) {
      await poolTeams(s, ["alice"], ["cara"]);
      await s.people.alice.client.startPool(s.roomId, allHere);
      await s.people.bob.client.startFocus(s.roomId);
    },
    clicks: POOL_GO,
  },
  {
    name: "round-open",
    title: "A Focus with no end, counting up, and Bob in it too",
    people: ["alice", "bob"],
    async build({ roomId, ago, people: { alice, bob } }) {
      await ago(38 * MIN, async () => {
        await alice.client.startFocus(roomId, true);
        await bob.client.joinFocus(roomId, alice.uid);
      });
    },
    clicks: ["#tab-timer"],
  },
  {
    name: "round-four",
    title: "Four Focuses in a row: the end card offers 10 minutes more",
    people: ["alice", "bob"],
    async build({ roomId, ago, keepOnline, people: { alice } }) {
      for (const n of [4, 3, 2, 1]) await ago((30 * n - 4) * MIN, () => alice.client.startFocus(roomId));
      await keepOnline();
    },
  },
  {
    name: "offline",
    title: "A Member who is Offline",
    people: ["alice", "bob"],
    build: ({ ago, leave }) => ago(2 * HOUR, () => leave("bob")),
  },
  {
    name: "tell-offline",
    title: "Send tab with Bob Offline, offering Tell Bob",
    people: ["alice", "bob"],
    build: ({ ago, leave }) => ago(2 * HOUR, () => leave("bob")),
  },
  {
    name: "serve-carrying",
    title: "Carrying a Dish to someone's Desk",
    people: ["alice", "bob"],
    build: (s) => cookDish(s, s.people.alice),
    clicks: SERVE,
  },
  {
    name: "serve-picking",
    title: "Choosing which Dish to serve",
    people: ["alice", "bob"],
    async build(s) {
      await cookDish(s, s.people.alice);
      await cookDish(s, s.people.alice, ["minnow", "carp", "trout"]);
    },
    clicks: [...SERVE, ".serve-pick"],
  },
  {
    name: "serve-full",
    title: "Serving waits: their Desk has a Dish",
    people: ["alice", "bob"],
    async build(s) {
      await s.ago(HOUR, () => served(s, "bob"));
      await s.ago(HOUR, () => served(s, "alice"));
      await cookDish(s, s.people.alice, ["carp", "trout"]);
      await s.keepOnline();
    },
  },
  {
    name: "serve-eaten-some",
    title: "Dishes part eaten, two left and one",
    people: ["alice", "bob"],
    async build(s) {
      await s.ago(HOUR, () => served(s, "bob"));
      await s.ago(HOUR, () => served(s, "alice"));
      await s.people.alice.client.bite(s.roomId);
      await s.people.bob.client.bite(s.roomId);
      await s.people.bob.client.bite(s.roomId);
      await s.keepOnline();
    },
  },
  {
    name: "serve-offline",
    title: "A Dish on the Desk of someone Offline",
    people: ["alice", "bob"],
    async build(s) {
      await s.ago(2 * HOUR, () => s.leave("bob"));
      await s.ago(HOUR, () => served(s, "bob"));
      await s.keepOnline();
    },
  },
  {
    name: "full-inbox",
    title: "A full Inbox",
    people: ["alice", "bob", "cara"],
    async build({ roomId, ago, people: { alice, bob, cara } }) {
      await ago(3 * HOUR, async () => {
        for (const kind of ["smile", "heart", "hug", "kiss", "drink-water", "marshmallow"] as const) await bob.client.sendAction(roomId, alice.uid, kind);
        for (let i = 0; i < 12; i++) await cara.client.sendAction(roomId, alice.uid, "heart");
      });
      await ago(HOUR, async () => {
        await bob.client.sendPhysical(roomId, alice.uid, "fill-mug", "coffee");
        await cara.client.sendPhysical(roomId, alice.uid, "fill-water");
        await cara.client.sendPhysical(roomId, alice.uid, "hug");
      });
    },
  },
  // Popups. The last click lands on the popup's own box: it waits until the popup is there.
  { name: "popup-drink", title: "The Drink choice (attached bubble)", people: ["alice", "bob"], clicks: ['[data-name="refill machine"]', ".popup-bubble"] },
  {
    name: "popup-radio",
    title: "The radio's tracks (attached bubble)",
    people: ["alice", "bob"],
    build: (s) => onBreak(s, "radio"),
    clicks: ['[data-name="radio"]', ".popup-bubble"],
  },
  ...Object.entries(cuddles).map(([kind, label]): Scene => ({
    name: `couch-${kind}`,
    title: `${label}: two on the Couch`,
    people: ["alice", "bob"],
    build: (s) => couple(s).then(() => s.people.bob.client.setCuddle(s.roomId, kind as CuddleKind)),
  })),
  { name: "couch-pick", title: "Choosing what to do on the Couch (attached bubble)", people: ["alice", "bob"], build: couple, clicks: ['.scene [data-thing="couch"]', ".popup-bubble"] },
  { name: "popup-arcade", title: "Choosing a minigame (detached modal)", people: ["alice", "bob"], build: (s) => onBreak(s, "couch"), clicks: [...ARCADE_GAME, ".popup-modal"] },
  {
    name: "together-hours",
    title: "This week and In all for each of two others, under the Timer",
    people: ["alice", "bob", "cara"],
    async build({ roomId, clock, people: { alice, bob, cara } }) {
      const s = clock.now() - 2 * HOUR, days = Math.floor(clock.now() / DAY);
      for (const { store, uid } of [alice, bob, cara]) await store.set(`rooms/${roomId}/focusLog/${uid}/f${s}`, { s, e: s + 50 * MIN });
      // Kept from before the logs.
      const [a, b] = [alice.uid, bob.uid].sort();
      await alice.store.set(`rooms/${roomId}/together/${a}/${b}/d${days - 30}`, { d: days - 30, m: 700 });
    },
    clicks: ['.tab[data-tab="timer"]'],
  },
  { name: "popup-scores", title: "Arcade high scores, with the Break offer (attached bubble)", people: ["alice"], clicks: ['[data-thing="arcade"]', ".popup-bubble"] },
  { name: "popup-start-break", title: "Offering a Break from the Couch (attached bubble)", people: ["alice", "bob"], clicks: ['[data-thing="couch"]', ".popup-bubble"] },
  {
    name: "popup-reaction",
    title: "Reacting to an Action (attached bubble)",
    people: ["alice", "bob"],
    build: ({ roomId, people: { alice, bob } }) => bob.client.sendAction(roomId, alice.uid, "hug"),
    // The Inbox card opens first.
    clicks: [".popup-close", ".bell", '.sent-waiting button[data-bundle]', ".popup-bubble"],
  },
  { name: "bell-unread", title: "The bell with an unread dot (two sent while the Room was open)", people: ["alice", "bob"], after: sendsToAlice, clicks: [] },
  { name: "bell-open", title: "The bell's list open: waiting Actions, then what was sent", people: ["alice", "bob"], after: sendsToAlice, clicks: [".bell.unread", ".popup-bubble"] },
  {
    name: "bell-focus",
    title: "In a Focus, something arrives: only the dot, nothing pops up",
    people: ["alice", "bob"],
    build: async ({ roomId, people: { alice } }) => void (await alice.client.startFocus(roomId)),
    after: sendsToAlice,
    clicks: [".bell.unread"],
  },
  { name: "send-bubble", title: "Tapping Bob's Character opens the send menu on him (attached bubble)", people: ["alice", "bob"], clicks: ['[data-name="character Bob"]', ".popup-bubble"] },
  {
    name: "standing-about",
    title: "Two people standing about, no timer",
    people: ["alice", "bob"],
    async build({ roomId, people: { alice, bob } }) {
      await alice.client.walkTo(roomId, { scene: "room", x: 60, y: 76 });
      // Sent to the same spot, so they stand side by side.
      await bob.client.walkTo(roomId, { scene: "room", x: 60, y: 76 });
    },
  },
  {
    name: "walking-mix",
    title: "A Focus, a Break standing at a Place, and someone with no timer",
    people: ["alice", "bob", "cara"],
    async build({ roomId, people: { alice, bob, cara } }) {
      await alice.client.startFocus(roomId);
      await bob.client.startBreak(roomId);
      await bob.client.walkTo(roomId, { scene: "room", x: 138, y: 100 });
      await cara.client.walkTo(roomId, { scene: "room", x: 20, y: 70 });
    },
  },
  {
    name: "hug-floor",
    title: "A Hug to someone standing on the floor, both on a Break",
    people: ["alice", "bob"],
    async build({ roomId, people: { alice, bob } }) {
      await alice.client.startBreak(roomId);
      await bob.client.startBreak(roomId);
      await bob.client.walkTo(roomId, { scene: "room", x: 40, y: 90 });
    },
    clicks: HUG,
  },
  {
    name: "hug-couch",
    title: "A Hug on the Couch",
    people: ["alice", "bob"],
    async build({ roomId, people: { alice, bob } }) {
      await alice.client.startBreak(roomId);
      await bob.client.startBreak(roomId);
    },
    clicks: HUG,
  },
  {
    name: "birthday",
    title: "Two birthdays today",
    people: ["alice", "bob", "cara"],
    async build({ roomId, people: { alice, bob, cara } }) {
      const today = SCENE_START.slice(5, 10);
      await alice.client.setBirthday(roomId, today);
      await bob.client.setBirthday(roomId, today);
      await cara.client.setBirthday(roomId, "07-21");
    },
  },
  garden("spring", "clear", "The Garden on a spring day"),
  garden("summer", "cloudy", "The Garden, a cloudy summer day"),
  garden("autumn", "rain", "The Garden in autumn rain"),
  plots("farm-goods", "Eggs, milk and wool in the Pantry (detached modal)", farmGoods, ['[data-thing="pantry"]', ".popup-modal"]),
  garden("winter", "snow", "The Garden under snow"),
  farm("farm-spring", "The Farm on a spring day"),
  farm("farm-summer", "The Farm, a cloudy summer day", { season: "summer", weather: "cloudy" }),
  farm("farm-autumn", "The Farm in autumn rain", { season: "autumn", weather: "rain" }),
  farm("farm-young", "A chick, still growing, with nothing in the Pantry for it (attached bubble)", { at: STANDS["hen-1"].spot, clicks: animalOpen("hen-1", "pet") }),
  farm("farm-animal", "A calf that came over, and what it can be fed (attached bubble)", { at: STANDS["cow-1"].spot, build: snacks, clicks: animalOpen("cow-1", "pet") }),
  farm("farm-ready", "Every animal grown and with something to give (attached bubble)", { at: STANDS["cow-1"].spot, build: (s) => logFocus(s, 400), clicks: animalOpen("cow-1") }),
  farm("farm-collected", "A sheep just trimmed, the others still ready (attached bubble)", { at: STANDS["sheep-1"].spot, build: (s) => logFocus(s, 400), clicks: animalOpen("sheep-1", "collect") }),
  farm("farm-fed", "A cow just fed its favourite (attached bubble)", { at: STANDS["cow-1"].spot, build: (s) => logFocus(s, 200).then(() => s.people.bob.client.collect(s.roomId, "cow-1", 0)).then(() => snacks(s)), clicks: animalOpen("cow-1", "feed-carrot") }),
  farm("farm-full", "An egg waiting on a full Pantry (attached bubble)", { at: STANDS["hen-1"].spot, build: fullPantry, clicks: animalOpen("hen-1") }),
  farm("farm-pet", "A paw stroking a calf's head, as the bubble's Pet is pressed (attached bubble)", { at: STANDS["cow-1"].spot, clicks: animalOpen("cow-1", "pet") }),
  farm("farm-fetch", "A calf running after a thrown ball, as Play is pressed; Pet and Play wait (attached bubble)", { at: STANDS["cow-1"].spot, clicks: animalOpen("cow-1", "play") }),
  farm("farm-together", "Two petting one calf at once: a paw from each side and a shared heart (attached bubble)", { at: STANDS["cow-1"].spot, build: (s) => s.people.bob.client.playWith(s.roomId, "cow-1", "pet"), clicks: animalOpen("cow-1", "pet") }),
  farm("farm-follow", "A calf and a hen that remember me, following far from their homes", { at: { x: 56, y: 112 }, build: ({ roomId, people: { alice } }) => Promise.all(["cow-1", "hen-1"].map((a) => alice.store.set(`rooms/${roomId}/bonds/${alice.uid}/${a}`, { days: BOND_DAYS, day: 1 }))).then(() => {}) }),
  farm("farm-rename", "Naming a calf (attached bubble)", { at: STANDS["cow-1"].spot, clicks: animalOpen("cow-1", "rename") }),
  farm("farm-winter", "The Farm under snow", { season: "winter", weather: "snow" }),
  market("merchant-wool", "What the Merchant makes of wool, last in its shop (detached modal)", farmGoods, ['[data-thing="merchant"]', '[data-act^="trade-desk-yarn"]']),
  market("merchant-visiting", "The Merchant in the Garden", async () => {}),
  market("merchant-offers", "The Merchant's offers, with a stocked Pantry (detached modal)", stocked, ['[data-thing="merchant"]', ".popup-modal"]),
  market("merchant-choose", "Choosing what to give the Merchant (detached modal)", stocked, ['[data-thing="merchant"]', '[data-act^="choose-"]']),
  market(
    "merchant-bought",
    "One offer traded for already",
    async (s) => {
      await stocked(s);
      const { roomId, clock, people: { bob } } = s;
      const tz: string = await bob.store.get(`rooms/${roomId}/meta/tz`);
      const [offer] = merchantOn(roomId, dayOf(clock.now(), tz), tz).offers;
      const left = Object.entries((await bob.store.get(`rooms/${roomId}/pantry`)) as Record<string, { kind: string; size?: number }>);
      // The first offer asks only for year-round crops, all stocked.
      const ids = offer.wants.map((want) => left.splice(left.findIndex(([, x]) => gives(want, x)), 1)[0][0]);
      await bob.client.trade(roomId, offer.kind, ids);
    },
    ['[data-thing="merchant"]', ".popup-modal"],
  ),
  {
    ...market("merchant-away", "A day the Merchant is away: its trail, and when it comes back", async () => {}, ['[data-thing="merchant"]', ".popup-bubble"]),
    at: "2026-03-06T14:00:00",
  },
  {
    // A winter Friday: the trail on snow.
    ...market("merchant-away-winter", "The Merchant's trail on snow", async () => {}),
    at: "2026-03-20T14:00:00",
  },
  { name: "decor-empty", title: "Decorating, with every piece in the tray", people: ["alice", "bob"], build: everyPiece, clicks: ['.tab[data-tab="timer"]', ".decorate", ".decor-tile"] },
  { name: "decor-marks", title: "Decorating, with pieces placed in the Room", people: ["alice", "bob"], build: everyPlace, clicks: ['.tab[data-tab="timer"]', ".decorate", '[data-decor-handle="wall-painting"]'] },
  { name: "decor-full", title: "Decorations placed across the Room", people: ["alice", "bob"], build: everyPlace },
  {
    name: "decor-garden",
    title: "The Garden's Decorations",
    people: ["alice", "bob"],
    async build(s) {
      await everyPlace(s);
      await s.people.alice.client.walkTo(s.roomId, { scene: "garden", x: 56, y: 110 });
    },
  },
  {
    name: "decor-farm",
    title: "The Farm's Decorations",
    people: ["alice", "bob"],
    async build(s) {
      await everyPlace(s);
      await s.people.alice.client.walkTo(s.roomId, { scene: "farm", x: 80, y: 90 });
    },
  },
  {
    name: "decor-desk",
    title: "Choosing my Desk's Decoration",
    people: ["alice", "bob"],
    build: everyPlace,
    clicks: ['.tab[data-tab="timer"]', ".decorate", '[data-mark="desk"]', ".popup-bubble"],
  },
  festival("festival-picnic", "Blossom Picnic, everyone's things on the blanket", "spring", four, [["bob", "item"], ["cara", "item"], ["dev", "item"], ["alice", "item"]]),
  festival("festival-lanterns", "Lantern Night, a wish read from its lantern (attached bubble)", "summer", four, [["bob", { wish: "A quiet week for all of us" }], ["cara", { wish: "Pass the exam!" }], ["dev", { wish: "More tomatoes" }]], { clicks: ['[data-lantern="uid-bob"]', ".popup-bubble"] }),
  festival("festival-feast", "Harvest Feast, the long table", "autumn", ["alice", "bob", "cara"], [["bob", "item"], ["cara", "item"], ["alice", "item"]]),
  festival("festival-snow", "Snow Day, the Room's snowman", "winter", four, [["bob", { part: "hat" }], ["cara", { part: "scarf" }], ["dev", { part: "nose" }], ["alice", { part: "arms" }]]),
  festival("festival-nobody", "A festival nobody has joined yet, and what it takes (detached modal)", "winter", ["alice", "bob"], [], { clicks: ['[data-thing="festival"]', ".popup-modal"] }),
  festival("festival-wishing", "Lantern Night, writing a wish (detached modal)", "summer", ["alice", "bob"], [["bob", { wish: "Sunshine" }]], { clicks: ['[data-thing="festival"]', ".popup-modal"] }),
  festival("festival-bringing", "Choosing what to bring to the picnic (detached modal)", "spring", ["alice", "bob"], [], { clicks: ['[data-thing="festival"]', ".popup-modal"] }),
  festival("festival-room", "The Room dressed for Lantern Night", "summer", ["alice", "bob"], [["bob", { wish: "Sunshine" }]], { indoors: true }),
  festival("festival-room-office", "The office dressed for the Harvest Feast", "autumn", ["alice", "bob"], [], { indoors: true, theme: "office" }),
  { ...plots("welcome-pantry", "A new Room's Pantry, with the welcome basket (detached modal)", async () => {}, ['[data-thing="pantry"]', ".popup-modal"]), basket: true },
  // &as=bob is the friend's side.
  { ...plots("welcome-plot", "The welcome basket's sunflower, one watering short (attached bubble)", async () => {}, ['[data-thing="plot-1"]', ".popup-bubble"]), basket: true },
  plots("garden-empty", "Six empty Plots, and the seeds (attached bubble)", async () => {}, ['[data-thing="plot-2"]', ".popup-bubble"]),
  plots("garden-stages", "A crop at every stage, and a growing one's bubble", everyStage, ['[data-thing="plot-2"]', ".popup-bubble"]),
  plots("garden-ripe", "Ripe crops, and the Harvest bubble", ripe, ['[data-thing="plot-2"]', ".popup-bubble"]),
  plots(
    "garden-watered",
    "A watered crop, the day after rain",
    async (s) => {
      const { roomId, clock, keepOnline, people: { alice, bob } } = s;
      // A rainy day followed by a dry one: planted before the rain, watered after it.
      let rain = dayWith(roomId, "spring", "rain");
      while (weatherOn(roomId, addDays(rain, 1)) === "rain") rain = addDays(rain, 1);
      clock.set(Date.parse(`${addDays(rain, -1)}T14:00:00`));
      await everyStage(s);
      clock.advance(48 * HOUR);
      await keepOnline();
      const made = await bob.store.get(`rooms/${roomId}/plots`);
      await alice.client.water(roomId, 1, made[1].id);
    },
    ['[data-thing="plot-2"]', ".popup-bubble"],
  ),
  seasonal("spring", "strawberry", "tulip"),
  seasonal("summer", "corn", "blueberry"),
  seasonal("autumn", "pumpkin", "grape"),
  seasonal("winter", "snowdrop", "leek"),
  plots("pantry-full", "A full Pantry, with ripe crops waiting (detached modal)", fullPantry, ['[data-thing="pantry"]', ".popup-modal"]),
  atMailbox("letter-writing", "Writing a Letter, with a thing to enclose (detached modal)", carrot, ['[data-act="write"]', ".popup-modal textarea"]),
  atMailbox("letter-coming", "A Letter on its way, in the Mailbox", (s) => post(s, 0), [".popup-modal"]),
  {
    name: "letter-arrived",
    title: "A Letter has arrived: the Inbox, and the envelope by the Door",
    people: ["alice", "bob"],
    build: (s) => post(s, 24 * HOUR),
  },
  {
    name: "letter-reading",
    title: "Reading a Letter with something enclosed (detached modal)",
    people: ["alice", "bob"],
    build: (s) => post(s, 24 * HOUR, true),
    clicks: ["[data-letter]", ".popup-modal .letter-item"],
  },
  { name: "collection-spread", title: "A spread of the Collection, a page turned (detached modal)", people: ["alice", "bob"], clicks: ['[data-thing="book"]', '[data-act="Fish"]', '[aria-label="Next page"]'] },
  { name: "collection-empty", title: "The Collection with nothing found (detached modal)", people: ["alice", "bob"], clicks: ['[data-thing="book"]', ".popup-modal"] },
  {
    name: "collection-some",
    title: "The Collection, partly filled",
    people: ["alice", "bob"],
    async build(s) {
      const { roomId, people: { alice, bob } } = s;
      await s.ago(48 * HOUR, async () => {
        await alice.client.landed(roomId, "minnow", 8);
        await bob.client.landed(roomId, "pike", 82);
      });
      await ripe(s);
      const made = await alice.store.get(`rooms/${roomId}/plots`);
      await alice.client.harvest(roomId, 0, made[0].id);
      await bob.client.harvest(roomId, 1, made[1].id);
      await s.keepOnline();
      await alice.client.seenFinds(roomId, ["minnow", "pike", "carrot", "tomato"]);
    },
    // The Inbox card isn't there to close: everything has been seen.
    clicks: ['[data-thing="book"]', ".popup-modal"],
  },
  // The tome's secret, three quick taps, in each theme.
  ...(["lofi", "office", "christmas", "beach", "rooftop", "eclipse"] as const).map((theme): Scene => ({
    name: `party-${theme}`,
    title: `The tome's secret in ${theme}`,
    people: ["alice", "bob", "cara"],
    build: ({ roomId, people: { alice } }) => alice.client.setTheme(roomId, theme),
    clicks: Array(3).fill('[data-thing="book"]'),
  })),
  // Doom Castle's secret takes two: Bob has tapped, and Alice's three taps start it.
  {
    name: "party-court",
    title: "The tome's secret in Doom Castle, which takes two",
    people: ["alice", "bob"],
    async build({ roomId, people: { alice, bob } }) {
      await alice.client.setTheme(roomId, "court");
      await bob.client.invokeCourt(roomId);
    },
    clicks: Array(3).fill('[data-thing="book"]'),
  },
  // Alice walks up to a ripe Plot and harvests the first carrot, before her own eyes.
  plots("collection-find", "A first find, celebrated", ripe, ['[data-thing="plot-1"]', '[data-act="harvest"]', ".find-toast"]),
  {
    name: "collection-page",
    title: "A page of the Collection, nothing found yet (detached modal)",
    people: ["alice", "bob"],
    clicks: ['[data-thing="book"]', '[data-act="Fish"]'],
  },
  {
    name: "collection-away",
    title: "First finds made while you were away",
    people: ["alice", "bob"],
    async build(s) {
      const { roomId, people: { bob } } = s;
      await ripe(s);
      const made = await bob.store.get(`rooms/${roomId}/plots`);
      await s.keepOnline();
      await bob.client.harvest(roomId, 0, made[0].id);
      await bob.client.landed(roomId, "perch", 30);
    },
    clicks: [".popup-quiet"],
  },
  {
    name: "fishing-waiting",
    title: "Fishing: the line is out",
    people: ["alice", "bob"],
    build: (s) => onBreak(s, "fish"),
    clicks: [".fish-cast"],
  },
  {
    name: "fishing-bite",
    title: "Fishing: a bite",
    people: ["alice", "bob"],
    build: (s) => onBreak(s, "fish"),
    clicks: [".fishing-panel"],
    fire: { kind: "pike" },
  },
  { name: "flick-lobby", title: "Table Football: the lobby, Red and Blue with one watching", people: ["alice", "bob", "cara", "dev"], build: (s) => flickTeams(s, ["alice", "cara"], ["bob"]), clicks: FLICK_GO },
  {
    name: "flick-aim",
    title: "Table Football: your flick, a player picked by key and aimed with the arrow keys; the line is a short fixed length",
    people: ["alice", "bob", "cara"],
    async build(s) {
      await flickTeams(s, ["alice", "cara"], ["bob"]);
      await s.people.alice.client.startFlick(s.roomId, allHere);
    },
    clicks: FLICK_GO,
    keys: ["2", "ArrowRight", "ArrowRight", "ArrowUp"],
  },
  {
    name: "flick-mid",
    title: "Table Football: a few flicks in, with a goal on the board",
    people: ["alice", "bob", "cara"],
    async build(s) {
      await flickTeams(s, ["alice", "cara"], ["bob"]);
      await s.people.alice.client.startFlick(s.roomId, allHere);
      await flickPlayUntil(Object.values(s.people), s.roomId, allHere, flickBothPlay, (st) => st.flicks >= 6 && st.score.red + st.score.blue >= 1);
    },
    clicks: FLICK_GO,
  },
  {
    name: "flick-winner",
    title: "Table Football: the winner screen, Red over Blue",
    people: ["alice", "bob", "cara"],
    async build(s) {
      await flickTeams(s, ["alice", "cara"], ["bob"]);
      await s.people.alice.client.startFlick(s.roomId, allHere);
      await flickPlayOut(Object.values(s.people), s.roomId, allHere, redScores);
    },
    clicks: FLICK_GO,
  },
  { name: "pool-lobby", title: "Pool: the lobby, Red and Blue with one watching", people: ["alice", "bob", "cara", "dev"], build: (s) => poolTeams(s, ["alice", "cara"], ["bob"]), clicks: POOL_GO },
  {
    name: "saved-seat",
    title: "Alice has opened Pool: Bob gets a card for the seat",
    people: ["bob", "alice"],
    async build({ roomId, people: { alice } }) {
      await alice.client.startBreak(roomId, "pool");
      alice.client.sitAtTable(roomId, "pool");
    },
  },
  {
    name: "saved-for-bob",
    title: "Pool: the lobby saves Bob a seat while Bob is in a Focus",
    people: ["alice", "bob"],
    async build({ roomId, people: { alice, bob } }) {
      await alice.client.startBreak(roomId, "arcade");
      await alice.client.choosePoolTeam(roomId, "red");
      await bob.client.startFocus(roomId);
    },
    clicks: POOL_GO,
  },
  {
    name: "saved-seat-in-a-lobby",
    title: "Alice and Bob each opened a different game: the card shows under Alice's game screen header",
    people: ["alice", "bob"],
    async build({ roomId, people: { alice, bob } }) {
      await alice.client.startBreak(roomId, "arcade");
      await bob.client.startBreak(roomId, "flick");
      bob.client.sitAtTable(roomId, "flick");
    },
    clicks: POOL_GO,
  },
  {
    name: "hop-first",
    title: "Desk Hop's controls, before the first run on a device",
    people: ["alice"],
    build: ({ roomId, people: { alice } }) => alice.client.startBreak(roomId, "arcade"),
    clicks: [...ARCADE_GAME, ".arcade-game:nth-of-type(2)"],
    firstHop: true,
  },
  {
    name: "hop-wait",
    title: "Desk Hop waits a little for Bob, with Start alone",
    people: ["alice", "bob"],
    build: ({ roomId, people: { alice } }) => alice.client.startBreak(roomId, "arcade"),
    clicks: [...ARCADE_GAME, ".arcade-game:nth-of-type(2)"],
  },
  {
    name: "pool-aim",
    title: "Pool: the table is open and it is your shot, aimed with the arrow keys; no line shows where it hits",
    people: ["alice", "bob", "cara"],
    async build(s) {
      await poolTeams(s, ["alice", "cara"], ["bob"]);
      await s.people.alice.client.startPool(s.roomId, allHere);
    },
    clicks: POOL_GO,
    keys: ["ArrowRight", "ArrowRight", "ArrowUp", "ArrowUp"],
  },
  {
    name: "pool-sent",
    title: "Pool: what Bob sends shows over the game, just above a phone's bar",
    people: ["alice", "bob"],
    async build(s) {
      await poolTeams(s, ["alice"], ["bob"]);
      await s.people.alice.client.startPool(s.roomId, allHere);
    },
    clicks: POOL_GO,
    async late({ roomId, people: { alice, bob } }) {
      await bob.client.sendAction(roomId, alice.uid, "heart");
    },
  },
  {
    name: "pool-chat",
    title: "Pool: Chat over the lower half of the game on a phone, or in the side panel",
    people: ["alice", "bob"],
    async build(s) {
      const { alice, bob } = s.people;
      await poolTeams(s, ["alice"], ["bob"]);
      await alice.client.startPool(s.roomId, allHere);
      await bob.client.sendChat(s.roomId, "group", "You'll never get that one in the corner.");
    },
    clicks: POOL_GO,
    late: async () => {
      // The bar's button waits out the tap guard; a laptop has the tab.
      await new Promise((r) => setTimeout(r, 600));
      const button = document.querySelector<HTMLElement>(".game-bar-chat");
      (button?.getClientRects().length ? button : document.querySelector<HTMLElement>("#tab-chat"))?.click();
    },
  },
  ...(
    [
      ["pool-minute", "Pool: 1 minute left of the Break, with Add 5 minutes and Play on", 4 * MIN + 10_000, []],
      ["pool-break-over", "Pool: the Break is over, and the match stays", 5 * MIN + 10_000, []],
      ["pool-left", "Pool: partner left the table, and the match waits", 0, ["bob"]],
    ] as [string, string, number, Name[]][]
  ).map(([name, title, later, away]): Scene => ({
    name,
    title,
    people: ["alice", "bob"],
    async build(s) {
      await gameTeams("pool", s, ["alice"], ["bob"], away);
      await s.people.alice.client.startPool(s.roomId, allHere);
    },
    clicks: POOL_GO,
    later,
  })),
  ...(
    [
      ["pool-groups", "Pool: mid-game, each team has a group and balls left", (st: StandingNow, n: number) => !st.open && n >= 8],
      ["pool-in-hand", "Pool: after a foul, the white ball in hand", (st: StandingNow, n: number) => !st.open && n >= 5 && st.inHand],
      ["pool-eight", "Pool: one team is down to the 8 ball", (st: StandingNow) => !st.open && (groupLeft(st, "red")?.length === 0 || groupLeft(st, "blue")?.length === 0)],
    ] as const
  ).map(([name, title, done]) => ({
    name,
    title,
    people: ["alice", "bob", "cara"] as Name[],
    async build(s: Stage) {
      await poolTeams(s, ["alice", "cara"], ["bob"]);
      await s.people.alice.client.startPool(s.roomId, allHere);
      await poolPlayUntil(Object.values(s.people), s.roomId, allHere, bothPlay, done);
    },
    clicks: POOL_GO,
  })),
  {
    name: "pool-winner",
    title: "Pool: the winner screen, Red over Blue",
    people: ["alice", "bob", "cara"],
    async build(s) {
      await poolTeams(s, ["alice", "cara"], ["bob"]);
      await s.people.alice.client.startPool(s.roomId, allHere);
      await poolPlayOut(Object.values(s.people), s.roomId, allHere, redPots);
    },
    clicks: POOL_GO,
  },
  { name: "guide", title: "The guide (detached modal)", people: ["alice", "bob"], clicks: ['[aria-label="How to use Mitsein"]', ".popup-modal"] },
  { name: "panel-folded", title: "The panel folded away", people: ["alice", "bob"], clicks: [".tab.fold"] },
  { name: "music", title: "Playing music with no timer (bubble at the radio)", people: ["alice", "bob"], clicks: ['[data-name="radio"]', ".popup-bubble"] },
  {
    name: "fishing-reeling",
    title: "Fishing: a fish on the line",
    people: ["alice", "bob"],
    build: (s) => onBreak(s, "fish"),
    clicks: [".fishing-panel"],
    fire: { kind: "pike", hooked: true },
  },
  {
    name: "fishing-two",
    title: "Two people fishing, one with a bite, and a catch on the sign",
    people: ["alice", "bob"],
    async build({ roomId, people: { alice, bob } }) {
      await alice.client.startBreak(roomId, "fish");
      await bob.client.startBreak(roomId, "fish");
      await bob.client.landed(roomId, "pike", 82);
      await bob.client.setFishing(roomId, "bite");
    },
  },
  {
    name: "fishing-catch",
    title: "A catch, with a full Pantry",
    people: ["alice", "bob"],
    async build(s) {
      await fullPantry(s);
      await s.keepOnline();
      await s.people.alice.client.startBreak(s.roomId, "fish");
    },
    clicks: [".fishing-panel"],
    fire: { kind: "carp", size: 54 },
  },
  // The picks: a carrot and the tomato.
  atCampfire("cook-farm", "Eggs and milk to cook with, and no wool (detached modal)", [".popup-modal"], farmGoods),
  atCampfire("cooking-choosing", "At the Campfire, picking what goes in (detached modal)", ['[data-act="item-carrot"]', '[data-act="item-tomato"]']),
  {
    name: "cooking-two",
    title: "Two people cooking at the Campfire",
    people: ["alice", "bob"],
    async build({ roomId, people: { alice, bob } }) {
      await alice.client.startBreak(roomId, "cook");
      await bob.client.startBreak(roomId, "cook");
    },
  },
  atCampfire("cooking-dish", "A Dish just cooked, for the first time (detached modal)", [
    '[data-act="item-carrot"]',
    '[data-act="item-tomato"]',
    '[data-act="cook"]',
    ".cook-result",
  ]),
  atCampfire("cooking-known", "Recipes found, one picked from the list (detached modal)", ['[data-act="recipe-dish-garden-soup"]', ".recipes"], async ({ roomId, people: { alice, bob } }) => {
    // Cooked with spares of their own, so the larder is still there.
    for (const kinds of [["carrot", "tomato"], ["tomato", "sunflower"], ["minnow", "perch"]]) {
      const ids: string[] = [];
      for (const kind of kinds) {
        const id = bob.client.newItemId(roomId);
        await bob.store.set(`rooms/${roomId}/pantry/${id}`, { kind, by: bob.uid, at: bob.client.now(), ...(kind === "minnow" || kind === "perch" ? { size: 9 } : {}) });
        ids.push(id);
      }
      await bob.client.cook(roomId, ids);
    }
    await alice.client.seenFinds(roomId, ["dish-garden-soup", "dish-tomato-salad", "dish-skewers"]);
  }),
  {
    name: "apart",
    title: "Bob in the Garden, you in the Room (try &as=bob)",
    people: ["alice", "bob"],
    build: ({ roomId, people: { bob } }) => bob.client.walkTo(roomId, { scene: "garden", ...GARDEN_DOOR_SPOT }),
  },
  {
    name: "hug-garden",
    title: "A Hug to someone out in the Garden",
    people: ["alice", "bob"],
    async build({ roomId, people: { alice, bob } }) {
      await alice.client.startBreak(roomId);
      await bob.client.startBreak(roomId);
      await bob.client.walkTo(roomId, { scene: "garden", x: 66, y: 112 });
    },
    clicks: HUG,
  },
  {
    name: "hug-farm",
    title: "A Hug to someone at the Farm, two scenes away",
    people: ["alice", "bob"],
    async build({ roomId, people: { alice, bob } }) {
      await alice.client.startBreak(roomId);
      await bob.client.startBreak(roomId);
      await bob.client.walkTo(roomId, { scene: "farm", x: 112, y: 112 });
    },
    clicks: HUG,
  },
  { name: "old-room", title: "A Room from before the Garden", people: ["alice", "bob"], build: oldRoom },
  { name: "three", title: "Three Members", people: ["alice", "bob", "cara"], build: ({ roomId, people }) => people.cara.client.startFocus(roomId) },
  { name: "four", title: "Four Members", people: ["alice", "bob", "cara", "dev"], build: ({ roomId, people }) => people.dev.client.startBreak(roomId) },
];
