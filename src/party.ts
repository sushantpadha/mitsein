// The tome's secret: tapped five times quickly, it throws a short show over the Room, a different one for each theme. It is
// only drawing: each show puts everything where it is at a moment `t` (seconds in), moves the Characters by CSS `translate`
// alone, and takes it all away at the end. Its own chunk: import it with `import()`.
import { accessoryArt, bases, pix } from "./assets";
import { ROOM_H, ROOM_W, WALL } from "./desk-layout";
import { h, svg } from "./dom";
import { ROOM_DOOR_SPOT } from "./garden/layout";
import type { RoomTheme } from "./room-client";

/** A Character in the Room now: its element, and where that is drawn. */
export interface Actor {
  el: HTMLElement;
  x: number;
  y: number;
}
interface Show {
  secs: number;
  /** The moment that stands for the whole show with reduced motion. */
  still: number;
  build(cast: Actor[]): { els: HTMLElement[]; /** On the floor, under the furniture. */ under?: HTMLElement; draw(t: number): void };
}

const at = (el: Element, z = 0) => h("span", { class: "party-sprite", style: { zIndex: String(z) } }, el);
const move = (el: HTMLElement, x: number, y: number) => (el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`);
const mix = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, Math.max(0, k));
const seg = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
/** In over `a` to `b`, out over `c` to `d`. */
const fade = (t: number, a: number, b: number, c: number, d: number) => seg(t, a, b) * (1 - seg(t, c, d));
/** A fixed scatter: the same number, 0 to 1, for the same `n`, so everyone sees the same show. */
const scatter = (n: number) => (Math.sin(n * 127.1 + 11.7) * 43758.5453) % 1 * 0.5 + 0.5;
const shift = (a: Actor, x: number, y: number) => (a.el.style.translate = `${Math.round(x)}px ${Math.round(y)}px`);
const wash = (background: string, z = 0) => h("i", { class: "party-wash", style: { background, zIndex: String(z) } });
/** Everyone hops to the beat, each to a side in turn. */
const dance = (cast: Actor[], t: number, on: boolean) =>
  cast.forEach((a, i) => {
    const beat = Math.floor(t * 4) + i;
    shift(a, on ? [0, 1, 0, -1][beat % 4] : 0, on && beat % 2 ? -2 : 0);
  });

const flake = pix(["w"], { w: "#fff" });
const deer = pix([
  "............o.o.o...",
  "............ooooo...",
  ".............obbo...",
  "............obbkbo..",
  "............obbbbro.",
  "..ooooooooooobbbbo..",
  ".obbbbbbbbbbrboooo..",
  "obobbbbbbbbbrbo.....",
  "..obbbbbbbbbbbo.....",
  "..obboooooobbo......",
  "..obo.....obo.......",
  "..oo......oo........",
], { b: "#b07b4f", r: "#e5484d", k: "#2e1f2e" });
const sleigh = pix([
  "......ooo...............",
  ".....orrroo.............",
  "....owwwwwwo............",
  "....obbbbbo..ooooo......",
  "....obkbkbo.oyygygo.....",
  "....obbpbboogyygygyo.oo.",
  "oo.orwwwwwroggyygggooRRo",
  "oRooRrwwwrroooooooooRRo.",
  "oRRRRRRRRRRRRRRRRRRRRRo.",
  ".oRRyRRRyRRRyRRRyRRRRo..",
  "..oRRRRRRRRRRRRRRRRRo...",
  "...oooooooooooooooooo...",
  "....y....y....y....y.yy.",
  "..yyyyyyyyyyyyyyyyyyyy..",
], { r: "#e5484d", R: "#c0443d", w: "#fbf5ef", b: "#f2c48d", k: "#2e1f2e", p: "#c8506a", g: "#3fa66b", y: "#ffd34d" });
const present = (r: string, y: string) => pix([".oo.oo..", "..oyo...", "oooyoooo", "orryrrro", "oyyyyyyo", "orryrrro", "orryrrro", "oooooooo"], { r, y });
const presents = [present("#e5484d", "#ffd34d"), present("#3fa66b", "#fbf5ef"), present("#5b86b5", "#ffd34d"), present("#c77ad1", "#fbf5ef")];
const treats = [
  pix([".oo.oo.", "orrorro", "orrrrro", ".orrro.", "..oro..", "...o..."], { r: "#ff7a9c" }),
  pix(["...o...", "..oyo..", "ooyyyoo", "oyyyyyo", ".oyyyo.", "oyyoyyo", "ooo.ooo"], { y: "#ffd34d" }),
  pix([".ooo.", "owrwo", "oro.o", "owo..", "oro..", ".o..."], { w: "#fbf5ef", r: "#e5484d" }),
];

const christmas: Show = {
  secs: 11,
  still: 4.4,
  build(cast) {
    const night = wash("#16204a");
    const bulbs = Array.from({ length: 22 }, (_, i) => h("i", { class: "party-bulb", style: { left: `${3 + i * 8}px`, top: `${33 + (i % 4 === 0 ? 0 : i % 2 ? 2 : 3)}px` } }));
    const snow = Array.from({ length: 46 }, (_, i) => ({ el: at(svg(flake), 5), x: scatter(i) * ROOM_W, v: 14 + scatter(i + 50) * 14, from: scatter(i + 99) * 5 }));
    const ride = at(h("span", { class: "party-ride" }, svg(sleigh), svg(deer), svg(deer)), 8);
    // Dropped as the sleigh goes over, each lands, waits, and pops open.
    const drops = [0, 1, 2, 3, 4, 5].map((i) => ({ box: at(svg(presents[i % 4]), 6), treat: at(svg(treats[i % 3]), 7), x: 22 + i * 26, y: 78 + ((i * 23) % 50), from: 2.3 + i * 0.5 }));
    return {
      els: [night, ...bulbs, ...snow.map((s) => s.el), ...drops.flatMap((d) => [d.box, d.treat]), ride],
      draw(t) {
        const on = fade(t, 0, 0.6, 10.2, 11);
        night.style.opacity = String(0.22 * on);
        bulbs.forEach((b, i) => ((b.style.background = ["#e5484d", "#ffd34d", "#6fbf4a", "#7fd3f5"][(i + Math.floor(t * 2)) % 4]), (b.style.opacity = String(on))));
        for (const [i, s] of snow.entries()) {
          const fallen = (t + s.from) * s.v % (ROOM_H + 8);
          move(s.el, s.x + Math.sin(t * 1.5 + i) * 3, fallen - 4);
          s.el.style.opacity = String(on * 0.9);
        }
        move(ride, mix(-80, ROOM_W + 10, seg(t, 1, 5.4)), 6 + Math.sin(t * 4) * 2);
        for (const [i, d] of drops.entries()) {
          const down = seg(t, d.from, d.from + 0.9), opens = 7 + i * 0.25, up = seg(t, opens, opens + 1.4);
          move(d.box, d.x, mix(16, d.y, down * down) - (down === 1 ? 3 * Math.sin(Math.PI * seg(t, d.from + 0.9, d.from + 1.15)) : 0));
          d.box.hidden = t < d.from || t >= opens;
          move(d.treat, d.x, d.y - 16 * up);
          d.treat.hidden = up <= 0;
          d.treat.style.opacity = String(1 - seg(t, opens + 1, opens + 1.8));
        }
        dance(cast, t, t > 1 && t < 10.2);
      },
    };
  },
};

/** The office's cat in charge: centre-parted hair, glasses, a mustard shirt and a tie. */
const dwightSprite = () => {
  const layer = (rows: string[], colors: Record<string, string>) => svg(pix([...rows, ...Array(16).fill("................")].slice(0, 16), colors));
  const blank = (n: number): string[] => Array(n).fill("................");
  return h(
    "span",
    { class: "party-boss", style: { color: "#f3cfae" } },
    svg(bases.cat),
    layer([...blank(4), "...hhhhhhhhh....", "..hhhhh.hhhh....", "..hhh.....hh...."], { h: "#5a3a24" }),
    svg(accessoryArt("face", "glasses", "cat")!.svg),
    layer([...blank(12), "....mmmtmmm.....", "....mmmtmmm.....", "....m.mtm.m....."], { m: "#d9a441", t: "#5a3520" }),
  );
};
const say = (cls = "") => h("span", { class: `party-say ${cls}` });

const office: Show = {
  secs: 14,
  still: 2.6,
  build(cast) {
    const alarm = wash("#e5484d"), lamp = h("i", { class: "party-lamp" });
    const boss = at(dwightSprite(), 8), words = say(), tag = h("span", { class: "party-tag" }, "Dwight Purrute");
    boss.append(tag, words);
    const DOOR = ROOM_DOOR_SPOT, STAGE = { x: 80, y: 84 };
    return {
      els: [alarm, lamp, boss],
      draw(t) {
        const ringing = t > 1.6 && t < 6;
        // A slow swell, well under three flashes a second.
        alarm.style.opacity = String(ringing ? 0.12 + 0.14 * (0.5 - 0.5 * Math.cos((t - 1.6) * Math.PI * 2)) : 0);
        lamp.hidden = !ringing;
        lamp.style.opacity = String(0.4 + 0.6 * Math.abs(Math.sin((t - 1.6) * Math.PI)));
        // In, a lap round the Room behind the last ones out, a moment alone, and off.
        const path: [number, number, number][] = [[0, DOOR.x, DOOR.y], [1.5, STAGE.x, STAGE.y], [3, STAGE.x, STAGE.y], [4, 124, 92], [5, 76, 72], [6, 40, 58], [7, 40, 58], [8, STAGE.x, STAGE.y], [11.6, STAGE.x, STAGE.y], [13, DOOR.x, DOOR.y], [99, DOOR.x, DOOR.y]];
        const i = path.findIndex(([when], n) => t >= when && t < path[n + 1][0]), [a, ax, ay] = path[i], [b, bx, by] = path[i + 1];
        const walking = ax !== bx || ay !== by, k = seg(t, a, b);
        move(boss, mix(ax, bx, k), mix(ay, by, k) - (walking ? Math.floor(t * 8) % 2 : 0));
        boss.style.opacity = String(fade(t, 0, 0.3, 12.8, 13.2));
        const text = t < 1.5 ? "" : t < 4 ? "FIRE DRILL! Everybody out!" : t < 6 ? "Out! Out! Out!" : t < 7.8 ? "" : t < 10 ? "Finally. Silence." : t < 11.6 ? "Fine. Back to work." : "";
        if (words.textContent !== text) words.textContent = text;
        words.hidden = !text;
        cast.forEach((c, i) => {
          // Off to the door one after another, and back the same way.
          const go = 2.4 + i * 0.7, back = 10.2 + i * 0.4;
          const away = t < 8 ? seg(t, go, go + 1.6) : 1 - seg(t, back, back + 1.6), moving = away > 0 && away < 1;
          shift(c, mix(0, DOOR.x - c.x, away), mix(0, DOOR.y - c.y, away) - (moving ? Math.floor(t * 8) % 2 : t > 1.6 && t < go ? 2 * (Math.floor(t * 6) % 2) : 0));
          c.el.style.opacity = away >= 0.98 ? "0" : "";
        });
      },
    };
  },
};

/** The mirror ball: a round of tiles, a few of them catching the light, turned by `n`. */
const mirror = (n: number) =>
  pix(
    Array.from({ length: 15 }, (_, y) =>
      Array.from({ length: 15 }, (_, x) => {
        const r = Math.hypot(x - 7, y - 7);
        if (r > 7.4) return ".";
        if (r > 6.4) return "o";
        return y % 3 === 0 || (x + n) % 3 === 0 ? "s" : (Math.floor((x + n) / 3) * 5 + Math.floor(y / 3) * 3) % 4 === 0 ? "w" : x < 7 ? "l" : "m";
      }).join(""),
    ),
    { s: "#6b6f92", w: "#ffffff", l: "#cfd6ee", m: "#9aa3c7" },
  );
const noteArt = (n: string) => pix(["..nnn", "..n.n", "..n.n", "nnn..", "nnn.."], { n });
const lofi: Show = {
  secs: 12,
  still: 5,
  build(cast) {
    const LIGHTS = ["#ff7ac6", "#7fd3f5", "#ffd34d", "#9d7bff"];
    const dark = wash("#120c30"), floor = h("div", { class: "party-floor" });
    const tiles = Array.from({ length: 11 * 7 }, (_, i) => h("i", { style: { left: `${(i % 11) * 16}px`, top: `${Math.floor(i / 11) * 16}px` } }));
    floor.append(...tiles);
    const turns = [0, 1, 2].map((n) => svg(mirror(n))), string = h("i", { class: "party-string" }), ball = at(h("span", { class: "party-mirror" }, ...turns), 7);
    const spots = Array.from({ length: 26 }, (_, i) => h("i", { class: "party-spot", style: { background: LIGHTS[i % 4] } }));
    const notes = Array.from({ length: 6 }, (_, i) => at(svg(noteArt(LIGHTS[i % 4])), 8));
    let beat = -1;
    return {
      under: floor,
      els: [dark, ...spots, string, ball, ...notes],
      draw(t) {
        const on = fade(t, 0.8, 2, 11, 12), drop = mix(-18, 10, seg(t, 0, 1.8)) - 28 * seg(t, 11, 11.8);
        dark.style.opacity = String(0.4 * fade(t, 0, 1.2, 11, 12));
        move(ball, ROOM_W / 2 - 7, drop);
        string.style.height = `${Math.max(0, Math.round(drop))}px`;
        turns.forEach((s, i) => ((s as SVGElement).style.display = i === Math.floor(t * 5) % 3 ? "block" : "none"));
        floor.style.opacity = String(on);
        const now = Math.floor(t * 1.5);
        if (now !== beat) ((beat = now), tiles.forEach((el, i) => (el.style.background = LIGHTS[Math.floor(scatter(i + now * 77) * 4) % 4])));
        spots.forEach((el, i) => {
          // Round the ball, wider and wider: the light it throws.
          const a = i * 2.4 + t * 0.7, r = 18 + (i * 5) % 92;
          move(el, ROOM_W / 2 + Math.cos(a) * r, 62 + Math.sin(a) * r * 0.62);
          el.style.opacity = String(0.7 * on);
        });
        notes.forEach((el, i) => {
          const k = ((t * 0.45 + i / 6) % 1);
          move(el, 134 + Math.sin(k * 7 + i) * 7 - i * 2, 122 - k * 60);
          el.style.opacity = String(on * (1 - k));
        });
        dance(cast, t, t > 1.8 && t < 11);
      },
    };
  },
};

const crab = pix([
  ".oo........oo.",
  "orro.o..o.orro",
  "oro..w..w..oro",
  ".oo.owoowo.oo.",
  "..oorrrrrroo..",
  ".oorrkrrkrroo.",
  "o.orrrrrrrro.o",
  ".oorrrkkrrroo.",
  "o..oooooooo..o",
], { r: "#f0683c", w: "#fbf5ef", k: "#2e1f2e" });
const board = pix(["...oooooooooooooooooo..", ".oyyyyyyrryyyyyyyyyyyo.", "oyyyyyyyrryyyyyyyyyyyyo", ".ooooooooooooooooooooo."], { y: "#ffd34d", r: "#e5484d" });
const swimmer = pix(["o...oooo..", "ooobbbbbo.", "obbbbbbwko", "ooobbbbbbo", "o...oooo.."], { b: "#ff9d4d", w: "#fff", k: "#2e1f2e" });
const washedUp = [
  pix([".ooooo.", "opppppo", "opPpPpo", ".oPpPo.", "..ooo.."], { p: "#f9b6c4", P: "#d97b93" }),
  pix(["...o...", "..oyo..", "oooyooo", "oyyyyyo", ".oyyyo.", "oyyoyyo", ".oo.oo."], { y: "#f2a154" }),
];
const beach: Show = {
  secs: 12,
  still: 4,
  build(cast) {
    const sea = h("div", { class: "party-sea", style: { top: `${WALL}px` } }), foam = h("i", { class: "party-foam", style: { top: `${WALL}px` } });
    const surfer = at(h("span", { class: "party-surfer" }, svg(crab), svg(board)), 8), fish = [0, 1, 2].map(() => at(svg(swimmer), 6));
    const left = [0, 1, 2, 3, 4].map((i) => ({ el: at(svg(washedUp[i % 2]), 1), x: 20 + i * 33, y: 74 + ((i * 29) % 56) }));
    return {
      els: [...left.map((s) => s.el), sea, foam, ...fish, surfer],
      draw(t) {
        // In from the left, up to everyone's neck, and back out again.
        const front = t < 8 ? mix(-12, ROOM_W + 14, seg(t, 0.4, 3)) : mix(ROOM_W + 14, -12, seg(t, 8.4, 10.6));
        sea.style.width = `${Math.max(0, Math.round(front))}px`;
        sea.style.backgroundPosition = `${Math.round(t * 10)}px ${Math.round(Math.sin(t * 2) * 2)}px`;
        move(foam, front - 6, 0);
        const ride = seg(t, 0.7, 3.4), home = seg(t, 5.2, 7.6);
        // He rides the wave in, turns, and paddles back over the Couch.
        move(surfer, home ? mix(ROOM_W + 4, -30, home) : mix(-34, ROOM_W + 4, ride), (home ? 96 : 52) + Math.sin(t * 5) * 2);
        surfer.classList.toggle("back", home > 0);
        surfer.style.rotate = `${Math.round(Math.sin(t * 3) * 2) * 3}deg`;
        fish.forEach((el, i) => {
          move(el, mix(-14, ROOM_W + 6, seg(t, 3 + i * 0.9, 7 + i * 0.6)), 66 + i * 24 + Math.sin(t * 3 + i * 2) * 3);
          el.hidden = t < 3 || t > 8.4;
        });
        for (const s of left) (move(s.el, s.x, s.y), (s.el.hidden = t < 5), (s.el.style.opacity = String(1 - seg(t, 11.2, 12))));
        for (const a of cast) {
          const wet = front > a.x + 8;
          shift(a, wet ? Math.sin(t * 2 + a.y) * 2 : 0, wet ? -3 + Math.sin(t * 3 + a.x) * 2 : 0);
        }
      },
    };
  },
};

const shows: Record<RoomTheme, Show> = { lofi, office, christmas, beach };
let stop: (() => void) | undefined;

/** Plays the theme's show over `scene`. One already on goes first. */
export function party(scene: HTMLElement, theme: RoomTheme, cast: Actor[]) {
  stop?.();
  const show = shows[theme], { els, under, draw } = show.build(cast);
  const layer = h("div", { class: `party party-${theme}`, "aria-hidden": "true" }, ...els);
  const win = scene.ownerDocument.defaultView ?? window;
  const still = win.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const end = (stop = () => {
    stop = undefined;
    layer.remove();
    under?.remove();
    for (const a of cast) ((a.el.style.translate = ""), (a.el.style.opacity = ""));
  });
  scene.append(layer);
  if (under) scene.append(under);
  if (still) {
    draw(show.still);
    // Nobody jumps to another spot: only the picture shows, for a while.
    for (const a of cast) ((a.el.style.translate = ""), (a.el.style.opacity = ""));
    setTimeout(() => stop === end && end(), 5000);
    return;
  }
  const from = Date.now();
  const tick = () => {
    if (stop !== end) return;
    const t = (Date.now() - from) / 1000;
    if (t >= show.secs || !scene.isConnected) return end();
    draw(t);
    win.requestAnimationFrame(tick);
  };
  tick();
}
/** Puts everything back at once: a Focus began, or the Room closed. */
export const endParty = () => stop?.();
