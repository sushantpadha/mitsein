// Which card goes first over the Room: the end of a Focus ahead of everything, then a seat saved for me, then the next
// round; the Break offers where there is no seat; the tour only once none of them is up. Pure; room-screen.ts draws.
import { roundCard, type Rounder, type RoundCard } from "./rounds";
import { seatCards, type Answers, type Seatable } from "./seats";

export interface EndCardPlace {
  /** It holds its place: what else asks for an answer waits behind it. */
  first: boolean;
  /** It is drawn: not over an Inbox card already being read. */
  shown: boolean;
  /** The Inbox card may open, or take in more if it already is. */
  inboxMayOpen: boolean;
  /** An Inbox card held back for it may open now. */
  inboxDue: boolean;
}

/** `pending`: a Focus of mine ended and its card isn't closed (`focus-end.ts`). A game screen over the Room hides it. */
export function endCard(o: { pending: boolean; gameScreen: boolean; inboxOpen: boolean; focusing: boolean }): EndCardPlace {
  const first = o.pending && !o.gameScreen;
  return { first, shown: !o.inboxOpen, inboxMayOpen: o.inboxOpen || !first, inboxDue: !first && !o.focusing };
}

export function offerCards<I extends { host: string }>(o: {
  members: (Seatable & Rounder)[];
  seat: Parameters<typeof seatCards>[0]["seat"];
  following: string | null;
  /** A match or run of mine is on screen, which no saved seat covers. */
  playing: boolean;
  /** A game screen is up. */
  inGame: boolean;
  /** My Character is on its way somewhere I can see. */
  walking: boolean;
  /** Mitsein is in front of me. */
  looking: boolean;
  endFirst: boolean;
  /** What I've answered about saved seats. */
  answers: Answers;
  raw?: Parameters<typeof roundCard>[0]["raw"];
  now: number;
  answeredRounds: string[];
  noEnd: boolean;
  invitations: I[];
}) {
  const seats = seatCards({
    members: o.members,
    seat: o.seat,
    following: o.following,
    playing: o.playing,
    // Unseen, a walk is slow to end and there is nothing to wait for. Behind the end card a new one waits unheard,
    // unless I'm elsewhere and would miss the seat.
    walking: o.walking || (o.endFirst && o.looking),
    answers: o.answers,
  });
  const round: RoundCard | undefined =
    o.endFirst || seats.cards.length
      ? undefined
      : roundCard({ members: o.members, raw: o.raw, now: o.now, answered: o.answeredRounds, following: o.following, playing: o.inGame, noEnd: o.noEnd });
  const breaks = seats.cards.length ? [] : o.invitations.filter((i) => !seats.held.has(i.host));
  return {
    seats: o.endFirst ? [] : seats.cards,
    /** Seat cards I hadn't heard of. */
    fresh: seats.fresh,
    /** What to remember about seats. */
    answers: seats.answers,
    round,
    breaks,
    breaksShown: breaks.length > 0 && !o.endFirst,
  };
}

/** Whether nothing is up that the tour would talk over. */
export const tourCalm = (o: { endFirst: boolean; popup: boolean; sheet: boolean; inGame: boolean; gameScreen: boolean; fishing: boolean }) =>
  !o.endFirst && !o.popup && !o.sheet && !o.inGame && !o.gameScreen && !o.fishing;
