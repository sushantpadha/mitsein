// Unread cue while the tab is unfocused: a count in the title and on the
// favicon, plus a system notification when allowed. Cleared on focus.
// The permission is only ever requested from the Me tab button.
let unread = 0;
/** Windows showing Mitsein: the tab, plus the Pop out window while open. */
const windows = new Set<Window>([window]);
const looking = () => [...windows].some((w) => w.document.hasFocus());

function show(text: string) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const opts = { body: text, tag: "mitsein", silent: true };
  // Chrome on Android throws on `new Notification`; it only allows them
  // through the service worker, which is registered in production builds.
  const sw = navigator.serviceWorker;
  (sw ? sw.getRegistration() : Promise.resolve(undefined))
    .then((reg) => {
      if (reg) return reg.showNotification("Mitsein", opts);
      new Notification("Mitsein", opts);
    })
    .catch(() => {});
}
let baseTitle = document.title;
const favicon = () => document.querySelector<HTMLLinkElement>('link[rel="icon"]');
const plainIcon = favicon()?.href ?? "data:,";

function badge(n: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" rx="3" fill="#e5484d"/><text x="8" y="12.5" font-size="11" font-family="monospace" font-weight="bold" text-anchor="middle" fill="#fff">${n > 9 ? "9+" : n}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function paint() {
  // The Pop out window too.
  for (const w of windows) w.document.title = unread ? `(${unread}) ${baseTitle}` : baseTitle;
  const link = favicon();
  if (link) link.href = unread ? badge(unread) : plainIcon;
}

export const notifier = {
  looking,
  setTitle(title: string) {
    baseTitle = title;
    paint();
  },
  /** Something reached me. Cues only if the tab isn't focused; `system: false` keeps it to the count. */
  notify(text: string, system = true) {
    if (looking()) return;
    unread++;
    paint();
    if (system) show(text);
  },
  /** News of my own: a system notification if I'm elsewhere, and nothing added to the count. */
  system(text: string) {
    if (!looking()) show(text);
  },
  supported: () => "Notification" in window,
  permission: () => ("Notification" in window ? Notification.permission : "denied"),
  request: () => Notification.requestPermission(),
  /** Also treat focus in `w` (the Pop out window) as looking at Mitsein. */
  watch(w: Window) {
    windows.add(w);
    w.addEventListener("focus", clear);
    w.addEventListener("pagehide", () => windows.delete(w));
  },
};

function clear() {
  unread = 0;
  paint();
}
addEventListener("focus", clear);
