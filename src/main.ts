// UI shell: hash routes for the landing page, the join flow and the Room.
//   #/          landing: sign in, my Rooms, create a Room
//   #/home      the home page, signed in or not
//   #/j/<key>   join a Room by share link
//   #/r/<id>    a Room
import "./style.css";
import type { User } from "firebase/auth";
import { toRooms, underRooms } from "./back";
import { client } from "./client";
import { now } from "./clock";
import { h } from "./dom";
import { startFirebase } from "./firebase";
import { homePage, invitePage } from "./home-page";
import { inviteButtons, readHash } from "./invite";
import { RoomError } from "./room-client";
import { openRoom, shareLink, store } from "./room-screen";
import { oneSignIn, signInButton } from "./sign-in";
import { sounds } from "./sounds";
import { lightPhase } from "./lighting";
import { applyLighting } from "./theme";

// The chrome follows the Lighting even off the Room (the Room's scene also applies it each second).
applyLighting(lightPhase(new Date(now())));
setInterval(() => applyLighting(lightPhase(new Date(now()))), 60_000);
if (import.meta.env.DEV) void import("./style-dev").then((m) => m.applyStoredStyle());

const root = document.getElementById("app")!;
// The Garden and the popups load when first needed. One that can't (offline, or replaced by a newer deploy since this
// page opened) won't load until the page does.
addEventListener("vite:preloadError", () => {
  if (document.querySelector(".reload-note")) return;
  document.body.append(h("div", { class: "reload-note frame", role: "alert" }, h("p", {}, "Part of Mitsein didn't load. Check your connection, then reload."), h("button", { class: "btn small", onclick: () => location.reload() }, "Reload")));
});
const LAST_ROOM = "mitsein:lastRoom";
let me: User | null = null;
let firebase: ReturnType<typeof startFirebase>;
let closeRoom: (() => Promise<void>) | null = null;
/** Stops the home page's demo Room when something else is shown. */
let closeHome: (() => void) | null = null;

export const go = (hash: string) => {
  if (location.hash === hash) route();
  else location.hash = hash;
};

function show(...kids: Node[]) {
  closeRoom?.();
  closeRoom = null;
  closeHome?.();
  closeHome = null;
  root.replaceChildren(...kids);
}

async function doSignOut() {
  // Clear presence while still signed in, or the rules reject the cleanup.
  await closeRoom?.();
  closeRoom = null;
  await firebase.signOutNow();
  me = null;
  store.remove(LAST_ROOM);
  leaveForRooms();
}

/** To My Rooms (the home page, once signed out), without leaving the Room behind Back. */
const leaveForRooms = () => (location.hash === "#/" || !location.hash ? route() : toRooms());

function card(...kids: (Node | string)[]) {
  return h("main", { class: "landing" }, h("h1", { class: "logo" }, "Mitsein"), h("div", { class: "frame" }, ...kids));
}

const pressSignIn = oneSignIn(async () => {
  sounds.unlock(); // still inside the sign-in tap, which is what lets audio start
  const user = await firebase.signIn();
  await client.ensureProfile();
  // Signed in only once the profile is saved, so that a failed save leaves the button to try again.
  me = user;
  route();
});

function showHome() {
  const home = homePage(() => (me ? h("button", { class: "btn primary home-cta", onclick: () => go("#/") }, "Go to my Rooms") : signInButton("btn primary home-cta", pressSignIn)));
  show(home.el);
  closeHome = home.stop;
}

/** An invite link, signed out. Signing in leaves the address alone, so the link is still there to join by. */
function showInvite(from: string | null) {
  const page = invitePage(from, signInButton("btn primary home-cta", pressSignIn));
  show(page.el);
  closeHome = page.stop;
}

async function landing() {
  const list = h("ul", { class: "room-list" }, h("li", {}, "Loading…"));
  const name = h("input", { class: "input", placeholder: "Room name", maxLength: 60, "aria-label": "Room name", required: true });
  const shareOut = h("div", {});
  show(
    card(
      h("p", {}, `Signed in as ${me!.displayName ?? me!.email}`),
      h("h2", {}, "Your Rooms"),
      list,
      h("h2", {}, "Create a Room"),
      h(
        "form",
        {
          class: "row",
          onsubmit: async (e: Event) => {
            e.preventDefault();
            const roomName = name.value.trim() || "Our Room";
            const { roomId, joinKey } = await client.createRoom(roomName);
            void showRooms();
            const link = shareLink(joinKey, me!.displayName);
            shareOut.replaceChildren(
              h("p", {}, `${roomName} is ready. Send this link to your friend, and only to them, since anyone with it can join.`),
              inviteButtons(() => link, { shown: true, after: [h("a", { class: "btn small", href: `#/r/${roomId}` }, "Enter Room")] }).el,
            );
          },
        },
        name,
        h("button", { class: "btn primary", type: "submit" }, "Create"),
      ),
      shareOut,
      h("button", { class: "btn quiet", onclick: doSignOut }, "Sign out"),
      h("nav", { class: "row", "aria-label": "Elsewhere" }, h("a", { class: "btn small", href: "#/home" }, "Home page"), h("a", { class: "btn small", href: "changelog.html" }, "How Mitsein grew")),
    ),
  );
  await showRooms();
  async function showRooms() {
    const rooms = await client.listMyRooms();
    list.replaceChildren(
      ...(rooms.length ? rooms.map((r) => h("li", {}, h("a", { class: "btn", href: `#/r/${r.roomId}` }, r.name))) : [h("li", { class: "muted" }, "No Rooms yet.")]),
    );
  }
}

/** Into the Room, leaving no trace of the invite link (or its name) in the address bar or behind the back button. */
const enter = (roomId: string) => location.replace(`#/r/${roomId}`);

async function join(key: string) {
  show(card(h("p", {}, "Joining…")));
  try {
    enter(await client.joinRoom(key));
  } catch (e) {
    if (e instanceof RoomError && e.code === "already-member") return enter(e.roomId!);
    const msg = e instanceof RoomError && e.code === "full" ? "This Room is full." : e instanceof RoomError && e.code === "invalid-link" ? "This link is no longer valid. Ask for a new one." : `Couldn't join: ${e}`;
    show(card(h("p", { role: "alert" }, msg), h("a", { class: "btn", href: "#/" }, "Go to my Rooms")));
  }
}

function room(roomId: string, fromRooms: boolean) {
  underRooms(fromRooms);
  store.set(LAST_ROOM, roomId);
  show();
  closeRoom = openRoom(root, roomId, me!, {
    signOut: doSignOut,
    gone: () => {
      if (store.get(LAST_ROOM) === roomId) store.remove(LAST_ROOM);
      leaveForRooms();
    },
  });
}

/** The address of the page shown last: from My Rooms, it is already under a Room. */
let shown: string | null = null;

async function route() {
  const before = shown;
  shown = location.hash;
  const { kind, id, from } = readHash(location.hash);
  if (location.hash === "#/home") return showHome();
  if (!me) return kind === "j" ? showInvite(from) : showHome();
  if (kind === "j") return join(id);
  if (kind === "r") return room(id, before === "#/");
  const last = store.get(LAST_ROOM);
  if (!location.hash && last) return location.replace(`#/r/${last}`);
  // My Rooms has one address, so that Back to it never opens the last Room again.
  if (!location.hash) history.replaceState(history.state, "", (shown = "#/"));
  return landing();
}

if (import.meta.env.PROD && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

if (import.meta.env.DEV && new URLSearchParams(location.search).has("sandbox")) {
  // The Room screen on the in-memory store: no Firebase, no sign-in (src/sandbox).
  void import("./sandbox/run").then((m) => m.runSandbox(root));
} else if (import.meta.env.DEV && !(await import("./dev").then((m) => m.emulatorsUp(location.hostname)))) {
  show(
    card(
      h("p", {}, "The Firebase emulators aren't running. Start them, then reload:"),
      h("p", {}, h("code", {}, "npm run dev:emu")),
      h("div", { class: "row" }, h("button", { class: "btn primary", onclick: () => location.reload() }, "Reload"), h("a", { class: "btn", href: "?sandbox=new-room" }, "Open the sandbox (no emulators)")),
    ),
  );
} else {
  firebase = startFirebase();
  window.addEventListener("hashchange", route);
  me = await firebase.signedInPerson();
  if (me) await client.ensureProfile();
  route();
}
