// "Longer aim line" in Pool, kept on this device.
const KEY = "mitsein:long-aim";
let on: boolean | undefined;
export const longAim = () => {
  try {
    return (on ??= localStorage.getItem(KEY) === "1");
  } catch {
    return (on = false);
  }
};
export const setLongAim = (next: boolean) => {
  on = next;
  try {
    localStorage.setItem(KEY, next ? "1" : "0");
  } catch {}
};
