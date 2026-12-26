// Easy mode (Accessibility), kept on this device: each game that has an easy value uses it for me only,
// beside its own tuning numbers. The key keeps its old name so it stays on for whoever turned it on.
const KEY = "mitsein:easy-catch";
export const easyMode = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};
export const setEasyMode = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {}
};

/** What the first lost fish says, and where Easy mode is. */
export const EASY_HINT = " Easy mode, under Accessibility in Settings, makes this gentler.";
