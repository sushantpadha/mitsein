// What two Members do together, scripted from the event's `at` on the giver's runner: a Kiss or Hug, a Fill and a
// served Dish. Where they walk is physical-walk.ts.
import { lowRoute } from "../desk-layout";
import { plate } from "../dish-view";
import { drinkInfo, drinkOf } from "../drinks";
import { machinePlan, WALK_STEP } from "../motion";
import { fillLegs, floorOf, frames, gestureCut, gestureReturn, gestureWalk, pace, walkUpMs, type Leg } from "../physical-walk";
import type { Vessel } from "../room-client";
import { setBottle, setMug } from "../scene-sprites";
import type { EventView, RoomView } from "../view-model";
import { crossings } from "../ways";
import { rest } from "./motions";
import { floorNow, goalKey, type Pt, type Runner, type Stage } from "./runner";
import { visit } from "./trips";

/** How long a Kiss or Hug walk-up takes, from its event's `at`. A client later than this skips it. */
export const WALKUP_MS = 8500;

/**
 * A Fill Mug or Fill water from its event's `at`: the giver walks low to beside the receiver's chair and picks the drink
 * up, carries it to the Refill Machine or Water Station, fills it there (see visit), carries it back, puts it down (it
 * shows full from then) and walks home. Every leg walks at WALK_STEP. Not played for an Away receiver, or once it's over.
 */
function fillWalk(stage: Stage, e: EventView, view: RoomView, now: () => number) {
  const giver = stage.runner(e.from), recv = stage.runner(e.to);
  const gm = view.members.find((m) => m.uid === e.from), rm = view.members.find((m) => m.uid === e.to);
  // My own Fill Mug after an ask: I wait at the machine with their Mug, held busy (see endAsk). The walk starts at the
  // visit, or the Mug goes back and I go home.
  const ask = e.kind === "fill-mug" && giver?.ask?.held && giver.ask.to === e.to ? giver.ask : undefined;
  if (ask) (ask.timer?.(), (giver!.ask = undefined), (giver!.trip = undefined), (giver!.phys = false));
  const skip = () => void stage.shownFull.add(e.id);
  // Not walked: show it full, and with an ask take the Mug back and go home.
  const bail = () => (skip(), ask?.home());
  if (!giver || !recv || !gm || !rm || giver.phys || recv.phys || rm.presence === "away") return bail();
  const drink: Vessel = e.kind === "fill-mug" ? "mug" : "bottle";
  const floor = floorOf(view.members, e.from);
  // A trip of their own under way is dropped.
  if (!ask) giver.trip?.();
  const legs = fillLegs(drink, gm, rm, view.members, view.theme, giver.from());
  const { spot, machine } = legs;
  const ms = (path: Leg[]) => frames(path, WALK_STEP).length * 60;
  const plan = machinePlan(e.at);
  // After an ask the Mug is already in paw at the machine.
  const pick = ask ? 0 : ms(legs.there), atMachine = ask ? 0 : pick + 400 + ms(legs.toMachine), back = atMachine + plan.end;
  const putDownAt = back + ms(legs.back), homeAt = putDownAt + 500, endMs = homeAt + ms(legs.home);
  if (now() - e.at > endMs) return bail();
  giver.phys = recv.phys = giver.giving = true;
  rest(giver, gm);
  rest(recv, rm);
  const newColor = drink === "mug" ? drinkInfo[drinkOf((e.type === "physical" ? e.drink : undefined) ?? rm.mug.drink)].color : undefined;
  const onDesk = drink === "mug" ? recv.mug : recv.bottle;
  const faceRecv = spot.x < rm.spot.atDesk.x ? "right" : "left";
  let undo = () => {};
  let level = 0;
  let done = false;
  /** Someone left the Room: nobody to carry it to, or nobody to carry it. */
  const check = (v: RoomView) => void ([e.from, e.to].every((uid) => v.members.some((m) => m.uid === uid)) || finish());
  const putDown = () => {
    giver.carry(drink, null);
    onDesk.classList.remove("carried");
    skip();
    if (drink === "mug") setMug(recv.mug, rm.mug);
    else setBottle(recv.bottle, rm.bottle);
  };
  // Every stop of a fill is in the Room.
  const snap = (at: Pt, face: Runner["face"]) => giver.snap(at, face, "room");
  const finish = () => {
    if (done) return;
    done = true;
    stage.gestures.delete(check);
    undo();
    putDown();
    giver.act = "";
    recv.phys = false;
    // From wherever the giver is to wherever they belong now: on time that's from the receiver's side, late it may be anywhere.
    const mine = giver.where!;
    const inside = giver.scene === "room" && mine.scene === "room";
    const onTime = giver.scene === "room" && giver.pos.x === spot.x && giver.pos.y === spot.y && goalKey(mine) === goalKey(gm.where);
    const tuned = () => (onTime ? legs.home : inside && mine.pose === "desk" ? lowRoute(giver.pos, mine.at, floor.all, floor.all, floor.without(e.from)) : giver.toward(mine.at, mine.scene));
    giver.goHome(mine, WALK_STEP, tuned);
  };
  stage.gestures.add(check);
  // Each step runs at its time from `at`; a tab woken from the background past the end just goes home.
  const step = (t: number, f: () => void) => giver.after(Math.max(0, e.at + t - now()), () => !done && (now() - e.at > endMs ? finish() : f()));
  if (ask) level = ask.level;
  else {
    step(0, () => {
      if (!legs.seated) (giver.free = true), (giver.pose = "stand");
      giver.walk(legs.there);
    });
    step(pick, () => {
      snap(spot, faceRecv);
      onDesk.classList.add("carried");
      level = parseFloat(onDesk.style.getPropertyValue("--level")) || 0;
      giver.tripColor = onDesk.style.getPropertyValue("--drink") || undefined;
      giver.carry(drink, level);
    });
    step(pick + 400, () => giver.walk(legs.toMachine));
  }
  step(atMachine, () => {
    snap(machine, giver.face);
    undo = visit(stage, giver, { uid: e.from, drink, spot: machine, level, plan, at: (t, f) => step(atMachine + t, f), hits: floor.all, newColor });
  });
  step(back, () => giver.walk(legs.back));
  step(putDownAt, () => {
    snap(spot, faceRecv);
    undo = () => {};
    putDown();
  });
  step(homeAt, finish);
}

/**
 * A served Dish from its event's `at`: the giver carries it from wherever they are to beside the receiver's chair,
 * sets it down (it shows on the Desk from then) and walks home, at a Fill's pace. Not played for an Away receiver, or
 * once it's over; it ends early if the event goes (a refused write).
 */
function serveWalk(stage: Stage, e: EventView & { type: "physical" }, view: RoomView, now: () => number) {
  const giver = stage.runner(e.from), recv = stage.runner(e.to);
  const gm = view.members.find((m) => m.uid === e.from), rm = view.members.find((m) => m.uid === e.to);
  const skip = () => void stage.shownFull.add(e.id);
  if (!giver || !recv || !gm || !rm || giver.phys || recv.phys || rm.presence === "away") return skip();
  // A trip of their own under way is dropped.
  giver.trip?.();
  const floor = floorOf(view.members, e.from);
  const legs = fillLegs("mug", gm, rm, view.members, view.theme, giver.from());
  const { spot } = legs;
  const putDownAt = frames(legs.there, WALK_STEP).length * 60, homeAt = putDownAt + 500, endMs = homeAt + frames(legs.home, WALK_STEP).length * 60;
  if (now() - e.at > endMs) return skip();
  giver.phys = recv.phys = giver.giving = true;
  rest(giver, gm);
  rest(recv, rm);
  if (!legs.seated) (giver.free = true), (giver.pose = "stand");
  const carried = plate(e.dish ?? "", 3);
  giver.inPaw.className = "carry carry-dish";
  giver.inPaw.replaceChildren(carried);
  let done = false;
  const check = (v: RoomView) => void ((v.events.some((x) => x.id === e.id) && [e.from, e.to].every((uid) => v.members.some((m) => m.uid === uid))) || finish());
  const putDown = () => {
    carried.remove();
    skip();
    const m = stage.view()?.members.find((x) => x.uid === e.to);
    if (m) recv.dish.update(m, false);
  };
  const finish = () => {
    if (done) return;
    done = true;
    stage.gestures.delete(check);
    putDown();
    recv.phys = false;
    const mine = giver.where!;
    const inside = giver.scene === "room" && mine.scene === "room";
    const onTime = giver.scene === "room" && giver.pos.x === spot.x && giver.pos.y === spot.y && goalKey(mine) === goalKey(gm.where);
    giver.goHome(mine, WALK_STEP, () => (onTime ? legs.home : inside && mine.pose === "desk" ? lowRoute(giver.pos, mine.at, floor.all, floor.all, floor.without(e.from)) : giver.toward(mine.at, mine.scene)));
  };
  stage.gestures.add(check);
  // Each step runs at its time from `at`; a tab woken from the background past the end just goes home.
  const step = (t: number, f: () => void) => giver.after(Math.max(0, e.at + t - now()), () => !done && (now() - e.at > endMs ? finish() : f()));
  step(0, () => giver.walk(legs.there));
  step(putDownAt, () => {
    giver.snap(spot, spot.x < rm.spot.atDesk.x ? "right" : "left", "room");
    putDown();
    stage.handlers.onServed?.(e.from, e.to);
  });
  step(homeAt, finish);
}

/**
 * Plays a Physical Action from its event's `at`. A fill: see fillWalk. A Kiss or Hug: the giver walks to beside the
 * receiver, wherever they are (~2 s; longer between scenes, see walkUpMs), turns side-on and acts (~3.5 s, eyes shut for the last 1.5 s), both blush as one
 * heart floats up (~1 s) and the giver walks back (~2 s). Not played for a receiver who is Away, or once it's over; it
 * ends early if they move, change what they're doing, go Offline or leave.
 */
export function physical(stage: Stage, e: EventView, view: RoomView, now: () => number) {
  const giver = stage.runner(e.from), recv = stage.runner(e.to);
  const gm = view.members.find((m) => m.uid === e.from), rm = view.members.find((m) => m.uid === e.to);
  if (e.kind === "fill-mug" || e.kind === "fill-water") return fillWalk(stage, e, view, now);
  if (e.type === "physical" && e.kind === "serve") return serveWalk(stage, e, view, now);
  if (!giver || !recv || !gm || !rm || giver.phys || recv.phys || recv.trip || rm.presence !== "online" || now() - e.at > WALKUP_MS) return;
  const kind = e.kind as "kiss" | "hug";
  // A trip of their own under way is dropped.
  giver.trip?.();
  const trip = gestureWalk(kind, gm, rm, view.members, view.theme, giver.from());
  const { spot, side, there } = trip;
  giver.phys = recv.phys = giver.giving = true;
  if (!trip.seated) (giver.free = true), (giver.pose = trip.pose);
  // Stop both working motions now, not when the current one ends; they restart at Typing.
  rest(giver, gm);
  rest(recv, rm);
  giver.character.style.setProperty("--lean", `${-side}px`);
  const set = (p: Runner, act: string) => ((p.act = act), p.paint());
  const scene = rm.where.scene;
  // From the Members' scenes, so every viewer keeps the same times.
  const cross = crossings(gm.where.scene, scene);
  const up = walkUpMs(cross), later = up - walkUpMs(0);
  let done = false;
  const check = (v: RoomView) => void (gestureCut(v.members, e.from, rm) && finish());
  const finish = () => {
    if (done) return;
    done = true;
    stage.gestures.delete(check);
    set(giver, "");
    set(recv, "");
    recv.phys = false;
    const mine = giver.where!;
    const legs = gestureReturn({ seated: trip.seated && goalKey(mine) === goalKey(gm.where), there }, floorNow(stage.view()!), giver.from(), mine);
    giver.goHome(mine, (path) => pace(path.some((l) => l.scene) ? path : legs, walkUpMs(cross)), () => legs);
  };
  stage.gestures.add(check);
  // Each step runs at its time from `at`; a tab woken from the background past the end just goes home.
  const step = (ms: number, f: () => void) =>
    giver.after(Math.max(0, e.at + ms - now()), () => !done && (now() - e.at > WALKUP_MS + later ? finish() : f()));
  // A walk-up leg takes `up` however far apart they are.
  step(0, () => giver.walk(there, undefined, pace(there, up)));
  step(up, () => {
    giver.snap(spot, side > 0 ? "left" : "right", scene);
    set(giver, `giver act-${kind}`);
    if (kind === "hug") set(recv, "act-hug");
  });
  step(later + 4000, () => set(giver, `giver act-${kind} shut`));
  step(later + 5500, () => {
    set(giver, "giver blushing");
    set(recv, "blushing");
    // From where they touch: the giver's front edge, at mouth height.
    stage.pop("heart", { x: spot.x - side * (kind === "hug" ? 6 : 7), y: spot.y + 7 }, "action", scene);
    // Not for someone in another scene, or who opens the Room once it has ended.
    if (stage.shown() === scene && now() - e.at < later + 6500) stage.handlers.onGestureEnd?.(e.from, kind);
  });
  step(later + 6500, finish);
}
