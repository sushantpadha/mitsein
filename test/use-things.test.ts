// What using a thing does (use-things.ts), by its row in things.ts, my timer and where I am.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { animals } from "../src/content/animals";
import { deskLayout, standSpot } from "../src/desk-layout";
import { roomThings } from "../src/things";
import { thingUser } from "../src/use-things";
import { FOOTBALL_HOME, type RoomView } from "../src/view-model";
import { arrival } from "../src/ways";

const client = vi.hoisted(() => ({
  walkTo: vi.fn(async (..._: unknown[]) => {}),
  setBreakActivity: vi.fn(async (..._: unknown[]) => {}),
  startBreak: vi.fn(async (..._: unknown[]) => {}),
  sitDown: vi.fn(async (..._: unknown[]) => {}),
}));
vi.mock("../src/client", () => ({ client }));

type Me = { phase?: "none" | "focus" | "break"; activity?: string; scene?: "room" | "garden" | "farm"; place?: { scene: string } };

function user(me: Me = {}) {
  const state = { phase: me.phase ?? "break", activity: me.activity ?? "stand" };
  const view = () =>
    ({
      members: [{ isMe: true, timer: { phase: state.phase }, activity: state.activity, where: { scene: me.scene ?? "room", at: { x: 0, y: 0 } }, place: me.place, spot: deskLayout(1)[0] }],
      football: FOOTBALL_HOME,
      animals: [],
      merchant: { here: false },
      festival: undefined,
      decor: {},
      theme: "lofi",
    }) as unknown as RoomView;
  const did: string[] = [];
  const say = (name: string) => () => void did.push(name);
  let takeUp = () => {};
  const things = thingUser({
    roomId: "r",
    view,
    offer: (thing, start) => (did.push(`offer ${thing.id}`), (takeUp = start)),
    refill: { mug: say("mug"), bottle: say("bottle") },
    radio: say("radio"),
    arcade: say("arcade"),
    kick: say("kick"),
    couch: say("couch"),
    fish: say("fish"),
    cook: say("cook"),
    table: say("table"),
    garden: (t) => did.push(`garden ${t.id}`),
    book: say("book"),
    decorate: (p) => did.push(`decorate ${p ?? ""}`.trim()),
    onuse: () => {},
  });
  return { ...things, did, state, takeUp: async () => (takeUp(), await new Promise((r) => setTimeout(r))) };
}

/** What the client was asked to write, as [method, ...arguments after the Room]. */
const wrote = () => Object.entries(client).flatMap(([name, f]) => f.mock.calls.map((c) => [name, ...c.slice(1)]));
beforeEach(() => void Object.values(client).forEach((f) => f.mockClear()));

describe("using a thing", () => {
  it("opens what each kind of thing opens", () => {
    const u = user();
    for (const id of ["refill", "water", "table", "book", "sign", "plot-2", `animal-${animals[0].id}`, "decorate"] as const) u.use(id);
    expect(u.did).toEqual(["mug", "bottle", "table", "book", "garden sign", "garden plot-2", `garden animal-${animals[0].id}`, "decorate"]);
    expect(wrote()).toEqual([]);
  });

  it("on a Focus does only what is allowed always", () => {
    const u = user({ phase: "focus" });
    for (const id of ["couch", "table", "door", "book", "plot-1", "stand", "decorate", "refill", "radio"] as const) u.use(id);
    expect(u.did).toEqual(["mug", "radio"]);
    expect(wrote()).toEqual([]);
  });

  it("walks to the next scene by its Door, and not when already there", () => {
    user().use("door");
    user({ scene: "garden" }).use("door");
    expect(wrote()).toEqual([["walkTo", { scene: "garden", ...arrival("room", "garden") }]]);
  });

  it("makes it my Break Activity, then does its own action on the next tap", () => {
    for (const [id, activity, second] of [["couch", "couch", "couch"], ["football", "football", "kick"], ["pond", "fish", "fish"]] as const) {
      const u = user();
      u.use(id);
      expect(wrote().at(-1)).toEqual(["setBreakActivity", activity]);
      expect(u.did).toEqual([]);
      u.state.activity = activity;
      u.use(id);
      expect(u.did).toEqual([second]);
    }
  });

  it("opens the pot at once, and the radio only once I am inside", () => {
    const inside = user();
    inside.use("campfire");
    inside.use("radio");
    inside.use("arcade");
    expect(inside.did).toEqual(["cook", "radio", "arcade"]);
    client.setBreakActivity.mockClear();
    const out = user({ scene: "garden" });
    out.use("radio");
    expect(out.did).toEqual([]);
    expect(wrote()).toEqual([["setBreakActivity", "radio"]]);
  });

  it("with no timer offers a Break first, and taking it starts one there", async () => {
    const u = user({ phase: "none" });
    u.use("arcade");
    expect([u.did, wrote()]).toEqual([["offer arcade"], []]);
    await u.takeUp();
    expect(wrote()).toEqual([["startBreak", "arcade"]]);
    expect(u.did).toEqual(["offer arcade", "arcade"]);
  });

  it("uses the thing as it is if a timer started before the offer was taken", async () => {
    const u = user({ phase: "none" });
    u.use("couch");
    u.state.phase = "break";
    await u.takeUp();
    expect(wrote()).toEqual([["setBreakActivity", "couch"]]);
  });

  it("with no timer, the Desk only sits me down from a Place", () => {
    user({ phase: "none" }).use("desk");
    expect(wrote()).toEqual([]);
    user({ phase: "none", place: { scene: "room" } }).use("desk");
    expect(wrote()).toEqual([["sitDown"]]);
  });

  it("stands me up where I am on a Break, and back by the Couch otherwise", () => {
    user({ activity: "couch" }).use("stand");
    user().use("stand");
    user({ scene: "farm" }).use("stand");
    // Already standing on the second, so nothing; `wrote` lists by method.
    expect(wrote()).toEqual([["walkTo", { scene: "room", ...standSpot(0) }], ["setBreakActivity", "stand"]]);
  });
});

describe("the scene row and a tap", () => {
  it("goes to another scene unless on a Focus or already there", () => {
    user().toScene("farm");
    user().toScene("room");
    user({ phase: "focus" }).toScene("garden");
    expect(wrote()).toEqual([["walkTo", { scene: "farm", ...arrival("room", "farm") }]]);
  });

  it("on a thing uses it, and on bare floor walks there with a mark", () => {
    const u = user();
    const refill = roomThings.find((t) => t.id === "refill")!.box({ desk: deskLayout(1)[0], ball: FOOTBALL_HOME });
    u.tap({ x: (refill.x0 + refill.x1) / 2, y: (refill.y0 + refill.y1) / 2 }, 2)!.run();
    expect(u.did).toEqual(["mug"]);
    const floor = user().tap({ x: 60, y: 90 }, 8)!;
    floor.run();
    expect(floor.mark).toBeDefined();
    expect(wrote()).toEqual([["walkTo", floor.mark]]);
  });

  it("on a Focus, bare floor does nothing", () => {
    expect(user({ phase: "focus" }).tap({ x: 60, y: 90 }, 8)).toBeNull();
  });
});
