// What two or more on the Couch do together. One pick for the whole Couch, which any of them can change, like the Radio.
// Stored at `rooms/$room/cuddle`. Pure.
import type { MemberView } from "./view-model";

export const cuddles = { hands: "Hold hands", lean: "Lean in", blanket: "Share a blanket" } as const;
export type CuddleKind = keyof typeof cuddles;
export interface RawCuddle {
  kind: CuddleKind;
  by: string;
  at: number;
}

/** Who is sitting on the Couch, left to right. */
export const onCouch = (members: readonly MemberView[]) =>
  members.filter((m) => m.where.scene === "room" && m.where.pose === "couch").sort((a, b) => a.where.at.x - b.where.at.x);

/** Whether a stored pick has outlived its sitting. Any screen seeing this removes it, so it can't come back. */
export const cuddleOver = (raw: RawCuddle | undefined, members: readonly MemberView[]) => !!raw && onCouch(members).length < 2;

/** The pick in force: it takes two who were on this Break when it was made, so an old one never comes back. */
export function cuddleOn(raw: RawCuddle | undefined, members: readonly MemberView[]): CuddleKind | null {
  if (!raw || !Object.hasOwn(cuddles, raw.kind)) return null;
  return onCouch(members).filter((m) => m.breakSince !== undefined && raw.at >= m.breakSince).length >= 2 ? raw.kind : null;
}
