// The working motions at the Desk, played on a Member's runner: which prop the paws reach for, and picking the next.
// Which motion comes next and for how long is motion.ts.
import { icons, motionArt, spriteSize } from "../assets";
import { DESK_W, iso, propPlaces } from "../desk-layout";
import { foodColor, plate } from "../dish-view";
import { h, svg } from "../dom";
import { motions, nextMotion, type Motion } from "../motion";
import type { Vessel } from "../room-client";
import { bottleSprite, mugSprite, place, reducedMotion, replay, setBottle, setMug } from "../scene-sprites";
import type { MemberView } from "../view-model";
import type { Runner, Stage } from "./runner";

/** The Desk prop each working motion reaches for. */
const motionProp: Record<Motion, keyof typeof propPlaces> = {
  typing: "keyboard", still: "keyboard", notebook: "notebook", mug: "mug", bottle: "bottle", plant: "plant", dish: "dish",
};
/**
 * How far a seated Character reaches toward its Desk, from its top-left on the left-hand Desk (mirrored on the right):
 * paws stay inside this box, held drinks rise to its mouth, on the Desk side. Tunable.
 */
const REACH = { x0: 2, x1: 30, y0: 14, y1: 14, mouth: { x: 14, y: 7 } };
/** How far the typing paws pull in from the keyboard toward the body's centre, as a fraction. Tunable. */
const TYPING_IN = 0.15;
/** The two paws' box (see .paws in style.css), as a sprite-sized stand-in for `near`. */
const PAWS_BOX = '<svg width="5" height="4"></svg>';

/** Draws working motion `motion` on `p`'s Desk: paws at its prop, and its prop frame. Undefined hides them. */
function show(p: Runner, m: MemberView, motion: Motion | undefined) {
  p.paws.hidden = !motion;
  p.paws.classList.toggle("still", motion === "still");
  p.mug.classList.toggle("lifted", motion === "mug");
  p.bottle.classList.toggle("lifted", motion === "bottle");
  p.dish.el.classList.toggle("lifted", motion === "dish");
  p.paws.classList.remove("lifting");
  p.held.replaceChildren();
  p.held.className = `held held-${motion}${m.spot.mirror ? " mirror" : ""}`;
  p.paws.classList.toggle("mirror", m.spot.mirror);
  // Writing turned the Character side-on to its notebook; anything else turns it back.
  if (p.writing && motion !== "notebook") {
    p.writing = false;
    if (p.act === "giver writing") p.act = "";
    if (!p.walking) p.face = m.spot.facing;
    p.paint();
  }
  if (!motion) return;
  // The prop's anchor in Room px, pulled into the Character's reach. Drawn over the Character, which sits in front of the Desk.
  const { desk, atDesk, mirror } = m.spot;
  const [u, v] = propPlaces[motionProp[motion]];
  const a = iso(u, v);
  const ax = desk.x + (mirror ? DESK_W - a.x : a.x), ay = desk.y + a.y;
  const z = atDesk.y + 25;
  const [x0, x1] = mirror ? [atDesk.x + 16 - REACH.x1, atDesk.x + 16 - REACH.x0] : [atDesk.x + REACH.x0, atDesk.x + REACH.x1];
  const near = (markup: string, y: number, x = Math.min(Math.max(ax, x0), x1)) => {
    const { w, h: hh } = spriteSize(markup);
    return [Math.round(x - w / 2), Math.round(y - hh)] as const;
  };
  let px = Math.min(Math.max(ax, x0), x1), py = Math.min(Math.max(ay, atDesk.y + REACH.y0), atDesk.y + REACH.y1) + 2;
  if (motion === "typing") {
    // Typing paws sit TYPING_IN of the way toward the body's centre.
    px += (atDesk.x + 8 - px) * TYPING_IN;
    py += (atDesk.y + 8 - py) * TYPING_IN;
  }
  if (motion === "dish") {
    // Eating: the paws hold the plate at the chest, by its rim.
    px = atDesk.x + (mirror ? 1 : 15);
    py = atDesk.y + 17;
  }
  if (motion === "mug" || motion === "bottle") {
    // Sipping: the paws hold the drink up at the mouth, at its foot.
    px = atDesk.x + (mirror ? 16 - REACH.mouth.x : REACH.mouth.x);
    py = atDesk.y + REACH.mouth.y + spriteSize(icons[motion]).h / 2;
  }
  const paw = near(PAWS_BOX, py, px);
  place(p.paws, paw[0], paw[1], z + 1);
  const hold = (els: Element[], markup: string, y: number, x?: number) => {
    p.held.append(...els);
    const at = near(markup, y, x);
    place(p.held, at[0], at[1], z);
  };
  if (motion === "mug" || motion === "bottle") {
    const s = motion === "mug" ? mugSprite() : bottleSprite();
    if (motion === "mug") setMug(s, m.mug);
    else setBottle(s, m.bottle);
    hold([s], icons[motion], atDesk.y + REACH.mouth.y + spriteSize(icons[motion]).h / 2, atDesk.x + (mirror ? 16 - REACH.mouth.x : REACH.mouth.x));
  } else if (motion === "dish") {
    const { kind, bites } = p.meal ?? { kind: "", bites: 1 };
    const spoon = h("span", { class: "spoon", style: { color: foodColor(kind) } });
    spoon.append(svg(motionArt.spoon));
    p.held.append(plate(kind, bites), plate(kind, bites - 1), spoon);
    const left = px - 5, top = atDesk.y + 9, onIt = parseFloat(p.dish.el.style.left);
    place(p.held, left, top, z);
    // From its place on the Desk and back (see plate-lift); a second bite in a row starts over.
    for (const el of [p.held, p.paws]) {
      el.style.setProperty("--dx", `${(mirror ? desk.x + DESK_W - onIt - 10 : desk.x + onIt) - left}px`);
      el.style.setProperty("--dy", `${desk.y + parseFloat(p.dish.el.style.top) - top}px`);
    }
    p.held.classList.remove("held-dish");
    void p.held.offsetWidth;
    p.held.classList.add("held-dish");
    p.paws.classList.add("lifting");
  } else if (motion === "notebook") {
    // The notebook lies behind the Character, so it turns side-on to write: no paws in front, the page on the Desk behind.
    p.writing = true;
    p.paws.hidden = true;
    p.act = "giver writing";
    p.face = ax < atDesk.x + 8 ? "left" : "right";
    p.paint();
    const art = motionArt.page;
    const { w, h: hh } = spriteSize(art[0]);
    p.held.append(...art.map((f) => svg(f)));
    place(p.held, Math.round(ax - w / 2), Math.round(ay - hh / 2), atDesk.y);
  } else if (motion === "plant") {
    hold(motionArt.can.map((f) => svg(f)), motionArt.can[0], paw[1] + 1);
  }
}

/** Plays `motion` on `uid`'s Character, then picks the next when it ends. Mine takes the sips. */
export function play(stage: Stage, p: Runner, uid: string, motion: Motion) {
  p.motionTimer?.();
  const m = stage.view()?.members.find((x) => x.uid === uid);
  if (!m) return;
  // With reduced motion the chain still runs and sips, so levels stay honest, but it shows as sitting still.
  if (motion !== p.motion || motion === "dish") show(p, m, reducedMotion() ? "still" : motion);
  p.motion = motion;
  if (motion === "mug" || motion === "bottle") replay(p.sprite, "drinking");
  if (motion === "dish") replay(p.sprite, "eating");
  p.motionTimer = p.after(motions[motion].ms, () => {
    const m = stage.view()?.members.find((x) => x.uid === uid);
    if (!m) return;
    p.awayMs = motion === "typing" ? 0 : p.awayMs + motions[motion].ms;
    // Only my client picks drinks; everyone else sees my level drop and plays it then.
    const can = (k: Motion) => (k === "mug" || k === "bottle" ? m.isMe && m[k].sips > 0 : k === "dish" ? m.isMe && !p.dish.el.hidden : true);
    const q = p.queued;
    p.queued = undefined;
    const next = q && can(q) ? q : nextMotion(motion, p.awayMs, can);
    if (next === "dish") return bite(stage, p, uid);
    if (next === "mug" || next === "bottle") stage.handlers.onSip?.(next);
    play(stage, p, uid, next);
  });
}
/** My next sip, as a tap or a "drink water" asks for it. The motion comes first, so the sip's own update doesn't start it again. */
export function sip(stage: Stage, p: Runner, uid: string, drink: Vessel) {
  play(stage, p, uid, drink);
  stage.handlers.onSip?.(drink);
}
/** My next bite. The motion comes first, so the bite's own update doesn't start it again. */
export function bite(stage: Stage, p: Runner, uid: string) {
  play(stage, p, uid, "dish");
  stage.handlers.onSip?.("dish");
}

/** Stops the working motions and hides the paws (away from the Desk, walking, asleep). */
export function rest(p: Runner, m: MemberView) {
  p.motionTimer?.();
  p.motionTimer = p.motion = p.queued = undefined;
  p.awayMs = 0;
  if (!p.paws.hidden || p.writing) show(p, m, undefined);
}
