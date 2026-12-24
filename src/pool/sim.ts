// Plays a pool match for fake people, the way each one's screen would: look at the state, do what is owed. For the
// tests and the sandbox's scenes only; nothing in the app imports it.
import type { RoomClient } from "../room-client";
import type { Store } from "../store";
import { groupOf, placeCue, POCKETS, TUNING, type Aim, type Ball } from "./physics";
import { makeShot, nextStep, outcomesOf, poolView, shotsOf, standingOf, turnAfter, withShot, type Available, type RawPool } from "./play";

export interface Player {
  uid: string;
  client: RoomClient;
  store: Store;
}

export const stateOf = async (p: Player, roomId: string): Promise<RawPool> => (await p.store.get(`pool/${roomId}/state`)) ?? {};

/** What a shooter does: the aim, and where the white ball goes when it is in hand. */
export interface Plan {
  aim: Aim;
  cue?: { x: number; y: number };
}
export type Choose = (state: RawPool, me: string) => Plan;

/** A small fixed pseudo-random sequence from a seed, so a simulated match is the same every run. */
export function lcg(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());

/** How a player does it: the aim is off by `ang` tenths of a degree and the power by `pw`, each a standard deviation. */
export interface Skill {
  ang: number;
  pw: number;
  seed: number;
}

/**
 * The shot a player tries: for each ball of theirs and each pocket, the line that would pot it (a ghost ball's position),
 * the best of them rolled out to see what it comes to, then a little wrong on purpose. Deterministic for a seed.
 */
export function bestPlan(s: RawPool, me: string, skill: Skill): Plan {
  const st = standingOf(s);
  const team = s.teams![me];
  const cueTo = st.inHand ? placeCue(st.table, { ...TUNING.cue }) ?? undefined : undefined;
  const table: Ball[] = cueTo ? st.table.map((b) => (b.id === 0 ? { id: 0, ...cueTo } : b)) : st.table;
  const cue = table.find((b) => b.id === 0)!;
  const mine = st.groups[team];
  const left = (g: NonNullable<ReturnType<typeof groupOf>>) => table.filter((b) => groupOf(b.id) === g).map((b) => b.id);
  const targets = mine ? (left(mine).length ? left(mine) : [8]) : table.filter((b) => b.id !== 0 && b.id !== 8).map((b) => b.id);
  const R = TUNING.ball;
  const tries: { ang: number; pw: number }[] = [];
  const toTenths = (dx: number, dy: number) => Math.round((((Math.atan2(dy, dx) / (2 * Math.PI)) % 1) + 1) % 1 * 3600) % 3600;
  for (const id of targets.length ? targets : [8]) {
    const t = table.find((b) => b.id === id);
    if (!t) continue;
    for (const p of POCKETS) {
      const dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy) || 1;
      const gx = t.x - (dx / d) * 2 * R, gy = t.y - (dy / d) * 2 * R;
      const cx = gx - cue.x, cy = gy - cue.y, cd = Math.hypot(cx, cy) || 1;
      if ((cx * dx + cy * dy) / (cd * d) < 0.2) continue;
      tries.push({ ang: toTenths(cx, cy), pw: Math.round(Math.min(95, Math.max(35, 30 + 0.3 * (cd + d)))) });
    }
  }
  if (!tries.length) for (let ang = 0; ang < 3600; ang += 300) tries.push({ ang, pw: 60 });
  let best = tries[0], top = -Infinity;
  for (const aim of tries) {
    const { shot } = makeShot(s, me, aim, cueTo);
    const o = outcomesOf(withShot(s, shot)).at(-1)!;
    const score = (o.winner === team ? 1000 : o.winner ? -1000 : 0) + (o.foul ? -50 : 0) + (o.again ? 20 + 5 * o.potted.length : 0) + (o.foul ? 0 : 1);
    if (score > top) ((top = score), (best = aim));
  }
  const r = lcg(skill.seed + st.outcomes.length * 7919);
  const aim: Aim = { ang: (((Math.round(best.ang + gauss(r) * skill.ang) % 3600) + 3600) % 3600), pw: Math.min(100, Math.max(1, Math.round(best.pw + gauss(r) * skill.pw))) };
  return { aim, ...(cueTo ? { cue: cueTo } : {}) };
}
/** Everything a careful player does, with some wobble. */
export const wobbly = (skill: Skill): Choose => (s, me) => bestPlan(s, me, skill);
/** A creeping shot at nothing: it hits no ball, so it is a foul every time. */
export const creeps: Choose = (s) => ({ aim: { ang: 1800, pw: 1 }, ...(standingOf(s).inHand ? { cue: { ...TUNING.cue } } : {}) });
/** Red plays properly (a little off); blue creeps and fouls. */
/** Both teams play the same careful way. */
export const bothPlay: Choose = (s, me) => bestPlan(s, me, { ang: 12, pw: 8, seed: 11 + shotsOf(s).length });
export const redPots: Choose = (s, me) => (s.teams?.[me] === "red" ? bestPlan(s, me, { ang: 12, pw: 8, seed: 3 }) : creeps(s, me));
export const bluePots: Choose = (s, me) => (s.teams?.[me] === "blue" ? bestPlan(s, me, { ang: 12, pw: 8, seed: 5 }) : creeps(s, me));

/** What one person's screen does about the state now. True if it did anything. */
export async function act(p: Player, roomId: string, available: Available, choose: Choose, now = p.client.now()): Promise<boolean> {
  const s = await stateOf(p, roomId);
  const step = nextStep(s, p.uid, available, now);
  if (step === "skip") return p.client.skipPoolTurn(roomId, s, available, now).then(() => true, () => false);
  if (step === "end" || step === "abandon") return p.client.endPool(roomId, step === "abandon").then(() => true, () => false);
  const view = poolView(s, p.uid);
  if (!view.myShot) return false;
  const plan = choose(s, p.uid);
  await p.client.poolShoot(roomId, s, plan.aim, available, plan.cue);
  return true;
}

/** Everyone takes turns acting until the match is over (or nobody can do anything). Returns the final state. */
export async function playOut(people: Player[], roomId: string, available: Available, choose: Choose, max = 600): Promise<RawPool> {
  for (let i = 0; i < max; i++) {
    let did = false;
    for (const p of people) did = (await act(p, roomId, available, choose)) || did;
    const s = await stateOf(people[0], roomId);
    if (s.phase === "over") return s;
    if (!did) throw new Error(`stuck: ${JSON.stringify(s)}`);
  }
  throw new Error("never ended");
}

/** A whole match with no database: the same rules and turns, shot by shot. Returns the log and who won (null if called off at the shot cap). */
export function simulate(teams: Record<string, "red" | "blue">, choose: Choose): { state: RawPool; winner: "red" | "blue" | null; shots: number } {
  let s: RawPool = { phase: "play", teams, shots: [] };
  for (let k = 0; k < TUNING.maxShots; k++) {
    const up = turnAfter(s, () => true);
    if (!up) break;
    const plan = choose(s, up.kicker);
    const { shot } = makeShot(s, up.kicker, plan.aim, plan.cue);
    s = withShot(s, shot);
    const { winner } = standingOf(s);
    if (winner) return { state: s, winner, shots: k + 1 };
  }
  return { state: s, winner: null, shots: shotsOf(s).length };
}

/** Everyone takes turns until `done` says the table looks as wanted (or the match ends first). */
export async function playUntil(people: Player[], roomId: string, available: Available, choose: Choose, done: (st: ReturnType<typeof standingOf>, shots: number) => boolean, max = 300): Promise<RawPool> {
  for (let i = 0; i < max; i++) {
    const s = await stateOf(people[0], roomId);
    if (s.phase === "over" || done(standingOf(s), shotsOf(s).length)) return s;
    let did = false;
    for (const p of people) if (!did) did = await act(p, roomId, available, choose);
    if (!did) throw new Error("stuck");
  }
  throw new Error("never got there");
}
