// Plays a pool match for fake people, the way each one's screen would: look at the state, do what is owed. For the
// tests and the sandbox's scenes only; nothing in the app imports it.
import type { RoomClient } from "../room-client";
import type { Store } from "../store";
import { roll, type Aim, type Ball } from "./physics";
import { nextStep, poolView, type Available, type PoolView, type RawPool } from "./play";

export interface Player {
  uid: string;
  client: RoomClient;
  store: Store;
}

export const stateOf = async (p: Player, roomId: string): Promise<RawPool> => (await p.store.get(`pool/${roomId}/state`)) ?? {};

/** What a shooter does about the table. */
export type Choose = (view: PoolView) => Aim;

/** The angle (of 60 round the table, at a fair power) that pots the most, a scratch counting against it. Deterministic. */
export function bestAim(table: Ball[], pw = 70): Aim {
  let best: Aim = { ang: 0, pw };
  let top = -Infinity;
  for (let ang = 0; ang < 3600; ang += 60) {
    const r = roll(table, { ang, pw });
    const score = r.potted.filter((id) => id !== 0).length * 10 - (r.potted.includes(0) ? 1 : 0);
    if (score > top) ((top = score), (best = { ang, pw }));
  }
  return best;
}
/** Red pots what it can; blue creeps the cue ball off the other way and never pots. */
export const redPots: Choose = (v) => (v.up === "red" ? bestAim(v.table) : { ang: 1800, pw: 1 });
/** Blue pots what it can; red never does. */
export const bluePots: Choose = (v) => (v.up === "blue" ? bestAim(v.table) : { ang: 1800, pw: 1 });
/** Nobody pots: every shot creeps off, so only sudden death and the 5-shot rule ever ends a round (it never does). */
export const creeps: Choose = () => ({ ang: 1800, pw: 1 });

/** What one person's screen does about the state now. True if it did anything. */
export async function act(p: Player, roomId: string, available: Available, choose: Choose, now = p.client.now()): Promise<boolean> {
  const s = await stateOf(p, roomId);
  const step = nextStep(s, p.uid, available, now);
  if (step === "skip") return p.client.skipPoolTurn(roomId, s, available, now).then(() => true, () => false);
  if (step === "end" || step === "abandon") return p.client.endPool(roomId, step === "abandon").then(() => true, () => false);
  const view = poolView(s, p.uid);
  if (!view.myShot) return false;
  await p.client.poolShoot(roomId, s, choose(view), available);
  return true;
}

/** Everyone takes turns acting until the match is over (or nobody can do anything). Returns the final state. */
export async function playOut(people: Player[], roomId: string, available: Available, choose: Choose, max = 400): Promise<RawPool> {
  for (let i = 0; i < max; i++) {
    let did = false;
    for (const p of people) did = (await act(p, roomId, available, choose)) || did;
    const s = await stateOf(people[0], roomId);
    if (s.phase === "over") return s;
    if (!did) throw new Error(`stuck: ${JSON.stringify(s)}`);
  }
  throw new Error("never ended");
}
