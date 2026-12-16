// Follow: I copy the Member I follow: their Focus, their Break and what they do on it. Pure, so it can be tested.
import type { BreakActivity, Timer } from "./timers";

interface Doing {
  uid: string;
  timer: Timer;
  activity: BreakActivity;
}

export type FollowStep = { join: string } | { joinFocus: string } | { activity: BreakActivity } | null;

/** What changes when the followed Member does something new; the next step comes once that one lands. */
export const followKey = (them: Doing, hopSeed: number | null) =>
  them.timer.phase === "none" ? "none" : them.timer.phase === "focus" ? `focus|${them.timer.endsAt}` : `break|${them.timer.endsAt}|${them.activity}|${them.activity === "hop" ? hopSeed : ""}`;

/**
 * The next write that makes me do what `them` does: join their Focus, or join their Break and then match its Break Activity. Null when I already match.
 * `joinable` is false for a Break they joined from a host who has since left; like any joined Break, it can't be joined.
 */
export function followStep(me: Doing, them: Doing, joinable = true): FollowStep {
  if (them.timer.phase === "focus") {
    const focusHost = them.timer.joinedFocusOf ?? them.uid;
    const sameFocus = me.timer.phase === "focus" && me.timer.endsAt === them.timer.endsAt;
    return sameFocus || focusHost === me.uid ? null : { joinFocus: focusHost };
  }
  if (them.timer.phase !== "break") return null;
  const host = them.timer.joinedBreakOf ?? them.uid;
  const sameBreak = me.timer.phase === "break" && me.timer.endsAt === them.timer.endsAt;
  if (!sameBreak) return host === me.uid || !joinable ? null : { join: host };
  return me.activity === them.activity ? null : { activity: them.activity };
}
