// Plays a Football match for fake people, the way each one's screen would: look at the state, do what is owed. For the
// tests and the sandbox's scenes only; nothing in the app imports it.
import type { RoomClient } from "../room-client";
import type { Store } from "../store";
import type { Team } from "../team-match";
import { aimToward, BALL, PLAYERS, TUNING, type Aim, type Body } from "./physics";
import { flickView, makeShot, nextStep, shotsOf, standingOf, turnAfter, type Available, type RawFlick } from "./play";

export interface Player {
  uid: string;
  client: RoomClient;
  store: Store;
}

export const stateOf = async (p: Player, roomId: string): Promise<RawFlick> => (await p.store.get(`flick/${roomId}/state`)) ?? {};

/** What a player does: which of their players to flick, and how. */
export interface Plan {
  pid: number;
  aim: Aim;
}
export type Choose = (state: RawFlick, me: string) => Plan;

/** A small fixed pseudo-random sequence from a seed, so a simulated match is the same every run. */
export function lcg(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());

/** How a player does it: the aim is off by `ang` tenths of a degree and the strength by `pw`, each a standard deviation. */
export interface Skill {
  ang: number;
  pw: number;
  seed: number;
}

/**
 * A simple player: flick the player nearest the ball at the spot behind the ball that sends it toward the other team's
 * goal, never looking ahead, then be a little wrong on purpose. Deterministic for a seed.
 */
export function simplePlan(s: RawFlick, me: string, skill: Skill): Plan {
  const st = standingOf(s);
  const team = s.teams![me];
  const ball = st.table.find((b) => b.id === BALL)!;
  const goalX = team === "red" ? TUNING.pitch.w : 0;
  const to = { x: goalX, y: TUNING.pitch.h / 2 };
  const gap = TUNING.player.r + TUNING.ball.r;
  const len = Math.hypot(to.x - ball.x, to.y - ball.y) || 1;
  const ghost = { x: ball.x - ((to.x - ball.x) / len) * gap, y: ball.y - ((to.y - ball.y) / len) * gap };
  const mine: Body[] = st.table.filter((b) => PLAYERS[team].includes(b.id));
  const nearest = [...mine].sort((a, b) => Math.hypot(a.x - ghost.x, a.y - ghost.y) - Math.hypot(b.x - ghost.x, b.y - ghost.y))[0];
  const d = Math.hypot(ghost.x - nearest.x, ghost.y - nearest.y);
  const r = lcg(skill.seed + st.outcomes.length * 7919);
  const ang = aimToward(nearest, d > 4 ? ghost : ball) ?? 0;
  const pw = Math.min(100, Math.max(20, 38 + 0.28 * d + 0.12 * len));
  return {
    pid: nearest.id,
    aim: { ang: (((Math.round(ang + gauss(r) * skill.ang) % 3600) + 3600) % 3600), pw: Math.min(100, Math.max(1, Math.round(pw + gauss(r) * skill.pw))) },
  };
}
export const wobbly = (skill: Skill): Choose => (s, me) => simplePlan(s, me, skill);
/** Both teams play the same careful way. */
export const bothPlay: Choose = (s, me) => simplePlan(s, me, { ang: 60, pw: 8, seed: 11 + shotsOf(s).length });
/** Red plays properly (a little off); Blue pushes a player gently at nothing. */
export const idle: Choose = (s, me) => ({ pid: PLAYERS[s.teams![me]][0], aim: { ang: s.teams![me] === "red" ? 1800 : 1800, pw: 1 } });
export const redScores: Choose = (s, me) => (s.teams?.[me] === "red" ? simplePlan(s, me, { ang: 25, pw: 5, seed: 3 }) : idle(s, me));
export const blueScores: Choose = (s, me) => (s.teams?.[me] === "blue" ? simplePlan(s, me, { ang: 25, pw: 5, seed: 5 }) : idle(s, me));

/** What one person's screen does about the state now. True if it did anything. */
export async function act(p: Player, roomId: string, available: Available, choose: Choose, now = p.client.now()): Promise<boolean> {
  const s = await stateOf(p, roomId);
  const step = nextStep(s, p.uid, available, now);
  if (step === "skip") return p.client.skipFlickTurn(roomId, s, available, now).then(() => true, () => false);
  if (step === "end" || step === "abandon") return p.client.endFlick(roomId, step === "abandon").then(() => true, () => false);
  if (!flickView(s, p.uid).myShot) return false;
  const plan = choose(s, p.uid);
  await p.client.flickShoot(roomId, s, plan.pid, plan.aim, available);
  return true;
}

/** Everyone takes turns acting until the match is over (or nobody can do anything). Returns the final state. */
export async function playOut(people: Player[], roomId: string, available: Available, choose: Choose, max = 600): Promise<RawFlick> {
  for (let i = 0; i < max; i++) {
    let did = false;
    for (const p of people) did = (await act(p, roomId, available, choose)) || did;
    const s = await stateOf(people[0], roomId);
    if (s.phase === "over") return s;
    if (!did) throw new Error(`stuck: ${JSON.stringify(s)}`);
  }
  throw new Error("never ended");
}

/** A whole match with no database: the same rules and turns, flick by flick. Returns the log and who won (null if called off at the cap). */
export function simulate(teams: Record<string, Team>, choose: Choose): { state: RawFlick; winner: Team | null; flicks: number } {
  let s: RawFlick = { phase: "play", teams, shots: [] };
  for (let k = 0; k < TUNING.maxFlicks; k++) {
    const up = turnAfter(s, () => true);
    if (!up) break;
    const plan = choose(s, up.kicker);
    const { shot } = makeShot(s, up.kicker, plan.pid, plan.aim);
    s = { ...s, shots: [...shotsOf(s).map(({ k: _, ...x }) => x), shot] };
    const { winner } = standingOf(s);
    if (winner) return { state: s, winner, flicks: k + 1 };
  }
  return { state: s, winner: null, flicks: shotsOf(s).length };
}

/** Everyone takes turns until `done` says the match looks as wanted (or it ends first). */
export async function playUntil(people: Player[], roomId: string, available: Available, choose: Choose, done: (st: ReturnType<typeof standingOf>) => boolean, max = 300): Promise<RawFlick> {
  for (let i = 0; i < max; i++) {
    const s = await stateOf(people[0], roomId);
    if (s.phase === "over" || done(standingOf(s))) return s;
    let did = false;
    for (const p of people) if (!did) did = await act(p, roomId, available, choose);
    if (!did) throw new Error("stuck");
  }
  throw new Error("never got there");
}
