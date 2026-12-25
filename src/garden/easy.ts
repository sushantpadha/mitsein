// Easy catch, kept on this device: a bigger marker and slower fish, for the same fish.
const KEY = "mitsein:easy-catch";
export const easyCatch = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};
export const setEasyCatch = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {}
};

// Whether someone has landed a fish on this device: until then the Pond is at its gentlest for them.
const landedKey = (uid: string) => `mitsein:landed:${uid}`;
export const landedHere = (uid: string) => {
  try {
    return localStorage.getItem(landedKey(uid)) === "1";
  } catch {
    return false;
  }
};
export const setLandedHere = (uid: string) => {
  try {
    localStorage.setItem(landedKey(uid), "1");
  } catch {}
};

/** What the first lost fish says, and where Easy catch is. */
export const EASY_HINT = " Easy catch, under Accessibility in Settings, makes this gentler.";
