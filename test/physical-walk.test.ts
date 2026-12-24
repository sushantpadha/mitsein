import { describe, expect, it } from "vitest";
import { advance, now, roomWith, type Person } from "./memory-people";
import { arcadeSpot, besideSpot, bodyAt, COUCH, COUCH_SEAT, couchSpot, DESK_H, lowRoute, machineSpot, REFILL_SPOT, ROOM_W, solidCounter, WATER_SPOT } from "../src/desk-layout";
import { standable } from "../src/paths";
import { overlaps, roomFloor } from "../src/places";
import { chosen, fillLegs, gestureCut, gestureReturn, gestureSpot, gestureWalk, type From } from "../src/physical-walk";
import { roomView, type MemberView, type RoomView } from "../src/view-model";
import { waitFor } from "./shared-people";

const NAMES = ["alice", "bob", "cara", "dev"];
const KINDS = ["kiss", "hug"] as const;
const of = (v: RoomView, who: Person) => v.members.find((m) => m.uid === who.uid)!;
/** A Character at rest, as a walk starts. */
const shown = (m: MemberView): From => ({ pos: m.where.at, pose: m.where.pose, free: m.where.placed });

async function room(count: number) {
  const { roomId, people } = await roomWith(...NAMES.slice(0, count));
  const presences = people.map((p) => p.client.connect(roomId, "desktop"));
  for (const p of presences) await p.markActive();
  return { roomId, people, alice: people[0], bob: people[1] };
}
const look = (viewer: Person, roomId: string) => waitFor(viewer.client, roomId, (s) => roomView(s, viewer.uid, now()));

const PLACES = ["desk", "couch", "floor"] as const;
async function put(who: Person, roomId: string, where: (typeof PLACES)[number]) {
  await who.client.startBreak(roomId);
  if (where === "desk") await who.client.setBreakActivity(roomId, "desk");
  if (where === "floor") await who.client.walkTo(roomId, { scene: "room", x: who.name === "alice" ? 20 : 138, y: 86 });
}
const POSE = { desk: "desk", couch: "couch", floor: "stand" };

/** On a Desk, a seat or a floor prop (the Couch, which can be stood at, left out). */
const onSolid = (count: number, p: { x: number; y: number }) => !standable(roomFloor(count, "lofi"), p, true);

describe("The tuned Desk-to-Desk walks", () => {
  it("Kiss and Hug walk the same waypoints as before, and back", async () => {
    for (const count of [2, 3, 4]) {
      const { roomId, alice } = await room(count);
      const { members } = await look(alice, roomId);
      for (const giver of members)
        for (const receiver of members) {
          if (giver === receiver) continue;
          for (const kind of KINDS) {
            const walk = gestureWalk(kind, giver, receiver, members, "lofi", shown(giver));
            // What the scene computed before this module, written out.
            const chair = receiver.spot.atDesk, side = chair.x + 8 < ROOM_W / 2 ? 1 : -1;
            const spot = { x: chair.x + side * (kind === "hug" ? 12 : 14), y: chair.y };
            const front = Math.max(...members.map((m) => m.spot.desk.y + DESK_H)) - 12, home = giver.spot.atDesk;
            const there = [home, { x: home.x, y: front }, { x: spot.x, y: front }, spot];
            expect(walk).toMatchObject({ spot, side, seated: true, pose: "stand", there });
            const back = gestureReturn(walk, roomFloor(count, "lofi"), { pos: spot, pose: "desk", free: false }, giver.where);
            expect(back).toEqual([...there].reverse());
          }
        }
    }
  });

  it("Fill Mug and Fill water walk the same legs as before", async () => {
    for (const count of [2, 3, 4]) {
      const { roomId, alice } = await room(count);
      const { members } = await look(alice, roomId);
      const seated = (walker: string) => members.filter((m) => m.uid !== walker).map((m) => bodyAt(m.spot.atDesk));
      for (const giver of members)
        for (const receiver of members) {
          if (giver === receiver) continue;
          for (const drink of ["mug", "bottle"] as const) {
            const bodies = seated(giver.uid);
            const all = solidCounter(members.map((m) => m.spot), bodies);
            const without = (uid: string) => solidCounter(members.filter((m) => m.uid !== uid).map((m) => m.spot), bodies);
            const from = giver.spot.atDesk;
            const spot = besideSpot(receiver.spot.atDesk, without(receiver.uid));
            const machine = machineSpot(drink === "mug" ? REFILL_SPOT : WATER_SPOT, all);
            expect(fillLegs(drink, giver, receiver, members, "lofi", shown(giver))).toMatchObject({
              spot,
              machine,
              there: lowRoute(from, spot, all, without(giver.uid), without(receiver.uid)),
              toMachine: lowRoute(spot, machine, all, without(receiver.uid), all),
              back: lowRoute(machine, spot, all, all, without(receiver.uid)),
              home: lowRoute(spot, from, all, without(receiver.uid), without(giver.uid)),
            });
          }
        }
    }
  });
});

describe("Kiss, Hug and Fill from anywhere to anywhere", () => {
  it.each(PLACES.flatMap((g) => PLACES.map((r) => [g, r] as const)))("giver at the %s, receiver at the %s", async (g, r) => {
    const { roomId, alice, bob } = await room(2);
    await put(alice, roomId, g);
    await put(bob, roomId, r);
    for (const kind of [...KINDS, "fill-mug", "fill-water"] as const) await alice.client.sendPhysical(roomId, bob.uid, kind);
    // Both see the same two Characters where they are, and the receiver gets the lines.
    const v = await look(alice, roomId), seen = await look(bob, roomId);
    expect(seen.physical.map((l) => l.kind).sort()).toEqual(["fill-mug", "fill-water", "hug", "kiss"]);
    const giver = of(v, alice), receiver = of(v, bob);
    expect([giver.where.pose, receiver.where.pose]).toEqual([POSE[g], POSE[r]]);
    expect([of(seen, alice).where, of(seen, bob).where]).toEqual([giver.where, receiver.where]);
    const f = roomFloor(2, "lofi");
    for (const kind of KINDS) {
      const walk = gestureWalk(kind, giver, receiver, v.members, "lofi", shown(giver));
      expect(walk.there[0]).toEqual(giver.where.at);
      expect(walk.there.at(-1)).toEqual(walk.spot);
      // Beside the receiver, on the side the profile faces.
      expect(walk.spot.y).toBe(receiver.where.at.y);
      expect(Math.abs(walk.spot.x - receiver.where.at.x)).toBe(kind === "hug" ? 12 : 14);
      expect(Math.sign(walk.spot.x - receiver.where.at.x)).toBe(walk.side);
      if (r !== "desk") expect(onSolid(2, walk.spot)).toBe(false);
      // Back to where they were.
      const back = gestureReturn(walk, f, { pos: walk.spot, pose: walk.pose, free: !walk.seated }, giver.where);
      expect(back[0]).toEqual(walk.spot);
      expect(back.at(-1)).toEqual(giver.where.at);
    }
    // A fill goes to the Desk, and the giver home again.
    const legs = fillLegs("mug", giver, receiver, v.members, "lofi", shown(giver));
    expect(legs.spot.y).toBe(receiver.spot.atDesk.y);
    expect(legs.there[0]).toEqual(giver.where.at);
    expect(legs.home.at(-1)).toEqual(giver.where.at);
  });

  it("from and to the Couch goes by its front", async () => {
    const { roomId, alice, bob } = await room(2);
    await put(alice, roomId, "couch");
    await put(bob, roomId, "couch");
    const v = await look(alice, roomId), giver = of(v, alice);
    const walk = gestureWalk("hug", giver, of(v, bob), v.members, "lofi", shown(giver));
    expect(walk.pose).toBe("couch");
    expect(walk.there.at(-2)).toEqual({ x: walk.spot.x, y: COUCH.feet - 1 });
    expect(walk.there[1]).toEqual({ x: giver.where.at.x, y: COUCH.feet - 1 });
  });

  it("takes the other side when one is taken, and stands a little off when both are", () => {
    const f = roomFloor(2, "lofi");
    const to = { scene: "room", at: { x: 60, y: 90 }, pose: "stand", face: "front", placed: true } as const;
    const usual = gestureSpot("kiss", to, [], f);
    expect(usual).toEqual({ x: 74, y: 90 });
    expect(gestureSpot("kiss", to, [usual], f)).toEqual({ x: 46, y: 90 });
    const others = [{ x: 74, y: 90 }, { x: 46, y: 90 }];
    const spot = gestureSpot("kiss", to, others, f);
    for (const o of [...others, to.at]) expect(overlaps(o, spot)).toBe(false);
    expect(onSolid(2, spot)).toBe(false);
  });

  it("never stands on a Desk or prop, wherever the receiver stands", () => {
    for (const count of [2, 3, 4]) {
      const f = roomFloor(count, "lofi");
      for (let y = 28; y <= 128; y += 4)
        for (let x = 0; x <= 160; x += 4) {
          if (onSolid(count, { x, y })) continue;
          const spot = gestureSpot("hug", { scene: "room", at: { x, y }, pose: "stand", face: "front", placed: true }, [], f);
          expect(onSolid(count, spot), `${count} Desks, receiver at ${x},${y}: ${spot.x},${spot.y}`).toBe(false);
        }
    }
  });

  it.each([
    ["taps somewhere else", (bob: Person, roomId: string) => bob.client.walkTo(roomId, { scene: "room", x: 120, y: 100 })],
    ["changes Activity", (bob: Person, roomId: string) => bob.client.setBreakActivity(roomId, "football")],
    ["starts a Focus", (bob: Person, roomId: string) => bob.client.startFocus(roomId)],
    ["goes Offline", async (bob: Person) => bob.store.goOffline()],
    ["leaves", (bob: Person, roomId: string) => bob.client.leaveRoom(roomId)],
  ])("ends early when the receiver %s", async (_, then) => {
    const { roomId, alice, bob } = await room(2);
    await put(alice, roomId, "floor");
    await put(bob, roomId, "floor");
    await alice.client.sendPhysical(roomId, bob.uid, "hug");
    const start = of(await look(alice, roomId), bob);
    const cut = (v: RoomView) => gestureCut(v.members, alice.uid, start);
    // A sip, or the sender's own moves, leave it running.
    await bob.client.sip(roomId, "mug");
    await alice.client.walkTo(roomId, { scene: "room", x: 60, y: 100 });
    expect(cut(await look(alice, roomId))).toBe(false);
    advance(1);
    await then(bob, roomId);
    await alice.see(roomId, cut);
  });

  it("walks back only as far as it came if cut short on the way up", async () => {
    const { roomId, alice, bob } = await room(2);
    const v = await look(alice, roomId), giver = of(v, alice);
    const walk = gestureWalk("kiss", giver, of(v, bob), v.members, "lofi", shown(giver));
    const [home, down] = walk.there;
    const pos = { x: home.x, y: (home.y + down.y) >> 1 };
    expect(gestureReturn(walk, roomFloor(2, "lofi"), { pos, pose: "desk", free: false }, giver.where)).toEqual([pos, home]);
  });
});

describe("Where a gesture stands", () => {
  const sitting = (x: number) => ({ scene: "room", at: { x, y: COUCH.y + COUCH_SEAT.y }, pose: "couch", face: "front", placed: false }) as const;

  it("on a Couch of any number, sits on it or stands clear of its end, level", () => {
    for (const n of [2, 3, 4])
      for (let g = 0; g < n; g++)
        for (let r = 0; r < n; r++) {
          if (g === r) continue;
          const others = Array.from({ length: n }, (_, k) => k).filter((k) => k !== g && k !== r).map((k) => couchSpot(k, n));
          for (const kind of KINDS) {
            const at = couchSpot(r, n), spot = gestureSpot(kind, sitting(at.x), others, roomFloor(n, "lofi"));
            const on = spot.x + 4 >= COUCH.x && spot.x + 12 <= COUCH.x + COUCH.w;
            const clear = spot.x + 15 <= COUCH.x || spot.x + 1 >= COUCH.x + COUCH.w;
            if (spot.y === at.y) expect(on || clear, `${kind} ${g} to ${r} of ${n}: ${spot.x}`).toBe(true);
            if (n === 4) expect(spot.y, `${kind} ${g} to ${r}`).toBe(at.y);
          }
        }
  });

  it("is level with the head of the Arcade queue", () => {
    const at = arcadeSpot(0);
    for (const kind of KINDS)
      for (const others of [[], [arcadeSpot(1)]]) expect(gestureSpot(kind, { scene: "room", at, pose: "stand", face: "left", placed: false }, others, roomFloor(2, "lofi")).y).toBe(at.y);
  });
});

describe("A trip under way", () => {
  it("is cut by my own choice, not by a shared spot moving", async () => {
    const { roomId, alice, bob } = await room(2);
    await alice.client.startBreak(roomId);
    const me = async () => of(await look(alice, roomId), alice);
    const moves = async (then: () => Promise<unknown>) => {
      const before = await me();
      advance(1);
      await then();
      const after = await me();
      return { spot: JSON.stringify(after.where.at) !== JSON.stringify(before.where.at), chose: chosen(after) !== chosen(before) };
    };
    // Bob's Break shifts my Couch seat; the Football rolls from under me.
    expect(await moves(() => bob.client.startBreak(roomId))).toEqual({ spot: true, chose: false });
    expect(await moves(() => alice.client.setBreakActivity(roomId, "football"))).toEqual({ spot: true, chose: true });
    expect(await moves(() => bob.client.kickFootball(roomId, 40, 120))).toEqual({ spot: true, chose: false });
    expect((await moves(() => alice.client.walkTo(roomId, { scene: "room", x: 40, y: 80 }))).chose).toBe(true);
    expect((await moves(() => alice.client.walkTo(roomId, { scene: "room", x: 120, y: 90 }))).chose).toBe(true);
    expect((await moves(() => alice.client.stopTimer(roomId))).chose).toBe(true);
  });
});
