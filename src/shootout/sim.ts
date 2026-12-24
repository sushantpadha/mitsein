// Plays a shootout for fake people, the way each one's screen would: look at the state, do what is owed. For the tests
// and the sandbox's scenes only; nothing in the app imports it.
import type { RoomClient } from "../room-client";
import type { Store } from "../store";
import type { Cell, Kick } from "./kick";
import { nextStep, shootoutView, type Available, type RawShootout, type ShootoutView } from "./play";

export interface Player {
  uid: string;
  client: RoomClient;
  store: Store;
}

export const stateOf = async (p: Player, roomId: string): Promise<RawShootout> => (await p.store.get(`shootout/${roomId}/state`)) ?? {};

/** A pick for a kick or a dive. */
export type Choose = (owe: "kick" | "dive", view: ShootoutView) => Cell & { power?: number };

/** Red always scores, blue never does: a goal into the low left corner, a dive to the wrong or the right cell. */
export const redScores: Choose = (owe, view) => (owe === "kick" ? { col: 0, row: 0, power: 60 } : view.up === "red" ? { col: 2, row: 1 } : { col: 0, row: 0 });
/** Blue always scores, red never does. */
export const blueScores: Choose = (owe, view) => (owe === "kick" ? { col: 0, row: 0, power: 60 } : view.up === "blue" ? { col: 2, row: 1 } : { col: 0, row: 0 });

/** What one person's screen does about the state now. True if it did anything. */
export async function act(p: Player, roomId: string, available: Available, choose: Choose, now = p.client.now()): Promise<boolean> {
  const s = await stateOf(p, roomId);
  const step = nextStep(s, p.uid, available, now);
  if (step === "settle") return p.client.settleShootout(roomId, s, available).catch(() => false);
  if (step === "skip") return p.client.skipShootoutTurn(roomId, s, available, now).then(() => true, () => false);
  if (step === "end" || step === "abandon") return p.client.endShootout(roomId, step === "abandon").then(() => true, () => false);
  const view = shootoutView(s, p.uid);
  if (!view.owe || !view.turn) return false;
  const c = choose(view.owe, view);
  await (view.owe === "kick" ? p.client.shootoutKick(roomId, view.turn, { col: c.col, row: c.row, power: c.power ?? 60 } satisfies Kick) : p.client.shootoutDive(roomId, view.turn, c));
  return true;
}

/** Everyone takes turns acting until the match is over (or nobody can do anything). Returns the final state. */
export async function playOut(people: Player[], roomId: string, available: Available, choose: Choose, max = 400): Promise<RawShootout> {
  for (let i = 0; i < max; i++) {
    let did = false;
    for (const p of people) did = (await act(p, roomId, available, choose)) || did;
    const s = await stateOf(people[0], roomId);
    if (s.phase === "over") return s;
    if (!did) throw new Error(`stuck: ${JSON.stringify(s)}`);
  }
  throw new Error("never ended");
}
