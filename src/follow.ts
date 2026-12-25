// Follow: I copy the Member I follow: their Focus, their Break, what they do on it and where they stand. Pure, so it can be tested.
import { standSpot } from "./desk-layout";
import type { Place } from "./places";
import { atArcade, type BreakActivity, type Timer } from "./timers";

interface Doing {
  uid: string;
  timer: Timer;
  activity: BreakActivity;
  /** Which Break they're on (`breakStart`). */
  breakSince?: number;
  place?: Place;
  /** Whether their Place is where they are. */
  where?: { placed: boolean };
  manualAway?: boolean;
}

export type FollowStep = { join: string; at?: BreakActivity } | { joinFocus: string } | { activity: BreakActivity } | { walk: Omit<Place, "at"> } | null;

/** Where they stand on a Break, if they sent themselves there. */
const spotOf = (them: Doing) => (them.activity === "stand" && them.where?.placed ? them.place : undefined);

/** What changes when the followed Member does something new; the next step comes once that one lands. Time added to their Break isn't new. */
export const followKey = (them: Doing, hopSeed: number | string | null) =>
  them.timer.phase === "none" ? "none" : them.timer.phase === "focus" ? `focus|${them.timer.endsAt}` : `break|${them.breakSince}|${them.activity}|${them.activity === "hop" ? hopSeed : ""}`;

/**
 * The next write that makes me do what `them` does: join their Focus, or join their Break and then match its Break Activity,
 * standing beside them if they stand at a Place. Null when I already match. `fresh` is true as I start following them.
 * `joinable` is false for a Break they joined from a host who has since left; like any joined Break, it can't be joined.
 * `news` is true until I've been in step with this Break of theirs: after that my own running Break is kept, since time
 * added to theirs or to mine is for whoever added it.
 */
export function followStep(me: Doing, them: Doing, joinable = true, fresh = false, news = true): FollowStep {
  // Nothing they do moves a running Focus of mine.
  if (me.timer.phase === "focus") return null;
  if (them.timer.phase === "focus") {
    const focusHost = them.timer.joinedFocusOf ?? them.uid;
    return focusHost === me.uid ? null : { joinFocus: focusHost };
  }
  if (them.timer.phase !== "break") return null;
  const host = them.timer.joinedBreakOf ?? them.uid;
  const onBreak = me.timer.phase === "break";
  const sameBreak = onBreak && me.timer.endsAt === them.timer.endsAt;
  // Joining at their game takes one write, so my game screen stays open.
  if (!sameBreak && (news || !onBreak)) return host === me.uid || !joinable ? null : { join: host, ...(atArcade(them.activity) ? { at: them.activity } : {}) };
  // I'm sent to the very point they were, and stand beside them as they got there first. Having that point is matching,
  // and a Place of mine newer than theirs isn't answered, so two who follow each other don't chase each other.
  const spot = spotOf(them);
  if (spot && !me.manualAway && !(me.activity === "stand" && me.place?.scene === spot.scene && me.place.x === spot.x && me.place.y === spot.y)) {
    if (fresh || me.activity !== "stand" || !me.place || me.place.at < spot.at) return { walk: { scene: spot.scene, x: spot.x, y: spot.y } };
  }
  if (me.activity === them.activity) return null;
  // "Stand" alone would bring back a Place I left outside: walk to the Couch side instead.
  if (them.activity === "stand" && !spot && me.place && me.place.scene !== "room") return { walk: { scene: "room", ...standSpot(0) } };
  return { activity: them.activity };
}

/**
 * One Follow. Each new thing the followed Member does (`see`) starts a catch-up, one `step` at a time; what I pick myself
 * after it stands until they change. `step` is null as I catch up, and undefined once there is nothing left to do.
 */
export function follower() {
  let seen: string | null = null;
  let catching = false;
  let fresh = false;
  let spotAt: number | undefined;
  /** The Break of theirs I was last in step with. */
  let had: number | undefined;
  /** When my Focus ends, while I'm in one. */
  let focusEnds: number | undefined;
  return {
    see(them: Doing, hopSeed: number | string | null) {
      // A new spot is news too. It going (they're Away) and the same one coming back are not.
      const key = followKey(them, hopSeed), at = spotOf(them)?.at;
      // No timer isn't news, so their Break started again with more time isn't either.
      if (key === "none") return void (seen ??= key);
      if (key !== seen || (at !== undefined && at !== spotAt)) ((fresh = seen === null), (seen = key), (catching = true));
      spotAt = at ?? spotAt;
    },
    step(me: Doing, them: Doing, joinable = true, now = Date.now()): FollowStep | undefined {
      // What they do waits for my Focus to run out, and is still news then.
      if (me.timer.phase === "focus") return void (focusEnds = me.timer.endsAt);
      // Ending it early is my own pick, so what they're at now doesn't pull me back in.
      if (focusEnds !== undefined && now < focusEnds) catching = false;
      focusEnds = undefined;
      if (!catching) return undefined;
      const step = followStep(me, them, joinable, fresh, them.breakSince !== had);
      if (them.timer.phase === "break" && !(step && "join" in step)) had = them.breakSince;
      catching = !!step;
      return step;
    },
  };
}
