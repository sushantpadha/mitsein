// The saved seat's card (#117) and what its buttons write. `seats.ts` decides; this draws and sends.
import { h } from "./dom";
import { pairId, type RawChat, type RoomClient } from "./room-client";
import { breaksToJoin, NOT_NOW, saidNotNow, type SeatCard } from "./seats";
import { chatMessages, type MemberView } from "./view-model";

/** A card takes no tap this long after it is drawn, so a double tap can't answer the one that comes up under it. */
export const TAP_GUARD_MS = 500;

export function seatCardsView(o: { sit(card: SeatCard): void; no(card: SeatCard): void }) {
  const el = h("div", { class: "seat-cards", role: "group", "aria-label": "Game invitations" });
  el.hidden = true;
  let key = "[]";
  let drawnAt = 0;
  const button = (cls: string, label: string, f: () => void) => h("button", { class: cls, type: "button", onclick: () => performance.now() - drawnAt >= TAP_GUARD_MS && f() }, label);
  return {
    el,
    update(cards: SeatCard[]) {
      el.hidden = !cards.length;
      const next = JSON.stringify(cards);
      if (next === key) return;
      key = next;
      drawnAt = performance.now();
      el.replaceChildren(
        ...cards.map((card) => h("div", { class: "seat-card frame" }, h("p", {}, card.text), h("div", { class: "seat-card-row" }, button("btn primary", "Sit down", () => o.sit(card)), button("btn", "Not now", () => o.no(card))))),
      );
    },
  };
}

/** The Pair Chat line for "Not now", unless another device of mine has said it for this `sitting`. */
export async function sayNotNow(client: Pick<RoomClient, "watchChat" | "sendChat">, roomId: string, me: string, to: string, sitting: string[]) {
  const id = pairId(me, to);
  const chat = await new Promise<RawChat | null>((done) => {
    const stop = client.watchChat(roomId, id, (c) => (done(c), queueMicrotask(() => stop())), () => done(null));
  });
  if (!saidNotNow(chatMessages(chat), me, sitting)) await client.sendChat(roomId, id, NOT_NOW);
}

/** "Sit down" with no timer: join the Break of someone on the card, else start my own, at its game either way. */
export async function takeBreak(client: Pick<RoomClient, "joinBreak" | "startBreak">, roomId: string, members: MemberView[], card: SeatCard) {
  for (const host of breaksToJoin(members, card)) {
    try {
      return await client.joinBreak(roomId, host, card.game);
    } catch {}
  }
  // Nothing to join (too little left, their host has gone, or the match outlasted it): a Break of my own.
  await client.startBreak(roomId, card.game);
}
