// The "Working on" line: a short status a Member sets for the Room. Pure.
export const WORKING_ON_MAX = 40;
/** The most characters the Desk sign shows. */
export const SIGN_MAX = 20;

/** The line as stored: trimmed, single-spaced, capped. Null clears it. */
export function cleanWorkingOn(raw: string): string | null {
  const s = raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return s ? [...s].slice(0, WORKING_ON_MAX).join("") : null;
}

/** The line shortened for the Desk sign, with an ellipsis when cut. */
export function signText(line: string, max = SIGN_MAX): string {
  const chars = [...line];
  return chars.length <= max ? line : `${chars.slice(0, max - 1).join("").trimEnd()}…`;
}
