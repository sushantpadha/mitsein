// `?sandbox=<scene>`: the real Room screen on the in-memory store. Dev server only, imported behind
// `import.meta.env.DEV`. `?sandbox` lists the scenes. The bar (⚒ in the header) switches person and moves the clock.
import type { User } from "firebase/auth";
import { useClient } from "../client";
import { clock } from "../clock";
import { h } from "../dom";
import { setHopSeen } from "../hop/brief";
import { setGlow } from "../things-look";
import { tourDev } from "../tour";
import { openRoom } from "../room-screen";
import { pageChecks } from "./checks";
import { openScene, SANDBOX_MARKER, scenes, type Name, type Scene, type Stage } from "./scenes";

const MIN = 60_000;
const edit = () => (new URLSearchParams(location.search).has("edit") ? "&edit" : "");
const list = () => void (location.href = `?sandbox${edit()}`);
const done = (state: "ready" | "error") => (document.documentElement.dataset.sandbox = state);
const frame = () => new Promise(requestAnimationFrame);

export async function runSandbox(root: HTMLElement) {
  Object.assign(window, { sandboxProblems: () => pageChecks.flatMap((check) => check()) });
  document.documentElement.classList.add(SANDBOX_MARKER);
  const params = new URLSearchParams(location.search);
  const scene = scenes.find((s) => s.name === params.get("sandbox"));
  if (!scene) return showList(root);
  try {
    await show(root, scene, params.get("as"));
    done("ready");
  } catch (e) {
    console.error(`sandbox scene ${scene.name}:`, e);
    done("error");
  }
}

function showList(root: HTMLElement) {
  root.replaceChildren(
    h(
      "main",
      { class: "landing" },
      h("h1", { class: "logo" }, "Sandbox"),
      h("ul", { class: "frame room-list" }, ...scenes.map((s) => h("li", {}, h("a", { class: "btn", href: `?sandbox=${s.name}${edit()}`, "data-scene": s.name }, `${s.name}: ${s.title}`)))),
    ),
  );
  done("ready");
}

async function show(root: HTMLElement, scene: Scene, as: string | null) {
  const stage = await openScene(scene, clock);
  let who = scene.people.find((n) => n === as) ?? scene.people[0];
  const bar = devBar(scene, stage, () => who, async (name) => {
    who = name;
    const url = new URL(location.href);
    url.searchParams.set("as", name);
    history.replaceState(null, "", url);
    await close();
    // Whatever the Room screen left on the page (the Layout Editor's panel).
    for (const el of [...document.body.children]) if (!kept.has(el)) el.remove();
    await open();
  });
  document.body.append(bar.panel);
  const kept = new Set(document.body.children);
  // "My Rooms" and the like leave the scene.
  addEventListener("hashchange", list);

  let close: () => Promise<void>;
  async function open() {
    const person = stage.people[who];
    setGlow(!!scene.glow);
    setHopSeen(!scene.firstHop);
    // A tour scene starts from a clean device, as a newcomer's; any other never shows the welcome over what it checks.
    tourDev.on = !!scene.tour;
    if (scene.tour) for (const k of Object.keys(localStorage)) if (k.startsWith("mitsein:")) localStorage.removeItem(k);
    useClient(person.client);
    root.replaceChildren();
    // Opening the Room connects, which forgets my Place; the scene's is put back below.
    const places = `rooms/${stage.roomId}/places`;
    const stood = await person.store.get(places);
    close = openRoom(root, stage.roomId, person.user as User, { gone: list, signOut: list });
    root.querySelector(".room-header")?.append(bar.button);
    // Shown once the Room's state has arrived and painted.
    await new Promise<void>((resolve) => {
      const stop = person.client.subscribe(stage.roomId, () => (queueMicrotask(() => stop()), resolve()));
    });
    await frame();
    await frame();
    if (stood) await person.store.set(places, stood);
  }
  await open();
  await scene.after?.(stage);
  for (const selector of scene.clicks ?? []) (await found(selector)).click();
  for (const k of scene.keys ?? []) {
    await frame();
    document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
  }
  if (scene.later) {
    // Only once the game screen is up: a Break that ran out first would have no screen to keep.
    await found(".tm-root");
    stage.clock.advance(scene.later);
    await stage.keepOnline();
  }
  if (scene.late) {
    await found(".game-frame .tm-root");
    await scene.late(stage);
  }
  if (scene.fire) dispatchEvent(new CustomEvent("mitsein:fish", { detail: scene.fire }));
  await frame();
}

async function found(selector: string) {
  for (const end = Date.now() + 8000; Date.now() < end; await frame()) {
    const el = document.querySelector<HTMLElement>(selector);
    if (el?.getClientRects().length) return el;
  }
  throw new Error(`nothing to click at ${selector}`);
}

/** The ⚒ button for the Room header, and the panel it opens under it. */
function devBar(scene: Scene, stage: Stage, who: () => Name, become: (name: Name) => Promise<void>) {
  const { clock } = stage;
  const button = h("button", { class: "btn small", "aria-label": `Sandbox: ${scene.name}`, "aria-expanded": "false", title: scene.name, onclick: () => toggle(!!panel.hidden) }, "⚒");
  const time = h("output", {});
  const people = scene.people.map((n) => h("button", { class: "btn small choice", type: "button", onclick: () => {
    if (n === who()) return;
    if (scene.name === "iron-court") toggle(false);
    void become(n).then(mark);
  } }, n));
  const mark = () => people.forEach((b, i) => b.setAttribute("aria-pressed", String(scene.people[i] === who())));
  const moved = () => (void stage.keepOnline(), tell());
  const forward = (label: string, ms: number) => h("button", { class: "btn small", type: "button", onclick: () => (clock.advance(ms), moved()) }, label);
  const at = h("input", {
    class: "input",
    type: "datetime-local",
    "aria-label": "Set the clock",
    onchange: () => {
      if (at.value) (clock.set(new Date(at.value).getTime()), moved());
    },
  });
  const panel = h(
    "div",
    { class: "frame", role: "group", "aria-label": "Sandbox", hidden: true, style: { position: "fixed", top: "44px", right: "4px", zIndex: "10001", maxWidth: "calc(100vw - 8px)" } },
    h("p", {}, h("strong", {}, scene.name), `: ${scene.title}`),
    h("div", { class: "row", role: "group", "aria-label": "You are" }, ...people),
    h("p", {}, time),
    h("div", { class: "row" }, forward("+1 min", MIN), forward("+1 h", 60 * MIN), forward("+1 day", 24 * 60 * MIN), at),
    h("a", { class: "btn small", href: `?sandbox${edit()}` }, "All scenes"),
  );
  const tell = () => (time.textContent = new Date(clock.now()).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }));
  function toggle(open: boolean) {
    panel.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    tell();
  }
  mark();
  // Real time passes too, and nobody here moves the mouse for the others.
  setInterval(() => (void stage.keepOnline(), tell()), MIN);
  return { button, panel };
}
