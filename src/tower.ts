// The Tower: pure rules for pulling blocks and whether it falls. Layers are a
// string, bottom first, one digit per layer: a bitmask of its blocks
// (4 left, 2 middle, 1 right), so "7" is a full layer.
export { FRESH_TOWER } from "./room-client";

const BIT = [4, 2, 1] as const;
export type Zone = "green" | "amber" | "red";

/** Risk added by the pulled layer's shape afterwards, by its new bitmask. Tunable. */
export const SHAPE_RISK: Record<number, number> = { 2: 0.04, 4: 0.5, 1: 0.5, 5: 0.01, 6: 0.03, 3: 0.03 };
/** Base risk of any pull, per other wobbly (single side block) layer, and per layer above 18. Tunable. */
export const RISK = { base: 0.01, wobblyLayer: 0.02, perLayerAbove18: 0.006, max: 0.95 };
/** How the steady-hand meter scales the risk. Tunable. */
export const ZONE_FACTOR: Record<Zone, number> = { green: 0.4, amber: 1, red: 2.2 };

export const height = (layers: string) => layers.length;
const mask = (layers: string, i: number) => Number(layers[i]);
export const hasBlock = (layers: string, layer: number, slot: number) => (mask(layers, layer) & BIT[slot]) !== 0;
const bits = (m: number) => (m & 4 ? 1 : 0) + (m & 2 ? 1 : 0) + (m & 1 ? 1 : 0);
const wobbly = (m: number) => m === 4 || m === 1;

/** A block may come out if it's there, its layer keeps at least one block, and it's below the top two layers. */
export function canPull(layers: string, layer: number, slot: number): boolean {
  if (layer < 0 || layer >= layers.length - 2 || slot < 0 || slot > 2) return false;
  return hasBlock(layers, layer, slot) && bits(mask(layers, layer)) > 1;
}

/** The chance this pull topples the Tower, before the steady-hand meter. */
export function pullRisk(layers: string, layer: number, slot: number): number {
  const after = mask(layers, layer) & ~BIT[slot];
  let r = RISK.base + (SHAPE_RISK[after] ?? 0);
  for (let i = 0; i < layers.length - 2; i++) if (i !== layer && wobbly(mask(layers, i))) r += RISK.wobblyLayer;
  r += Math.max(0, layers.length - 18) * RISK.perLayerAbove18;
  return Math.min(RISK.max, Math.max(0, r));
}

export const finalRisk = (risk: number, zone: Zone) => Math.min(RISK.max, risk * ZONE_FACTOR[zone]);

/** How much each layer above 18 takes off the green zone's half-width, and the narrowest it gets. Tunable. */
export const GREEN = { perLayerAbove18: 0.012, min: 0.03 };
/** How much wider the green zone is on Easy mode. Tunable. */
export const EASY_GREEN = 1.5;
/** The green zone's half-width as a fraction of the meter: narrower as the pull gets riskier, and as the Tower gets taller. */
export const greenHalf = (risk: number, layers: number, easy = false) =>
  Math.max(GREEN.min, Math.max(0.05, 0.16 - risk * 0.2) - Math.max(0, layers - 18) * GREEN.perLayerAbove18) * (easy ? EASY_GREEN : 1);
/** The amber zone's half-width; outside it is red. */
export const amberHalf = (risk: number, layers: number, easy = false) => Math.max(greenHalf(risk, layers, easy) + 0.08, 0.36 - risk * 0.2);
/** Where on the meter (0..1, centre 0.5) the marker stopped. */
export function zoneAt(pos: number, risk: number, layers: number, easy = false): Zone {
  const d = Math.abs(pos - 0.5);
  return d <= greenHalf(risk, layers, easy) ? "green" : d <= amberHalf(risk, layers, easy) ? "amber" : "red";
}
/** One sweep across the meter, in ms: quicker on a taller Tower. */
export const sweepMs = (layers: string) => Math.max(450, 1100 - Math.max(0, layers.length - 18) * 40);

/** Puts one block on top: finishes the top layer left to right, or starts a new one. */
export function stack(layers: string): string {
  const top = mask(layers, layers.length - 1);
  if (top === 7) return layers + "4";
  return layers.slice(0, -1) + String(top === 4 ? 6 : 7);
}

/** Pulls a block with a random `roll` (0..1). It falls when the roll is under the risk. */
export function pull(layers: string, layer: number, slot: number, roll: number, zone: Zone): { layers: string; fell: boolean; risk: number } {
  if (!canPull(layers, layer, slot)) throw new Error("can't pull that block");
  const risk = finalRisk(pullRisk(layers, layer, slot), zone);
  const pulled = layers.slice(0, layer) + String(mask(layers, layer) & ~BIT[slot]) + layers.slice(layer + 1);
  return { layers: stack(pulled), fell: roll < risk, risk };
}

/** Whose pull is next: nobody's in particular alone; with another Tower player, not whoever pulled last. */
export const myTurn = (lastBy: string | undefined, me: string, othersPlaying: boolean) => !othersPlaying || lastBy !== me;
