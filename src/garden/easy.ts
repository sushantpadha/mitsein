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
