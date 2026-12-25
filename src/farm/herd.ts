// Where each animal is right now, worked out from the clock and where the Members stand, so every screen shows the same
// and nothing is stored. Pure.
import { hash } from "../calendar";
import { animals, species, type Animal, type AnimalId } from "../content/animals";
import { standable } from "../paths";
import { overlaps } from "../places";
import type { MemberView } from "../view-model";
import { BOND_DAYS, type Bonds } from "./bond";
import { farmFloor, STANDS } from "./layout";

type Pt = { x: number; y: number };
export interface Herded {
  /** Its feet, in scene px. */
  at: Pt;
  face: "left" | "right";
  /** Ambling about, rather than standing. */
  moving: boolean;
  /** The Member it has come over to. */
  with?: string;
}

/** It picks a new spot near home this often, ambles there at `PACE` px a second, then stands. */
const STROLL_MS = 9000;
const PACE = 7;
/** A Member with their feet this close to its home has walked up to it. */
export const COME = 30;

/** Where it stands at the end of stroll `n`: a little way from home, never through a wall. */
function stop(roomId: string, a: Animal, n: number): Pt {
  const { home, roam } = STANDS[a.id];
  const roll = (axis: string) => hash(`${roomId} ${a.id} ${axis} ${n}`) * 2 - 1;
  return { x: Math.round(home.x + roll("x") * roam[0]), y: Math.round(home.y + roll("y") * roam[1]) };
}

function stroll(roomId: string, a: Animal, now: number): Herded {
  // Each on its own beat, so they don't all set off at once.
  const t = now + hash(`${roomId} ${a.id}`) * STROLL_MS, n = Math.floor(t / STROLL_MS);
  const from = stop(roomId, a, n - 1), to = stop(roomId, a, n);
  const done = Math.min(1, ((t - n * STROLL_MS) / 1000) * (PACE / Math.max(1, Math.hypot(to.x - from.x, to.y - from.y))));
  const mix = (p: number, q: number) => Math.round(p + (q - p) * done);
  return { at: { x: mix(from.x, to.x), y: mix(from.y, to.y) }, face: to.x < from.x ? "left" : "right", moving: done < 1 };
}

const feet = (m: MemberView): Pt => ({ x: m.where.at.x + 8, y: m.where.at.y + 15 });

/**
 * Every animal, in the table's order. One that a Member has walked up to stands beside them, on its home's side if it can;
 * after those, one that remembers a Member (`bonds`) follows them wherever in the Farm they stand, if there is room.
 */
export function herd(roomId: string, members: MemberView[], now: number, bonds: Bonds = {}): Record<AnimalId, Herded> {
  const here = members.filter((m) => m.where.scene === "farm"), floor = farmFloor();
  const near = animals
    .flatMap((a) => here.map((m) => ({ a, m, far: Math.hypot(feet(m).x - STANDS[a.id].home.x, feet(m).y - STANDS[a.id].home.y) })))
    .filter(({ far }) => far <= COME)
    .sort((p, q) => p.far - q.far || (p.m.uid < q.m.uid ? -1 : 1));
  const days = (a: Animal, m: MemberView) => bonds[m.uid]?.[a.id]?.days ?? 0;
  const following = animals
    .flatMap((a) => here.map((m) => ({ a, m })))
    .filter(({ a, m }) => days(a, m) >= BOND_DAYS)
    .sort((p, q) => days(q.a, q.m) - days(p.a, p.m) || (p.m.uid < q.m.uid ? -1 : 1));
  const out = {} as Record<AnimalId, Herded>;
  const beside: { at: Pt; w: number }[] = [];
  for (const { a, m } of [...near, ...following]) {
    if (out[a.id]) continue;
    const w = species[a.species].size[0], p = feet(m);
    const side = STANDS[a.id].home.x < p.x ? -1 : 1;
    for (const s of [side, -side]) {
      const at = { x: p.x + s * (7 + Math.ceil(w / 2)), y: p.y };
      const clear =
        at.x > w / 2 && at.x < 176 - w / 2 &&
        standable(floor, { x: at.x - 8, y: at.y - 15 }) &&
        !here.some((o) => o !== m && overlaps(o.where.at, { x: at.x - 8, y: at.y - 15 })) &&
        !beside.some((b) => Math.abs(b.at.x - at.x) < (b.w + w) / 2 && Math.abs(b.at.y - at.y) < 8);
      if (!clear) continue;
      beside.push({ at, w });
      out[a.id] = { at, face: s > 0 ? "left" : "right", moving: false, with: m.uid };
      break;
    }
  }
  for (const a of animals) out[a.id] ??= stroll(roomId, a, now);
  return out;
}
