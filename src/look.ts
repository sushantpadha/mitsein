// Which look a newcomer is offered first (#123). Pure.
import { baseNames, tints, type BaseName } from "./assets";
import { defaultCharacter, type Character } from "./room-client";

export interface Look {
  character: Character;
  /** The others in the Room, by the animal each one is. */
  others: { name: string; base: string }[];
}
/** The colour each animal starts in, as its picture in the Glossary has it. */
const START: Record<BaseName, string> = { cat: "#f2c48d", dog: "#c98b5a", octopus: "#5fb7e5" };

/** Whether `c` is the look everyone is given, so nothing has been chosen. */
export const isDefault = (c: Character | undefined) =>
  !!c && (Object.keys(defaultCharacter) as (keyof Character)[]).every((k) => (c[k] ?? "") === defaultCharacter[k]);

/** The first animal nobody else is, in its own colour; with all three taken, a cat in a colour that sets it apart. */
export function firstLook(others: { base: string; tint?: string }[]): Character {
  const base = baseNames.find((b) => !others.some((x) => x.base === b));
  if (base) return { ...defaultCharacter, base, tint: START[base] };
  return { ...defaultCharacter, tint: tints.find((t) => !others.some((x) => x.tint === t)) ?? defaultCharacter.tint };
}
