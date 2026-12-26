// Trips to the Refill Machine and Water Station, on a Member's runner: a refill, the stop at the machine that a refill
// and a Fill share, and my Fill Mug's ask for the Drink.
import { besideSpot, floorZ, lowRoute, machineSpot, REFILL_CUP, REFILL_MACHINE, REFILL_SPOT, sweep, WATER_CUP, WATER_SPOT, type Box } from "../desk-layout";
import { drinkInfo } from "../drinks";
import { machinePlan, TOP_UP_MS, WALK_STEP, type MachinePlan } from "../motion";
import { floorOf } from "../physical-walk";
import { BOTTLE_FULL, MUG_FULL, type Vessel } from "../room-client";
import { bottleSprite, mugSprite, place, replay, setLevel } from "../scene-sprites";
import type { MemberView, RoomView } from "../view-model";
import type { Cancel, Pt, Runner, Stage } from "./runner";

/** How long I wait at the machine after choosing a Fill Mug's Drink for its event (queued offline, say) before walking home. */
const FILL_WAIT_MS = 15_000;
const full = { mug: MUG_FULL, bottle: BOTTLE_FULL };

/** One stop at the Refill Machine or Water Station (see visit). */
interface Visit {
  uid: string;
  drink: Vessel;
  spot: Pt;
  /** The drink's level in the paw on arrival. */
  level: number;
  plan: MachinePlan;
  /** Runs `f` `ms` after arriving. */
  at: (ms: number, f: () => void) => void;
  hits: (b: Box) => number;
  /** The Drink's colour once poured; unset keeps the old one. */
  newColor?: string;
}

/**
 * At the Refill Machine or Water Station, following `plan` (see machinePlan), with `at(ms, f)` running `f` that many ms
 * after arriving. The drink starts at `level` in the paw and ends full in the paw. Returns a cleanup for a cut-short trip.
 */
export function visit(stage: Stage, p: Runner, v: Visit) {
  const { uid, drink, spot, level, plan, at, hits, newColor } = v;
  const cupAt = drink === "mug" ? REFILL_CUP : WATER_CUP;
  // Side-on, facing the machine: the Refill Machine is on the left wall, the Water Station on the right.
  const toMachine = drink === "mug" ? "left" : "right";
  const cup = drink === "mug" ? mugSprite() : bottleSprite();
  cup.style.setProperty("--drink", p.tripColor ?? drinkInfo.coffee.color);
  const sideOn = () => ((p.face = toMachine), (p.act = "giver"), p.paint());
  const setDown = (l: number, cls: string) => {
    p.carry(drink, null);
    setLevel(cup, l);
    cup.className = `${drink}-sprite at-machine ${cls}`;
    // In front of the machine, behind the Character beside it.
    place(cup, cupAt.x, cupAt.y, floorZ(REFILL_MACHINE.y) + 1);
    stage.el.append(cup);
  };
  /** Pours: the fill's height transitions up to full (see .pouring and .topping). */
  const pour = () => {
    // The Drink changes colour here, at the machine, not before.
    if (newColor) (cup.style.setProperty("--drink", newColor), (p.tripColor = newColor));
    stage.handlers.onPour?.(uid, drink);
    requestAnimationFrame(() => requestAnimationFrame(() => setLevel(cup, 1)));
  };
  at(0, () => {
    sideOn();
    setDown(level, "pouring");
  });
  at(plan.fill, pour);
  if (plan.look !== undefined) {
    // A few steps toward the window (as far as the Desks allow), a look at the view, and back before the drink is full.
    let d = 18;
    while (d > 0 && hits(sweep(spot, { x: spot.x + (drink === "mug" ? d : -d), y: spot.y }))) d--;
    const look = { x: spot.x + (drink === "mug" ? d : -d), y: spot.y };
    at(plan.look, () => ((p.act = ""), p.walk([spot, look], () => ((p.act = "gazing"), p.paint()), WALK_STEP)));
    at(plan.lookBack!, () => ((p.act = ""), p.walk([look, spot], sideOn, WALK_STEP)));
  }
  at(plan.tidy, () => {
    cup.remove();
    p.carry(drink, 1, drink === "mug" ? "wiping" : "capping");
  });
  if (plan.sip !== undefined) {
    const sipped = 1 - 1 / full[drink];
    at(plan.sip, () => p.carry(drink, 1, "to-mouth"));
    at(plan.sip + 300, () => ((p.act = "giver shut"), p.paint()));
    at(plan.sip + 700, () => stage.pop("smile", p.pos));
    at(plan.sip + 1300, () => (sideOn(), p.carry(drink, sipped)));
    // Back under the spout to fill the gap, then in the paw again.
    at(plan.topUp!, () => (setDown(sipped, "topping"), pour()));
    at(plan.topUp! + TOP_UP_MS + 100, () => (cup.remove(), p.carry(drink, 1)));
  }
  at(plan.end, () => ((p.act = ""), p.paint()));
  return () => {
    cup.remove();
    p.carry(drink, null);
    p.act = "";
  };
}

/**
 * My Character's (or another's) trip to the Refill Machine or Water Station and back, on every client. With `refilledAt`
 * the refill is in the data already. With null (my own Mug) the Character walks there carrying the old drink, stops at
 * the machine and asks which Drink (handlers.onChoose); the refill is written then and the trip goes on from there.
 */
export function refillTrip(stage: Stage, p: Runner, m: MemberView, view: RoomView, kind: Vessel, refilledAt: number | null) {
  const floor = floorOf(view.members, m.uid);
  const spot = machineSpot(kind === "mug" ? REFILL_SPOT : WATER_SPOT, floor.all);
  const onDesk = kind === "mug" ? p.mug : p.bottle;
  const old = p.sips ? p.sips[kind] / full[kind] : m[kind].level;
  const timers: Cancel[] = [];
  const at = (ms: number, f: () => void) => void timers.push(p.after(ms, f));
  const cancelSteps = () => timers.forEach((cancel) => cancel());
  let undo = () => {};
  // The drink in the paw keeps its old colour until it is poured (the desk Mug still shows it, as the data is applied after this).
  p.tripColor = kind === "mug" ? p.mug.style.getPropertyValue("--drink") || undefined : undefined;
  const end = () => {
    cancelSteps();
    undo();
    p.choose = undefined;
    p.fetching = undefined;
    onDesk.classList.remove("carried");
    p.trip = undefined;
  };
  // Cut short (a Break, or a walk elsewhere): the drink goes back.
  const trip = () => (end(), p.carry(kind, null), (p.act = ""), p.paint());
  p.trip = trip;
  // From the Desk by the tuned route. From anywhere else (a Place, a Break spot, a walk under way), to the Desk first:
  // that is where the drink is.
  const seated = p.pose === "desk" && !p.free && p.walkTimer === undefined && !m.where.placed && p.scene === "room";
  const toDesk = seated ? null : p.toward(m.spot.atDesk);
  if (!seated) p.free = true;
  if (p.pose !== "desk") p.pose = "stand";
  const home = (then?: () => void) => p.walkHome(m, floor, floor.all, end, then);
  const go = (seed: number, color?: string) => {
    const plan = machinePlan(seed);
    undo = visit(stage, p, { uid: m.uid, drink: kind, spot, level: old, plan, at, hits: floor.all, newColor: color });
    at(plan.end, () => home(() => kind === "mug" && replay(p.sprite, "drinking")));
  };
  const toMachine = () => {
    p.fetching = undefined;
    onDesk.classList.add("carried");
    p.carry(kind, old);
    p.walk(lowRoute(m.spot.atDesk, spot, floor.all, floor.without(m.uid)), atMachine);
  };
  const atMachine = () => {
    if (refilledAt !== null) return go(refilledAt, kind === "mug" ? drinkInfo[m.mug.drink].color : undefined);
    askHere(p);
    // Before the choice, or after a refill write that failed once its local copy had started the pour: stop the
    // visit (its steps and the cup at the machine) and walk home once.
    const cancel = () => {
      // A write that fails after the trip ended leaves whatever comes next alone.
      if (p.trip !== trip) return;
      cancelSteps();
      timers.length = 0;
      undo();
      undo = () => {};
      p.choose = undefined;
      p.act = "";
      p.carry(kind, null);
      home();
    };
    p.choose = (seed, d) => ((p.choose = undefined), go(seed, drinkInfo[d].color));
    stage.handlers.onChoose?.(cancel);
  };
  if (!toDesk) return toMachine();
  p.fetching = kind;
  p.walk(toDesk, () => at(400, toMachine));
}

/** Starts my Mug refill trip, from wherever I am: false if I'm not in the scene, or mid trip or Physical Action. */
export function startRefill(stage: Stage, uid: string) {
  const view = stage.view(), p = stage.runner(uid), m = view?.members.find((x) => x.uid === uid);
  if (!p || !m || !view || p.occupied()) return false;
  refillTrip(stage, p, m, view, "mug", null);
  return true;
}

/** `uid`'s Character and Member if they can set off on a trip now: not walking or busy. */
function setOff(stage: Stage, uid: string) {
  const view = stage.view(), p = stage.runner(uid), m = view?.members.find((x) => x.uid === uid);
  if (!p || !m || !view || p.walkTimer !== undefined || p.trip || p.phys) return undefined;
  return { p, m, view };
}

/** At the coffee machine, side-on, asking which Drink. */
const askHere = (p: Runner) => ((p.face = "left"), (p.act = "giver"), p.paint());

/**
 * My Fill Mug for `to`: my Character walks to their Desk, picks up their Mug, carries it to the coffee machine and asks
 * there which Drink; `ask` gets a cancel that carries the Mug back and sends them home. Once chosen, call endAsk and send
 * the Fill. True if the walk starts (else the caller asks without one).
 */
export function startAsk(stage: Stage, uid: string, to: string, ask: (cancel: () => void) => void) {
  const go = setOff(stage, uid);
  const r = stage.runner(to), rm = go?.view.members.find((x) => x.uid === to);
  if (!go || !r || !rm) return false;
  const { p, m } = go;
  const floor = floorOf(go.view.members, uid);
  const beside = besideSpot(rm.spot.atDesk, floor.without(to));
  const machine = machineSpot(REFILL_SPOT, floor.all);
  const faceRecv = beside.x < rm.spot.atDesk.x ? "right" : "left";
  let picked = false;
  let live = true;
  /** The Mug back on its Desk. */
  const drop = () => {
    if (picked) (r.mug.classList.remove("carried"), p.carry("mug", null));
    picked = false;
  };
  /** Ends the ask: free again (the walk home, if any, keeps them busy). */
  const free = () => {
    p.ask?.timer?.();
    if (p.ask?.held) p.phys = false;
    p.ask = undefined;
    p.act = "";
    p.paint();
  };
  const toDesk = () => p.walkHome(m, floor, floor.without(to), () => (p.trip = undefined));
  /** No Fill after all: carry the Mug back to its Desk, then walk home. */
  const home = () => {
    if (!live) return;
    live = false;
    free();
    if (!picked) return toDesk();
    p.walk(lowRoute(p.pos, beside, floor.all, floor.all, floor.without(to)), () => ((p.face = faceRecv), drop(), p.paint(), toDesk()), WALK_STEP);
  };
  // A goal change (a Break) cuts it short: the Mug goes back at once.
  p.trip = () => ((live = false), free(), drop(), (p.trip = undefined), p.paint());
  p.ask = { to, level: 0, home };
  const seated = p.pose === "desk" && !p.free && !m.where.placed && p.scene === "room";
  const there = seated ? lowRoute(m.spot.atDesk, beside, floor.all, floor.without(uid), floor.without(to)) : p.toward(beside, "room", false, p.pose === "couch");
  if (!seated) (p.free = true), (p.pose = "stand");
  p.walk(there, () => {
    if (!p.ask) return;
    p.face = faceRecv;
    p.paint();
    picked = true;
    r.mug.classList.add("carried");
    p.ask.level = parseFloat(r.mug.style.getPropertyValue("--level")) || 0;
    p.tripColor = r.mug.style.getPropertyValue("--drink") || undefined;
    p.carry("mug", p.ask.level);
    p.walkTimer = p.after(400, () => p.walk(lowRoute(beside, machine, floor.all, floor.without(to), floor.all), () => (askHere(p), ask(home)), WALK_STEP));
  }, WALK_STEP);
  return true;
}

/**
 * The Drink is chosen and the Fill is being sent: held busy at the machine, Mug in paw, until its walk takes over (see
 * fillWalk). With no Fill in FILL_WAIT_MS, or after cancelAsk, the Mug goes back and they walk home.
 */
export function endAsk(p: Runner) {
  if (!p.ask) return;
  p.act = "";
  p.paint();
  p.phys = true;
  p.ask.held = true;
  p.ask.timer = p.after(FILL_WAIT_MS, p.ask.home);
}
