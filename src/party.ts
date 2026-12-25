// The tome's secret: tapped three times quickly, it throws a show over the Room, a different one for each theme (20 to 30
// seconds). It is only drawing: each show puts everything where it is at a moment `t` (seconds in). The Room's Characters take
// part as stand-ins (`dub`): the real ones are hidden while a stand-in shows, and nothing about where a Member is changes.
// Everything is taken away at the end. Its own chunk: import it with `import()`.
import { accessoryArt, bases, pix, type BaseName } from "./assets";
import { ROOM_H, ROOM_W, WALL } from "./desk-layout";
import { h, svg } from "./dom";
import { ROOM_DOOR_SPOT } from "./garden/layout";
import type { PartyTheme } from "./party-start";
import type { Character } from "./room-client";
import { characterSprite } from "./room-scene";
import { SHELL_TIMES } from "./sounds";

/** A Character in the Room now: who, its element, and where that is drawn. */
export interface Actor {
  uid: string;
  name: string;
  character: Character | undefined;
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
type Pt = { x: number; y: number };

const at = (el: Element, z = 0) => h("span", { class: "party-sprite", style: { zIndex: String(z) } }, el);
const move = (el: HTMLElement, x: number, y: number) => (el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`);
const mix = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, Math.max(0, k));
const seg = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const ease = (k: number) => k * k * (3 - 2 * k);
/** In over `a` to `b`, out over `c` to `d`. */
const fade = (t: number, a: number, b: number, c: number, d: number) => seg(t, a, b) * (1 - seg(t, c, d));
/** A fixed scatter: the same number, 0 to 1, for the same `n`, so everyone sees the same show. */
const scatter = (n: number) => (Math.sin(n * 127.1 + 11.7) * 43758.5453) % 1 * 0.5 + 0.5;
const shift = (a: Actor, x: number, y: number) => (a.el.style.translate = `${Math.round(x)}px ${Math.round(y)}px`);
const wash = (background: string, z = 0) => h("i", { class: "party-wash", style: { background, zIndex: String(z) } });

/** A stand-in for a Character: its own sprite (plus `extras` in its rig, which turns and tilts with it), drawn by the show. */
interface Dub {
  a: Actor;
  el: HTMLElement;
  rig: HTMLElement;
}
const dub = (a: Actor, ...extras: Element[]): Dub => {
  const rig = h("span", { class: "party-rig" }, characterSprite(a.character), ...extras);
  const el = h("span", { class: "party-sprite" }, rig);
  el.hidden = true;
  return { a, el, rig };
};
interface Pose {
  flip?: boolean;
  /** Degrees, round its feet. */
  rot?: number;
  sx?: number;
  sy?: number;
}
/** The stand-in at x, y (its top left, like a Character), in front of those further back; the real one hides. */
const put = (d: Dub, x: number, y: number, o: Pose = {}) => {
  d.el.hidden = false;
  d.a.el.style.opacity = "0";
  d.el.style.zIndex = String(20 + Math.round(y));
  move(d.el, x, y);
  d.rig.style.transform = `rotate(${(o.rot ?? 0).toFixed(1)}deg) scale(${((o.sx ?? 1) * (o.flip ? -1 : 1)).toFixed(2)}, ${(o.sy ?? 1).toFixed(2)})`;
};
/** The real one shows again, where it always was. */
const unput = (d: Dub) => {
  d.el.hidden = true;
  d.a.el.style.opacity = "";
};
/** Neither shows: it is off somewhere. */
const away = (d: Dub) => {
  d.el.hidden = true;
  d.a.el.style.opacity = "0";
};
/** From `a` to `b`, `k` of the way, with a walk's little hops. */
const trip = (a: Pt, b: Pt, k: number, t: number) => ({ x: mix(a.x, b.x, ease(k)), y: mix(a.y, b.y, ease(k)) - (k > 0 && k < 1 ? Math.abs(Math.sin(t * 12)) * 1.5 : 0), flip: b.x < a.x });
/** n places in a row, centred on x = 88 (a Character's top left), `gap` apart. */
const row = (n: number, i: number, y: number, gap = 26): Pt => ({ x: 88 + (i - (n - 1) / 2) * gap - 8, y });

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

const snowball = pix([".ooo.", "owwwo", "owwwo", ".ooo."], { w: "#fff" });
const splat = pix(["..o...o..", ".owo.owo.", "owwwowwwo", ".owwwwwo.", "owwwwwwwo", ".owowowo.", "..o.o.o.."], { w: "#fff" });
const snowman = pix([
  "...ooooo...",
  "..obbkbbo..",
  "..owwwwwo..",
  "..owkwkwo..",
  "..owwrwwo..",
  "...owwwo...",
  "..owwwwwo..",
  ".oowkwwkoo.",
  "o.owwwwwo.o",
  "..owkwwwo..",
  ".owwwwwwwo.",
  ".owwwwwwwo.",
  "..owwwwwo..",
  "...ooooo...",
], { w: "#fbfdff", b: "#2e1f2e", k: "#2e1f2e", r: "#f0683c" });

const christmas: Show = {
  secs: 22,
  still: 12.2,
  build(cast) {
    const n = cast.length;
    const night = wash("#16204a");
    const bulbs = Array.from({ length: 22 }, (_, i) => h("i", { class: "party-bulb", style: { left: `${3 + i * 8}px`, top: `${33 + (i % 4 === 0 ? 0 : i % 2 ? 2 : 3)}px` } }));
    const snow = Array.from({ length: 46 }, (_, i) => ({ el: at(svg(flake), 5), x: scatter(i) * ROOM_W, v: 14 + scatter(i + 50) * 14, from: scatter(i + 99) * 5 }));
    const ride = at(h("span", { class: "party-ride" }, svg(sleigh), svg(deer), svg(deer)), 8);
    // Dropped as the sleigh goes over, each lands, waits, and pops open.
    const drops = [0, 1, 2, 3, 4, 5].map((i) => ({ box: at(svg(presents[i % 4]), 6), treat: at(svg(treats[i % 3]), 7), x: 22 + i * 26, y: 78 + ((i * 23) % 50), from: 2.3 + i * 0.5 }));
    const SNOWMAN: Pt = { x: 4, y: 74 }, man = at(svg(snowman), 20);
    const mates = cast.map((a) => dub(a));
    const balls = mates.map(() => at(svg(snowball), 400)), splats = mates.map(() => at(svg(splat), 401));
    // Where each stands to throw: on the free floor, left and right of the Couch and in front of it, so a ball passes over it.
    const RING: Pt[][] = [[{ x: 132, y: 104 }], [{ x: 20, y: 112 }, { x: 140, y: 112 }], [{ x: 14, y: 106 }, { x: 146, y: 106 }, { x: 80, y: 128 }], [{ x: 14, y: 106 }, { x: 146, y: 106 }, { x: 124, y: 127 }, { x: 36, y: 127 }]];
    const ring = (i: number): Pt => RING[Math.min(n, 4) - 1][i];
    const ROUNDS = 3, GAP = 3.2, FIRST = 7.4;
    // When its thrower's snowball hit `i` last (seconds since), if it just did.
    const hitSince = (i: number, t: number) => {
      const from = (i + n - 1) % n;
      for (let r = 0; r < ROUNDS; r++) {
        const s = t - (FIRST + from * 0.3 + r * GAP + 1.7);
        if (s >= 0 && s < 0.8) return s;
      }
      return -1;
    };
    return {
      els: [night, ...bulbs, ...snow.map((s) => s.el), ...drops.flatMap((d) => [d.box, d.treat]), man, ...mates.map((d) => d.el), ...balls, ...splats, ride],
      draw(t) {
        const on = fade(t, 0, 0.6, 21.2, 22);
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
        // The snowman comes up while the presents open, and stays as the target when there is only one Character.
        const grow = ease(seg(t, 5.4, 6.4)) * (1 - seg(t, 20.6, 21.4));
        man.hidden = grow <= 0;
        move(man, SNOWMAN.x, SNOWMAN.y + (1 - grow) * 14);
        man.style.opacity = String(grow);
        const beat = Math.floor(t * 4);
        mates.forEach((d, i) => {
          const from: Pt = { x: d.a.x, y: d.a.y }, spot = ring(i);
          const out = seg(t, 5.2 + i * 0.15, 7 + i * 0.15), back = seg(t, 20.6 + i * 0.1, 21.8 + i * 0.1);
          const ball = balls[i], boom = splats[i];
          ball.hidden = boom.hidden = true;
          // Up on the desks, a hop to the beat while the sleigh goes by.
          if (t < 5.2 + i * 0.15) {
            if (t > 1 && t < 5) shift(d.a, [0, 1, 0, -1][(beat + i) % 4], (beat + i) % 2 ? -2 : 0);
            else shift(d.a, 0, 0);
            return;
          }
          shift(d.a, 0, 0);
          if (back >= 1) return unput(d);
          const target = n === 1 ? SNOWMAN : ring((i + 1) % n), lean = target.x < spot.x ? -1 : 1;
          const mine = t - (FIRST + i * 0.3), r = Math.min(ROUNDS - 1, Math.floor(mine / GAP)), tau = mine - r * GAP;
          const thrower = ring((i + n - 1) % n), push = Math.sign(spot.x - thrower.x) || 1;
          let x = spot.x, y = spot.y, rot = 0, sy = 1, face = lean < 0;
          if (back > 0) ({ x, y, flip: face } = { ...trip(spot, from, back, t) });
          else if (out < 1) ({ x, y, flip: face } = { ...trip(from, spot, out, t) });
          else if (mine >= 0 && mine < (ROUNDS - 1) * GAP + 2.6) {
            const hand = { x: spot.x + 8 + lean * 6, y: spot.y + 5 };
            if (tau < 1) {
              // Scoops it up from the ground, squatting, and it grows in its hands.
              sy = 1 - 0.12 * Math.abs(Math.sin(tau * Math.PI * 2));
              ball.hidden = false;
              move(ball, hand.x - 2.5, hand.y - 2);
              ball.style.scale = String(0.3 + 0.7 * ease(tau));
            } else if (tau < 1.7) {
              const k = (tau - 1) / 0.7, to = { x: target.x + 8, y: target.y + 4 };
              rot = lean * 14 * Math.sin(Math.min(1, k * 3) * Math.PI);
              ball.hidden = false;
              ball.style.scale = "1";
              move(ball, mix(hand.x, to.x, k) - 2.5, mix(hand.y, to.y, k) - 16 * Math.sin(k * Math.PI) - 2);
            } else if (tau < 2.6) {
              const k = (tau - 1.7) / 0.9;
              boom.hidden = false;
              boom.style.scale = String(0.5 + 0.5 * Math.min(1, k * 4));
              boom.style.opacity = String(1 - ease(Math.max(0, k - 0.5) * 2));
              move(boom, target.x + 3.5, target.y + 3 - k * 3);
            }
          }
          // Hit by the one before it: staggers back, and wobbles.
          const hit = hitSince(i, t);
          if (hit >= 0 && n > 1 && out >= 1 && back <= 0) {
            const k = hit / 0.8;
            x += push * 3 * (1 - k);
            rot += push * Math.sin(k * 20) * 16 * (1 - k);
          }
          // All in step together, hopping side to side, then a jump.
          if (t >= 17.4 && t < 20.6 && out >= 1) {
            const b = Math.floor((t - 17.4) * 3.2);
            x = spot.x + [0, 4, 0, -4][b % 4];
            y = spot.y - (b % 2 ? 3 : 0) - (t > 19.9 ? 7 * Math.sin(seg(t, 19.9, 20.5) * Math.PI) : 0);
            face = Math.floor(b / 2) % 2 === 1;
            sy = 1;
          }
          put(d, x, y, { flip: face, rot, sy });
        });
      },
    };
  },
};

/** The office's cat in charge, as layers over any Base: centre-parted hair, glasses, a mustard shirt and a tie. */
const dwightLayers = (base: BaseName) => {
  const layer = (rows: string[], colors: Record<string, string>) => svg(pix([...rows, ...Array(16).fill("................")].slice(0, 16), colors));
  const blank = (n: number): string[] => Array(n).fill("................");
  return [
    layer([...blank(4), "...hhhhhhhhh....", "..hhhhh.hhhh....", "..hhh.....hh...."], { h: "#5a3a24" }),
    svg(accessoryArt("face", "glasses", base)!.svg),
    layer([...blank(12), "....mmmtmmm.....", "....mmmtmmm.....", "....m.mtm.m....."], { m: "#d9a441", t: "#5a3520" }),
  ];
};
const dwightSprite = () => h("span", { class: "party-boss", style: { color: "#f3cfae" } }, svg(bases.cat), ...dwightLayers("cat"));
const say = (cls = "") => h("span", { class: `party-say ${cls}` });
const baseOf = (c: Character | undefined): BaseName => (c?.base && Object.hasOwn(bases, c.base) ? c.base : "cat");

const office: Show = {
  secs: 28,
  still: 19,
  build(cast) {
    const n = cast.length, DOOR = ROOM_DOOR_SPOT, STAGE: Pt = { x: 80, y: 100 };
    const alarm = wash("#e5484d"), lamp = h("i", { class: "party-lamp" });
    const bossSprite = dwightSprite(), boss = at(bossSprite, 30), words = say(), tag = h("span", { class: "party-tag" }, "Dwight Purrute");
    boss.append(tag, words);
    // The three lines he shouts, one after another, each up long enough to read (2.5 s at least).
    const names = new Intl.ListFormat("en-GB", { style: "long", type: "conjunction" }).format(cast.map((c) => c.name || "Someone"));
    const lines = [`Catdentity theft is not a joke, ${names}!`, "Millions of kittens suffer every month!", "MICHAEL!!!"];
    const lasts = [Math.min(4.2, 2.2 + lines[0].length * 0.03), 3.2, 2.6];
    const S1 = 16.4, S2 = S1 + lasts[0] + 0.15, S3 = S2 + lasts[1] + 0.15;
    const shout = h("div", { class: "party-shout" });
    const mates = cast.map((a) => {
      const costume = h("span", { class: "party-costume" }, ...dwightLayers(baseOf(a.character)));
      costume.hidden = true;
      return { d: dub(a, costume), costume };
    });
    const spot = (i: number) => row(n, i, 126);
    return {
      els: [alarm, lamp, shout, ...mates.map((m) => m.d.el), boss],
      draw(t) {
        const ringing = t > 1.6 && t < 6;
        // A slow swell, well under three flashes a second.
        alarm.style.opacity = String(ringing ? 0.12 + 0.14 * (0.5 - 0.5 * Math.cos((t - 1.6) * Math.PI * 2)) : 0);
        lamp.hidden = !ringing;
        lamp.style.opacity = String(0.4 + 0.6 * Math.abs(Math.sin((t - 1.6) * Math.PI)));
        // In, a lap round the Room behind the last ones out, a moment alone, and off in a fury after the last line.
        const path: [number, number, number][] = [[0, DOOR.x, DOOR.y], [1.5, STAGE.x, STAGE.y], [3, STAGE.x, STAGE.y], [4, 124, 92], [5, 76, 72], [6, 40, 58], [7, 40, 58], [8, STAGE.x, STAGE.y], [S3 + 0.5, STAGE.x, STAGE.y], [S3 + 1.9, DOOR.x, DOOR.y], [99, DOOR.x, DOOR.y]];
        const i = path.findIndex(([when], k) => t >= when && t < path[k + 1][0]), [a, ax, ay] = path[i], [b, bx, by] = path[i + 1];
        const walking = ax !== bx || ay !== by, k = seg(t, a, b);
        // He looks from one to the next, then shakes with rage for the rest.
        const gaze = Math.floor((t - 12.5) / 0.85), watching = t >= 12.5 && t < S1 && n > 0, mad = t >= S1 && t < S3 + 0.5;
        const eye = watching ? spot(((gaze % n) + n) % n) : STAGE;
        const flick = Math.floor(t * 30) % 2 ? 1 : -1;
        move(boss, mix(ax, bx, k) + (mad ? flick : 0), mix(ay, by, k) - (walking ? Math.floor(t * 8) % 2 : 0) - (t > 11.9 && t < 12.3 ? 5 * Math.sin(seg(t, 11.9, 12.3) * Math.PI) : 0));
        bossSprite.style.transform = `rotate(${watching ? (gaze % 2 ? -6 : 6) * Math.exp(-((t - 12.5) % 0.85) * 5) : mad ? flick * 2 : 0}deg) scaleX(${(watching ? eye.x < STAGE.x : walking && bx < ax) ? -1 : 1})`;
        boss.style.opacity = String(fade(t, 0, 0.3, 27.4, 27.9));
        const text = t < 1.5 ? "" : t < 4 ? "FIRE DRILL! Everybody out!" : t < 6 ? "Out! Out! Out!" : t < 7.8 ? "" : t < 10 ? "Finally. Silence." : t >= 11.9 && t < 12.5 ? "Hm?" : t >= 12.5 && t < S1 ? "?" : "";
        if (words.textContent !== text) words.textContent = text;
        words.hidden = !text;
        const line = t >= S3 ? 2 : t >= S2 ? 1 : t >= S1 ? 0 : -1, said = line < 0 || t >= S3 + lasts[2] ? "" : lines[line];
        if (shout.textContent !== said) shout.textContent = said;
        shout.hidden = !said;
        if (said) shout.style.transform = `translate(${flick * 0.5}px, 0) rotate(${(flick * 0.8).toFixed(1)}deg)`;
        mates.forEach(({ d, costume }, j) => {
          const from: Pt = { x: d.a.x, y: d.a.y }, go = 2.4 + j * 0.7, back = 10.4 + j * 1.0, off = S3 + j * 0.3, home = S3 + 1.6 + j * 0.1;
          costume.hidden = t < back || t >= off;
          // Fidgeting at the Desk, then off to the door one after another.
          if (t < go) return shift(d.a, 0, t > 1.6 ? 2 * (Math.floor(t * 6) % 2) : 0), unput(d);
          shift(d.a, 0, 0);
          const w = t < go + 1.6 ? trip(from, DOOR, seg(t, go, go + 1.6), t) : t >= back && t < back + 1.5 ? trip(DOOR, spot(j), seg(t, back, back + 1.5), t) : t >= home ? trip(spot(j), from, seg(t, home, home + 1.3), t) : null;
          if (t >= home + 1.3) return unput(d);
          if (!w && t < back) return away(d);
          if (w) return put(d, w.x, w.y, { flip: w.flip });
          // At the row, dressed as him; the costume comes off with a hop.
          const hop = t >= off && t < off + 0.3 ? 4 * Math.sin(((t - off) / 0.3) * Math.PI) : 0;
          put(d, spot(j).x, spot(j).y - hop + (t < off ? (Math.floor(t * 3 + j) % 2) * -1 : 0));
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
/** One beat of the music, in seconds. */
const BEAT = 0.6;
/** What one dancer does on its own: a spin, a slide, a jump or a side step, `b` beats in. */
const move4 = (kind: number, b: number): Pose & { x: number; y: number } => {
  const f = b % 1;
  if (kind === 0) return { x: 0, y: -Math.abs(Math.sin(b * Math.PI)) * 2, sx: Math.cos(b * Math.PI) };
  if (kind === 1) return { x: 9 * Math.sin((b * Math.PI) / 2), y: 0, flip: Math.cos((b * Math.PI) / 2) > 0 };
  if (kind === 2) return { x: 0, y: -8 * Math.sin(f * Math.PI) };
  const s = Math.floor(b) % 4, prev = [-4, 0, 4, 0][s], next = [0, 4, 0, -4][s];
  return { x: mix(prev, next, ease(Math.min(1, f * 2.5))), y: -Math.abs(Math.sin(f * Math.PI)) * 2 };
};
const lofi: Show = {
  secs: 24,
  still: 17,
  build(cast) {
    const LIGHTS = ["#ff7ac6", "#7fd3f5", "#ffd34d", "#9d7bff"];
    const n = cast.length;
    const dark = wash("#120c30"), floor = h("div", { class: "party-floor" });
    const tiles = Array.from({ length: 11 * 7 }, (_, i) => h("i", { style: { left: `${(i % 11) * 16}px`, top: `${Math.floor(i / 11) * 16}px` } }));
    floor.append(...tiles);
    const turns = [0, 1, 2].map((n) => svg(mirror(n))), string = h("i", { class: "party-string" }), ball = at(h("span", { class: "party-mirror" }, ...turns), 7);
    const spots = Array.from({ length: 26 }, (_, i) => h("i", { class: "party-spot", style: { background: LIGHTS[i % 4] } }));
    const beams = [0, 1, 2].map((i) => h("i", { class: "party-beam", style: { background: `linear-gradient(${LIGHTS[i]}, transparent)` } }));
    const notes = Array.from({ length: 6 }, (_, i) => at(svg(noteArt(LIGHTS[i % 4])), 8));
    const mates = cast.map((a) => dub(a));
    // On the open floor in front of the Couch, not among the Desks.
    const spot = (i: number) => row(n, i, 122 + (i % 2) * 5);
    let beat = -1;
    return {
      under: floor,
      els: [dark, ...spots, ...beams, string, ball, ...notes, ...mates.map((d) => d.el)],
      draw(t) {
        const on = fade(t, 0.8, 2, 22.4, 23.6), drop = mix(-18, 10, seg(t, 0, 1.8)) - 28 * seg(t, 22.4, 23.4);
        dark.style.opacity = String(0.4 * fade(t, 0, 1.2, 22.6, 23.8));
        move(ball, ROOM_W / 2 - 7, drop);
        move(string, ROOM_W / 2, drop - 40);
        turns.forEach((s, i) => ((s as SVGElement).style.display = i === Math.floor(t * 5) % 3 ? "block" : "none"));
        floor.style.opacity = String(on);
        // The bridge: the floor lights run in rows, and beams sweep the Room.
        const bridge = t > 10.8 && t < 15.6, now = Math.floor(t * 1.5);
        if (now !== beat) ((beat = now), tiles.forEach((el, i) => (el.style.background = LIGHTS[bridge ? (Math.floor(i / 11) + now) % 4 : Math.floor(scatter(i + now * 77) * 4) % 4])));
        spots.forEach((el, i) => {
          // Round the ball, wider and wider: the light it throws.
          const a = i * 2.4 + t * 0.7, r = 18 + (i * 5) % 92;
          move(el, ROOM_W / 2 + Math.cos(a) * r, 62 + Math.sin(a) * r * 0.62);
          el.style.opacity = String(0.7 * on);
        });
        beams.forEach((el, i) => {
          el.style.opacity = String(0.34 * fade(t, 10.8, 12.2, 21.4, 22.6));
          el.style.transform = `translate(${ROOM_W / 2}px, ${Math.round(drop + 7)}px) rotate(${Math.round(Math.sin(t * 0.8 + i * 2.1) * 58)}deg)`;
        });
        notes.forEach((el, i) => {
          const k = ((t * 0.45 + i / 6) % 1);
          move(el, 134 + Math.sin(k * 7 + i) * 7 - i * 2, 122 - k * 60);
          el.style.opacity = String(on * (1 - k));
        });
        mates.forEach((d, i) => {
          const from: Pt = { x: d.a.x, y: d.a.y }, at0 = spot(i), go = 2 + i * 0.25, back = 21.6 + i * 0.1;
          if (t < go) return unput(d);
          if (t >= back + 1.6) return unput(d);
          const walk = t < go + 1.8 ? trip(from, at0, seg(t, go, go + 1.8), t) : t >= back ? trip(at0, from, seg(t, back, back + 1.6), t) : null;
          if (walk) return put(d, walk.x, walk.y, { flip: walk.flip });
          // Each its own for the first verse, a wave of jumps over the bridge, then everyone in step, with a spin all together.
          let m: Pose & { x: number; y: number } = { x: 0, y: 0 };
          if (t < 4) m = { x: 0, y: -Math.abs(Math.sin(t * 6)) };
          else if (t < 10.8) m = move4(i % 4, (t - 4) / BEAT);
          else if (t < 15.6) {
            const w = (((t - 10.8 - i * 0.3) % 1.2) + 1.2) % 1.2;
            m = { x: 0, y: w < 0.6 ? -8 * Math.sin((w / 0.6) * Math.PI) : 0 };
          } else m = move4(t > 19.2 && t < 20.4 ? 0 : 3, (t - 15.6) / BEAT);
          put(d, at0.x + m.x, at0.y + m.y, m);
        });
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
/** Under a Character's feet: one for each, in its own colours. */
const surfboard = (c: string) => pix([".ooooooooooooooooo.", "occcccwwcccccccccco", ".ooooooooooooooooo."], { c, w: "#fbf5ef" });
const boards = ["#ff7a9c", "#7fd3f5", "#ffd34d", "#9d7bff"];
const swimmer = pix(["o...oooo..", "ooobbbbbo.", "obbbbbbwko", "ooobbbbbbo", "o...oooo.."], { b: "#ff9d4d", w: "#fff", k: "#2e1f2e" });
const dolphin = pix(["......oo.......", ".....obbo......", "oo..obbbbooo...", "obboobbbbbbbbo.", "obbbbbbbbbwwwoo", ".oobbbbbbbwwo..", "...oobbbbooo...", ".....oo..oo...."], { b: "#6f8fb8", w: "#e8eef5" });
const washedUp = [
  pix([".ooooo.", "opppppo", "opPpPpo", ".oPpPo.", "..ooo.."], { p: "#f9b6c4", P: "#d97b93" }),
  pix(["...o...", "..oyo..", "oooyooo", "oyyyyyo", ".oyyyo.", "oyyoyyo", ".oo.oo."], { y: "#f2a154" }),
];
/** How far the sea has come in: the first wave, out and the big one in, and out again. */
const tide = (t: number) => (t < 3 ? mix(-12, ROOM_W + 14, seg(t, 0.4, 3)) : t < 12.5 ? ROOM_W + 14 : t < 14.5 ? mix(ROOM_W + 14, 40, seg(t, 12.5, 14.5)) : t < 20 ? mix(40, ROOM_W + 14, seg(t, 14.5, 17.5)) : mix(ROOM_W + 14, -12, seg(t, 20, 22.4)));
const SEA_W = ROOM_W + 20;
const beach: Show = {
  secs: 24,
  still: 9,
  build(cast) {
    const sea = h("div", { class: "party-sea", style: { top: `${WALL}px`, width: `${SEA_W}px` } }), foam = h("i", { class: "party-foam", style: { top: `${WALL}px` } });
    const mates = cast.map((a, i) => dub(a, h("span", { class: "party-board" }, svg(surfboard(boards[i % 4])))));
    const surfer = at(h("span", { class: "party-surfer" }, svg(crab), svg(board)), 8), fish = [0, 1, 2, 3, 4, 5].map(() => at(svg(swimmer), 6));
    const jumpers = [0, 1].map(() => at(svg(dolphin), 7));
    const left = [0, 1, 2, 3, 4].map((i) => ({ el: at(svg(washedUp[i % 2]), 1), x: 20 + i * 33, y: 74 + ((i * 29) % 56) }));
    // When the first wave gets to each Character's own spot, and it climbs on.
    const ride = cast.map((a) => 0.4 + 2.6 * Math.min(1, Math.max(0, (a.x + 4) / (ROOM_W + 26))) + 0.1);
    return {
      els: [...left.map((s) => s.el), sea, foam, ...fish, ...jumpers, ...mates.map((d) => d.el), surfer],
      draw(t) {
        const front = tide(t);
        // The sea is one wide strip slid in from the left, so its edge is `front`.
        sea.style.transform = `translateX(${Math.round(front) - SEA_W}px)`;
        sea.style.backgroundPosition = `${Math.round(t * 10)}px ${Math.round(Math.sin(t * 2) * 2)}px`;
        move(foam, front - 6, 0);
        // The crab rides the wave in and paddles back out over the Couch, twice: the big one too.
        const [r0, r1, h0, h1, yIn, yBack] = t < 12 ? [0.7, 3.4, 5.2, 7.6, 52, 96] : [14.6, 17.4, 18.2, 20.6, 74, 108];
        const crabIn = seg(t, r0, r1), crabOut = seg(t, h0, h1);
        move(surfer, crabOut ? mix(ROOM_W + 4, -30, crabOut) : mix(-34, ROOM_W + 4, crabIn), (crabOut ? yBack : yIn) + Math.sin(t * 5) * 2);
        surfer.classList.toggle("back", crabOut > 0);
        surfer.style.rotate = `${Math.round(Math.sin(t * 3) * 2) * 3}deg`;
        fish.forEach((el, i) => {
          const run = i < 3 ? seg(t, 3 + i * 0.9, 7 + i * 0.6) : seg(t, 15.4 + (i - 3) * 0.9, 19.4 + (i - 3) * 0.6);
          move(el, mix(-14, ROOM_W + 6, run), 66 + (i % 3) * 24 + Math.sin(t * 3 + i * 2) * 3);
          el.hidden = run <= 0 || run >= 1 || t < 3;
        });
        // Two dolphins leap across the sea between the tricks.
        jumpers.forEach((el, i) => {
          const k = seg(t, 8.2 + i * 1.6, 11.2 + i * 1.6);
          move(el, mix(-20, ROOM_W + 8, k), 96 - i * 22 - 24 * Math.sin(k * Math.PI));
          el.style.rotate = `${Math.round(-32 + 64 * k)}deg`;
          el.hidden = k <= 0 || k >= 1;
        });
        for (const s of left) (move(s.el, s.x, s.y), (s.el.hidden = t < 5), (s.el.style.opacity = String(1 - seg(t, 23, 24))));
        mates.forEach((d, i) => {
          const from: Pt = { x: d.a.x, y: d.a.y }, board = d.rig.lastElementChild as HTMLElement;
          const on = ease(seg(t, ride[i], ride[i] + 0.7)), home = ease(seg(t, 20.4 + i * 0.15, 22.6 + i * 0.15));
          if (t < ride[i]) return unput(d);
          if (t >= 23.4) return unput(d);
          // On the wave in, behind its crest; then out on the open sea, back and forth; always inside the water.
          const free = ease(seg(t, 2.6, 3.8)), swing = 0.5 * (t - 3.4) + i * 1.7;
          const cross = 88 + 56 * Math.sin(swing), lane = 62 + i * 15 + Math.sin(t * 0.7 + i) * 6;
          const crest = tide(t) - 16 - i * 6;
          const rideX = mix(crest, Math.max(6, Math.min(cross, crest)), free);
          const x = mix(mix(from.x, rideX, on), from.x, home), y = mix(mix(from.y, lane, on), from.y, home);
          const going = Math.cos(swing) > 0;
          let rot = Math.sin(t * 5 + i) * 4, up = Math.sin(t * 3 + i) * 1.5;
          // A trick each in turn: a spin in the air, a lean back, and a bigger spin on the big wave.
          for (const [at0, kind] of [[5 + i * 1.3, 0], [7.4 + i * 1.1, 1], [9.9 + i * 0.7, 0], [15.8 + i * 0.5, 0], [17.6 + i * 0.3, 1]] as const) {
            const k = seg(t, at0, at0 + (kind ? 0.9 : 1.1));
            if (k > 0 && k < 1 && !home) {
              if (kind) rot = -16 * Math.sin(k * Math.PI);
              else (rot = (going ? 360 : -360) * ease(k)), (up -= 13 * Math.sin(k * Math.PI));
            }
          }
          board.hidden = home > 0.85;
          put(d, x, y + up - (on > 0 && on < 1 ? Math.sin(on * Math.PI) * 5 : 0), { flip: !going, rot: rot * (1 - home) });
        });
      },
    };
  },
};

const sparkler = pix(["y.w.y", ".yYy.", "wYwYw", ".yYy.", "y.b.y", "..b..", "..b.."], { y: "#ffd34d", Y: "#fff0ae", w: "#fff", b: "#8a6a5a" });
const flock = [pix(["g...g", ".g.g.", "..g.."], { g: "#584a68" }), pix([".....", "ggggg", "..g.."], { g: "#584a68" })];
/** A spark that has been out `s` seconds, of a shell `life` seconds long: how far it has got (0 to 1), and its fall in px. */
const flung = (s: number) => 1 - Math.exp(-2.6 * s);
interface Shell {
  at: number;
  x: number;
  y: number;
  r: number;
  life: number;
  /** How fast its sparks fall: a willow's hang and droop. */
  fall: number;
  colors: string[];
  /** Each spark's direction and reach (1 is the full `r`). */
  sparks: Pt[];
}
const circle = (n: number, reach = 1, squash = 1, turn = 0) =>
  Array.from({ length: n }, (_, i): Pt => ({ x: Math.cos((i / n) * Math.PI * 2 + turn) * reach, y: Math.sin((i / n) * Math.PI * 2 + turn) * reach * squash }));
/** A round of sparks thrown every way, thicker toward the rim. */
const ballOf = (n: number, seed: number) => Array.from({ length: n }, (_, i): Pt => {
  const a = i * 2.4 + seed, far = Math.sqrt((i + 0.5) / n) * (0.85 + 0.15 * scatter(i + seed));
  return { x: Math.cos(a) * far, y: Math.sin(a) * far };
});
const heart = Array.from({ length: 40 }, (_, i): Pt => {
  const a = (i / 40) * Math.PI * 2;
  return { x: Math.sin(a) ** 3, y: -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16 };
});
const HUES = [["#ff7a9c", "#ffd1dc"], ["#ffd34d", "#fff0ae"], ["#7fd3f5", "#e2f6ff"], ["#b89bff", "#ffffff"], ["#8fe08a", "#fff0ae"], ["#ff9d4d", "#ff5a4d"]];
const LAST = SHELL_TIMES.length - 1;
/** Every firework, one for each of SHELL_TIMES: single ones, then the barrage (from FINALE), then one gold willow over the whole Room. */
const FINALE = 17;
const shells = SHELL_TIMES.map((at, i): Shell => {
  if (i === LAST) return { at, x: 88, y: 34, r: 96, life: 3.6, fall: 5, colors: ["#ffd34d", "#fff0ae", "#ffb347"], sparks: ballOf(170, 1) };
  const colors = HUES[i % HUES.length];
  if (at >= FINALE) return { at, x: 16 + ((i * 53) % 144), y: 12 + scatter(i + 40) * 26, r: 34 + scatter(i) * 10, life: 1.7, fall: 6, colors, sparks: [...circle(26), ...ballOf(26, i)] };
  const shell = { at, x: 28 + scatter(i + 3) * 120, y: 16 + scatter(i + 40) * 16, r: 34 + scatter(i + 80) * 10, life: 2.1, fall: 6, colors };
  switch (i % 5) {
    case 1: return { ...shell, sparks: [...circle(34, 1, 0.45, i), ...ballOf(22, i).map((s) => ({ x: s.x * 0.5, y: s.y * 0.5 }))] };
    case 2: return { ...shell, r: 46, life: 3, fall: 5, colors: HUES[1], sparks: ballOf(60, i) };
    case 3: return { ...shell, x: 88, y: 30, r: 30, colors: HUES[0], sparks: [...heart, ...heart.map((s) => ({ x: s.x * 0.6, y: s.y * 0.6 }))] };
    default: return { ...shell, sparks: [...circle(32), ...circle(22, 0.66, 1, 0.2), ...circle(10, 0.3)] };
  }
});
/** Paints the sky's sparks at `t`: rockets on their way up, each burst with its trails, and fountains along the parapet for the finale. */
function fireworks(c: CanvasRenderingContext2D, t: number) {
  const dot = (x: number, y: number, color: string, alpha: number, size = 1) => {
    if (alpha <= 0) return;
    c.globalAlpha = Math.min(1, alpha);
    c.fillStyle = color;
    c.fillRect(Math.round(x), Math.round(y), size, size);
  };
  c.clearRect(0, 0, ROOM_W, ROOM_H);
  for (const [n, f] of shells.entries()) {
    const s = t - f.at;
    if (s < -1 || s > f.life) continue;
    if (s < 0) {
      for (let i = 0; i < 7; i++) {
        const up = 1 + s - i * 0.035;
        if (up > 0) dot(f.x + Math.sin(up * 9 + n) * 1.2, mix(36, f.y, 1 - (1 - up) ** 2), i ? "#ffb347" : "#fff", 1 - i / 7, i ? 1 : 2);
      }
      continue;
    }
    // The bright heart of the burst, for a moment.
    if (s < 0.14) for (let i = 0; i < 24; i++) dot(f.x + Math.cos(i) * (i % 5), f.y + Math.sin(i) * (i % 5), "#fff", 1, 2);
    const dim = 1 - seg(s, f.life * 0.55, f.life);
    for (const [i, p] of f.sparks.entries()) {
      // Near the end they twinkle out, one here and one there.
      const lit = s > f.life * 0.5 && Math.floor(t * 14 + i * 1.7) % 3 === 0 ? 0.25 : 1;
      for (let k = f.life > 2.5 ? 6 : 3; k >= 0; k--) {
        const was = s - k * 0.06;
        if (was < 0) continue;
        dot(f.x + p.x * f.r * flung(was), f.y + p.y * f.r * flung(was) + f.fall * was * was, k ? f.colors[0] : f.colors[i % f.colors.length], dim * lit * (k ? 0.5 - k * 0.07 : 1), k ? 1 : 2);
      }
    }
  }
  const jets = fade(t, FINALE - 0.6, FINALE, 21.6, 23);
  if (jets) for (let j = 0; j < 6; j++) for (let i = 0; i < 16; i++) {
    const s = (t * 1.3 + scatter(i + j * 16)) % 1, sway = scatter(i * 3 + j) - 0.5;
    dot(14 + j * 29.6 + sway * 26 * s, 31 - 34 * s + 30 * s * s, i % 3 ? "#ffd34d" : "#fff", jets * (1 - s));
  }
}
const rooftop: Show = {
  secs: 27,
  still: 18.6,
  build(cast) {
    const n = Math.min(cast.length, 4), night = wash("#141a40"), flash = wash("#ffe9c4", 1);
    const mates = cast.map((a) => dub(a, h("span", { class: "party-sparkler" }, svg(sparkler))));
    const sky = h("canvas", { class: "party-fireworks", width: String(ROOM_W), height: String(ROOM_H) }), pen = sky.getContext("2d")!;
    // The first whistle sends the pigeons up off the parapet.
    const birds = Array.from({ length: 7 }, (_, i) => ({ el: at(h("span", {}, svg(flock[0]), svg(flock[1])), 6), x: 50 + i * 11, from: 3 + scatter(i) * 0.5, dx: (i % 2 ? 1 : -1) * (40 + scatter(i + 9) * 60) }));
    return {
      els: [night, flash, sky, ...birds.map((b) => b.el), ...mates.map((d) => d.el)],
      draw(t) {
        night.style.opacity = String(0.6 * fade(t, 0, 2.5, 25, 27));
        // Each burst lights the Room in its own colour; the last one, in gold, for longer.
        const [glow, of] = shells.map((s, i): [number, Shell] => [t < s.at ? 0 : (i === LAST ? 0.4 : 0.22) * (1 - seg(t, s.at, s.at + (i === LAST ? 2.4 : 0.6))), s]).sort((a, b) => b[0] - a[0])[0];
        flash.style.background = of.colors[0];
        flash.style.opacity = String(glow);
        fireworks(pen, t);
        for (const b of birds) {
          const k = seg(t, b.from, b.from + 2.6);
          b.el.hidden = k <= 0 || k >= 1;
          move(b.el, b.x + b.dx * k, 26 - 40 * k);
          const wings = b.el.firstElementChild!.children, open = Math.floor(t * 9 + b.x) % 2;
          for (const [i, w] of [...wings].entries()) (w as SVGElement).style.display = i === open ? "block" : "none";
        }
        // They come out to the front, light a sparkler each, hop at every burst, wave them about in the finale, and go home.
        mates.forEach((d, i) => {
          const from: Pt = { x: d.a.x, y: d.a.y }, spot = row(n, i % 4, 118 + Math.floor(i / 4) * 8), stick = d.rig.lastElementChild as HTMLElement;
          const go = seg(t, 0.6 + i * 0.2, 2.6 + i * 0.2), back = seg(t, 24.4 + i * 0.15, 26.4 + i * 0.15);
          if (go <= 0 || back >= 1) return unput(d);
          const p = back > 0 ? trip(spot, from, back, t) : trip(from, spot, go, t);
          const there = go >= 1 && back <= 0, party = there && t > FINALE;
          const last = shells.filter((s) => t >= s.at).at(-1), since = last ? t - last.at - i * 0.06 : 9;
          const hop = there && since > 0 && since < 0.4 ? Math.sin((since / 0.4) * Math.PI) * 5 : 0;
          stick.hidden = !there || t < 3.2 + i * 0.3;
          stick.style.opacity = Math.floor(t * 10 + i) % 4 ? "1" : "0.6";
          put(d, p.x, p.y - hop, { flip: there ? (party ? Math.floor(t * 2 + i) % 2 === 0 : !!last && last.x < p.x) : p.flip, rot: party ? Math.sin(t * 8 + i) * 12 : there ? Math.sin(t * 2 + i) * 4 : 0 });
        });
      },
    };
  },
};

const shows: Record<PartyTheme, Show> = { lofi, office, christmas, beach, rooftop, eclipse: lofi };
let stop: (() => void) | undefined;

/** Plays the theme's show over `scene`. One already on goes first. */
export function party(scene: HTMLElement, theme: PartyTheme, cast: Actor[]) {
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
    // One picture, held for a while.
    draw(show.still);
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
