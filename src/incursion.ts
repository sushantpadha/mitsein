import { gild, monarch } from "./iron-court";
import { RITUAL_WINDOW, type Ritual } from "./room-client";
import { h, svg } from "./dom";
import { TALL_PLANT_LEFT, TALL_PLANT_RIGHT } from "./desk-layout";

const gate = `<svg width="16" height="6" shape-rendering="crispEdges">
  <ellipse cx="8" cy="3" rx="8" ry="3" fill="#087655"/>
  <ellipse cx="8" cy="3" rx="7" ry="2" fill="#020710"/>
  <path fill="#64ffb5" d="M0 3h2V2h2v1H3v1H0zm4 1h3v1H4zm5 1h3v1H9zm4-2h2V2h1v2h-3zM6 0h4v1H6z"/>
  <path fill="#17d995" d="M5 2h2v1H5zm4 1h2V2h1v2H9z"/>
</svg>`;

const runes = [
  "M0 0h5v1H3v4H2V1H0zM0 3h1v3H0z",
  "M0 1h1v2h1V0h1v3h1V1h1v3H3v2H2V4H0z",
  "M2 0h1v2h2v2H4V3H1v1H0V2h2zM1 4h3v1H1zM2 5h1v1H2z",
  "M0 0h4v1H1v1h3v3H3V3H1v3H0z",
  "M0 0h1v1h1v1h1V1h1V0h1v2H4v1H3v3H2V3H1V2H0z",
  "M1 0h3v1H1zM0 1h1v2H0zm4 0h1v2H4zM1 3h3v1H3v2H2V4H1z",
];

function glyph(i: number) {
  return svg(`<svg width="5" height="6" shape-rendering="crispEdges"><path fill="${i % 3 ? "#75ffb0" : "#daffae"}" d="${runes[i % runes.length]}"/></svg>`);
}

function layer(zIndex: number) {
  return h("div", { "aria-hidden": "true", style: {
    position: "absolute", inset: "0", pointerEvents: "none", overflow: "hidden", zIndex,
  } });
}

function mote(parent: HTMLElement, x: number, y: number, rune?: number) {
  const node = h("i", { style: { position: "absolute", left: x + "px", top: y + "px",
    width: rune == null ? "1px" : "5px", height: rune == null ? "1px" : "6px",
    background: rune == null ? "#baffcb" : "transparent", filter: "drop-shadow(0 0 1px #00ed86)" },
  }, rune == null ? null : glyph(rune));
  parent.append(node);
  return node;
}

function planet(right: boolean) {
  const rim = right ? "#ffad75" : "#73ffed";
  const world = h("div", { style: { position: "absolute", top: "17px", left: right ? "87px" : "15px",
    width: "74px", height: "74px", borderRadius: "50%", overflow: "hidden",
    background: right ? "#863659" : "#195890", boxShadow: `0 0 1px 1px ${rim}, 0 0 9px ${rim}` } });
  world.append(svg(`<svg width="74" height="74" shape-rendering="crispEdges">
    <g transform="${right ? "translate(74 74) rotate(180)" : ""}">
      <path fill="${right ? "#e88250" : "#43ac86"}" d="M6 12h15V7h12v5h8v5h-4v4h-8v6h-6v7h-5v-4H9v-6H0zm15 24h11v3h8v6h6v6h-7v7h-5v8h-4V54h-4V44h-4v-5h5zm29-20h9v5h12v8h-7v4H54v-6h-8v-6h4zm11 28h13v18H60v-5h-6v-8h7z"/>
      <path fill="#fff9da" opacity=".74" d="M10 5h47v3H39v2H21V8H10zM2 19h14v2h8v2H9v-2H2zm29 11h9v-2h14v2h-6v2H31zm-24 9h9v2h10v2H7zm34 9h9v-2h17v2H55v2H41zm-25 17h22v2h13v7H16z"/>
    </g></svg>`));
  world.append(h("div", { style: { position: "absolute", inset: "0", borderRadius: "50%",
    background: `radial-gradient(circle at ${right ? 0 : 100}% 50%, #ffefb4, transparent 23%, #08092255 54%, #07081bed 88%)` } }));
  return world;
}

function shatter(sky: HTMLElement, worlds: HTMLElement[], timeline: Animation, elapsed: number) {
  const canvas = h("canvas", { width: 176, height: 144, style: { position: "absolute", inset: "0", imageRendering: "pixelated" } });
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  sky.append(canvas);
  const ridge = (y: number) => Math.abs(y) * .28 + Math.sin(y * .52) * 2 + Math.sin(y * 1.75);
  const grains: { dx: number; y: number; vx: number; vy: number; delay: number; size: number; color: string }[] = [];
  for (const side of [-1, 1]) {
    const colors = ["#ff9c40", "#ff5920", "#8b2418", "#401c20", "#240f17", "#ffda83"];
    for (let x = -36; x <= 36; x++) for (let y = -36; y <= 36; y++) {
      if (x * x + y * y > 37 * 37) continue;
      const dx = side * 36 + x;
      const seed = Math.abs(Math.sin(dx * 51.73 + y * 19.31) * 43758.54) % 1;
      const angle = Math.atan2(y * 2, dx * .4) + (seed - .5) * 2.6;
      const speed = 6 + 43 * ((seed * 71) % 1);
      grains.push({ dx, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        delay: (Math.abs(dx) + ridge(y)) / 15 + seed * .12, size: seed > .83 ? 2 : 1, color: colors[Math.floor(seed * colors.length)] });
    }
  }
  const draw = () => {
    const time = (Number(timeline.currentTime) - 26000) / 1000;
    if (!canvas.isConnected || time >= 9) return canvas.remove();
    if (time < 0) return void requestAnimationFrame(draw);
    worlds.forEach((world, i) => {
      const edge = [];
      for (let y = 0; y <= 74; y += 2) {
        const loss = Math.min(74, Math.max(0, time * 15 - ridge(y - 37)));
        edge.push(`${i ? loss : 74 - loss}px ${y}px`);
      }
      const far = i ? 74 : 0;
      world.style.clipPath = time >= 5.6 ? "inset(100%)" : `polygon(${far}px 0,${edge.join(",")},${far}px 74px)`;
    });
    ctx.clearRect(0, 0, 176, 144);
    for (const g of grains) {
      const age = time - g.delay;
      if (age < -.22) continue;
      const travel = Math.log1p(Math.max(0, age) * .85);
      const blast = Math.max(0, time - 5.6) * 1.3;
      ctx.fillStyle = age < .1 ? "#fff1a0" : age < .34 ? "#ff791d" : g.color;
      ctx.fillRect(Math.round(88 + g.dx + g.vx * (travel + blast)), Math.round(54 + g.y + g.vy * (travel + blast)), g.size, g.size);
    }
    requestAnimationFrame(draw);
  };
  window.setTimeout(draw, Math.max(0, 25900 - elapsed));
}

/** How long the Incursion plays, and when in it the Room turns gold (ms). */
const RITUAL_LENGTH = 45_000;
export const RITUAL_TURNS = 36_000;

/** Doom Castle's own secret: the green gates, the hint while one Member waits for a second, and the show. The tome's taps are counted in room-screen.ts. */
export function incursion(scene: HTMLElement, soundtrack?: (elapsed: number) => () => void) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const corners = layer(140);
  scene.append(corners);
  for (const { x, y } of [TALL_PLANT_LEFT, TALL_PLANT_RIGHT]) {
    corners.append(h("div", { style: { position: "absolute", left: x - 8 + "px", top: y - 6 + "px",
      filter: "drop-shadow(0 0 2px #07af64)" } }, svg(gate)));
    for (let i = 0; i < 7; i++) {
      const dot = mote(corners, x - 6 + i * 2, y - 5, i === 2 || i === 4 ? i + x : undefined);
      if (reduced) dot.style.top = y - 8 - i + "px";
      else dot.animate([{ opacity: 0 }, { opacity: .9, offset: .24 },
        { transform: `translate(${i % 2 ? 3 : -2}px,-${14 + i}px)`, opacity: 0 }],
      { duration: 3200 + i * 140, delay: -i * 799, iterations: Infinity, easing: "steps(16)" });
    }
  }

  const hint = h("div", { style: { position: "absolute", top: "39px", left: "8px", width: "160px",
    textAlign: "center", background: "#110e22eb", color: "#beffcb", padding: "3px", font: "5px monospace",
    pointerEvents: "none", zIndex: 1199 } }, "The last two worlds must come together…");
  let overlay: HTMLElement | undefined, started: number | undefined, golden = false;
  let stopAudio: (() => void) | undefined;
  function play(elapsed: number) {
    stopAudio = soundtrack?.(elapsed);
    const sky = layer(1200);
    overlay = sky;
    scene.append(sky);
    const cue = (el: Element, frames: Keyframe[], delay: number, duration: number) => {
      const animation = el.animate(frames, { duration, delay, fill: "both", easing: "ease-in-out" });
      animation.currentTime = elapsed;
      return animation;
    };
    const animate = (el: Element, frames: Keyframe[], delay: number, length: number) =>
      cue(el, frames, 10000 + delay * 1.4, length * 1.4);
    const event = cue(sky, [{ opacity: 0 }, { opacity: 1, offset: .04 }, { opacity: 1, offset: .955 }, { opacity: 0 }], 0, 45000);
    event.effect?.updateTiming({ easing: "linear" });
    sky.style.background = "#020106";
    const beacon = layer(2);
    beacon.style.background = "linear-gradient(90deg,transparent 26%,#03744855 38%,#16f787 42%,#014733 45%,#000505 49% 51%,#014733 55%,#16f787 58%,#03744855 62%,transparent 74%)";
    beacon.style.maskImage = "linear-gradient(black 72%,transparent 94%)";
    sky.append(beacon);
    cue(beacon, [{ opacity: 0, transform: reduced ? "none" : "scaleX(.015)" },
      { opacity: 1, transform: "none", offset: .16 }, { opacity: .85, offset: .62 }, { opacity: 0 }], 1500, 9300);
    if (!reduced) for (let i = 0; i < 40; i++) {
      const spark = mote(beacon, 66 + i * 17 % 45, 120, i % 5 === 0 ? i : undefined);
      cue(spark, [{ opacity: 0 }, { opacity: 1, offset: .2 },
        { opacity: 0, transform: `translate(${i % 2 ? 7 : -7}px,-125px)` }], 1500 + i * 155, 1400 + i % 6 * 250);
    }
    const cosmos = layer(0);
    cosmos.style.background = "radial-gradient(ellipse at 50% 35%,#142542fa,#06051adb 56%,#011d1c42 90%)";
    sky.append(cosmos);
    cue(cosmos, [{ opacity: 0 }, { opacity: 1 }], 7900, 3500);
    const caster = h("div", { style: { position: "absolute", left: "72px", top: "85px", width: "32px", height: "36px",
      zIndex: 4, filter: "drop-shadow(0 0 3px #40ffad)" } }, svg(monarch));
    sky.append(caster);
    caster.style.transformOrigin = "50% 100%";
    cue(caster, [{ opacity: 0, transform: reduced ? "none" : "translateY(18px) scale(.6)" },
      { opacity: 1, offset: .25, transform: "scale(1.95)" }, { opacity: 1, offset: .5, transform: "scale(1.95)" },
      { opacity: 1, offset: .79, transform: "scale(1.23)" }, { opacity: 0, transform: "scale(1.23)" }], 2750, 11500);
    for (const sign of [-1, 1]) {
      const arm = h("div", { style: { position: "absolute", top: "18px", left: sign < 0 ? "4px" : "22px",
        width: "6px", height: "14px", transformOrigin: "3px 2px" } },
        svg(`<svg width="6" height="14" shape-rendering="crispEdges">
          <path fill="#063c30" d="M0 0h6v10H0z"/><path fill="#dfab44" d="M0 7h6v2H0z"/>
          <path fill="#a4a0af" d="M0 9h6v4H5v1H1v-1H0z"/><path fill="#423d53" d="M1 12h1v2H1zm3 0h1v2H4z"/>
        </svg>`));
      caster.append(arm);
      cue(arm, [{ transform: "none" }, { transform: `rotate(${-sign * 153}deg)` }], 5700, reduced ? 1 : 1750);
      const orb = mote(arm, 1, 12);
      orb.style.boxShadow = "0 0 3px 2px #4effa3";
      cue(orb, [{ opacity: 0 }, { opacity: 1 }], 7300, 550);
    }
    const seal = h("div", { style: { position: "absolute", left: "57px", top: "8px", width: "62px", height: "62px",
      border: "1px solid #88ffc6", borderRadius: "50%", boxShadow: "0 0 5px #2bfa98, inset 0 0 4px #33e590", zIndex: 3 } });
    sky.append(seal);
    seal.append(svg('<svg width="60" height="60" fill="none" stroke="#a7ffcd" stroke-width=".6"><circle cx="30" cy="30" r="21"/><path d="M30 9L42 47 10 24H50L18 47Z"/></svg>'));
    for (let i = 0; i < 16; i++) mote(seal, 27 + 26 * Math.cos(i * Math.PI / 8), 27 + 26 * Math.sin(i * Math.PI / 8), i);
    cue(seal, [{ opacity: 0, transform: reduced ? "none" : "scale(.05)" }, { opacity: 1, offset: .3 },
      { opacity: 1, offset: .7 }, { opacity: 0, transform: reduced ? "none" : "rotate(280deg) scale(1.6)" }], 7500, 9000);
    for (let i = 0; i < 66; i++) {
      const star = mote(cosmos, i * 83 % 176, i * i * 13 % 122);
      star.style.opacity = String(.2 + i % 6 / 10);
    }
    const worlds = [planet(false), planet(true)];
    for (const [i, world] of worlds.entries()) {
      sky.append(world);
      const side = i ? 1 : -1;
      cue(world, [{ opacity: 0 }, { opacity: 1 }], 11100, 2700);
      if (reduced) cue(world, [{ opacity: 1 }, { opacity: 0 }], 29500, 2150).effect?.updateTiming({ fill: "forwards" });
      if (!reduced) cue(world, [
        { transform: `translate(${side * 57}px,-41px) scale(.48) rotate(${side * 40}deg)` },
        { transform: `translate(${side * 10}px,-6px) scale(.94) rotate(${side * 9}deg)`, offset: .7 },
        { transform: "none" },
      ], 11100, 14900);
      const cracks = svg(`<svg width="74" height="74" style="position:absolute;inset:0" fill="none" stroke="#ffbc57" stroke-width=".85">
        <path d="M0 34L22 39 38 34 52 41 74 35M38 34L32 18 40 0M38 34L23 51 26 74M52 41L49 60 62 74M52 41L60 22 74 18M22 39L9 17 0 16"/>
      </svg>`);
      cracks.setAttribute("filter", "drop-shadow(0 0 2px #ff3500)");
      world.append(cracks);
      cue(cracks, [{ opacity: 0 }, { opacity: 1 }], 26000, 2600);
    }
    if (!reduced) shatter(sky, worlds, event, elapsed);
    const magic = layer(1);
    magic.style.filter = "drop-shadow(0 0 2px #00e68b)";
    sky.append(magic);
    cue(magic, [{ opacity: 0 }, { opacity: 1 }], 9700, 1600);
    const lines = svg('<svg width="176" height="144" fill="none" stroke="#8bffbf" stroke-width=".8" shape-rendering="crispEdges"></svg>');
    magic.append(lines);
    const paths = [
      "M9 137l7-23-5 1 18-24-3 8 17-16 12 2L88 54",
      "M167 137l-12-29 6 2-19-26-10 5-19-18 3 7L88 54",
      "M0 43l16-7 13 10-4-7 20 15 13-4L88 54",
      "M176 25l-27 15 5-9-23 17-12-5L88 54",
      "M9 137l39-18-6 7 24-24 9 2L88 54",
      "M167 137l-30-22 4 9-29-24-7 1L88 54",
    ];
    paths.forEach((d, i) => {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", d);
      lines.append(path);
      const length = path.getTotalLength(), start = 500 + i * 1150;
      if (!reduced) {
        path.style.strokeDasharray = String(length);
        animate(path, [{ strokeDashoffset: length }, { strokeDashoffset: 0, offset: 2700 / (17100 - start) },
          { strokeDashoffset: 0, offset: .85 }, { strokeDashoffset: -length }], start, 17100 - start);
      }
      for (let j = 0; j < (reduced ? 3 : 12); j++) {
        const t = .1 + (j * 7 % 12) / 15;
        const { x, y } = path.getPointAtLength(length * t);
        const rune = mote(magic, x - 2, y - 3, i + j);
        if (!reduced) animate(rune, [{ opacity: 0 }, { opacity: 1, offset: .16 },
          { transform: `translate(${j % 2 ? 6 : -6}px,-10px)`, opacity: .9 },
          { transform: `translate(${i % 2 ? -9 : 9}px,-24px)`, opacity: 0 }],
        start + t * 2700 + Math.floor(j / 4) * 2900, 3900);
      }
    });
    const impact = layer(2);
    impact.style.background = "radial-gradient(ellipse 15px 59px at 50% 37.5%,#fffde2 5%,#ff711caa 35%,transparent 95%),radial-gradient(circle at 50% 37.5%,#fffed8 3%,#ff481899 10%,transparent 40%)";
    sky.append(impact);
    if (!reduced) {
      cue(impact, [{ opacity: 0 }, { opacity: 1, offset: .08 }, { opacity: .55, offset: .38 }, { opacity: 1, offset: .5 }, { opacity: 0 }], 25800, 7700);
      for (let i = 0; i < 3; i++) {
        const wave = h("div", { style: { position: "absolute", left: "48px", top: "14px", width: "80px", height: "80px",
          border: "1px solid #ffefd1", borderRadius: "50%", boxShadow: "0 0 3px #ff9957, inset 0 0 6px #ffe4ad" } });
        sky.append(wave);
        wave.style.zIndex = "3";
        cue(wave, [{ transform: "scale(.03)", opacity: 0 }, { transform: "scale(.22)", opacity: 1, offset: .05 },
          { transform: "scale(1.65)", opacity: .85, offset: .48 }, { transform: "scale(2.85)", opacity: 0 }],
          31600 + i * 245, 2100);
      }
      for (let i = 0; i < 48; i++) {
        const a = i * 2.4, r = 37 + i % 9 * 7;
        const ember = mote(impact, 88, 54, i % 4 === 0 ? i : undefined);
        animate(ember, [{ opacity: 0 }, { opacity: 1, offset: .12 },
          { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px) rotate(${i * 11}deg)`, opacity: 0 }],
        12900 + i * 41, 3200);
      }
    }
    if (reduced) cue(impact, [{ opacity: 0 }, { opacity: 1 }], 27000, 4000);
    const dawn = layer(6);
    dawn.style.background = "radial-gradient(circle at 50% 45%,white,#fffef8 70%,#f6f1df)";
    sky.append(dawn);
    cue(dawn, [{ opacity: 0 }, { opacity: 1 }], 32300, 2700);
    const creation = h("div", { style: { position: "absolute", left: "46px", top: "28px", width: "84px", height: "84px",
      borderRadius: "50%", background: "radial-gradient(circle at 32% 24%,#fff 20%,#fffdf6 47%,#f8ecd5 74%,#ccac78 98%)",
      boxShadow: "inset 2px 2px 4px white, inset -2px -3px 5px #fff9df, 0 0 3px #ffd265, 0 0 18px 5px #ffdf7888", overflow: "hidden" } },
      svg(`<svg width="84" height="84" viewBox="0 0 84 84">
        <defs><linearGradient id="seam" x2="1" y2=".45">
          <stop stop-color="#6e542d"/><stop offset=".24" stop-color="#edc675"/><stop offset=".46" stop-color="#725024"/>
          <stop offset=".7" stop-color="#c39848"/><stop offset=".86" stop-color="#fff2ad"/><stop offset="1" stop-color="#8f692f"/>
        </linearGradient></defs>
        <path fill="none" stroke="#89867e" stroke-width=".45" opacity=".7" d="M2 30L13 33 19 28 26 34 31 31 36 38 43 31 42 25 33 21 27 23 19 15 20 8M33 21L31 12 37 4M42 25L49 21 51 13 59 4M61 15L68 23 65 33 72 38 82 36M65 33L55 35 50 46 55 53 68 51 77 58M55 53L49 61 42 60 39 68M13 33L9 43 15 48 14 58 20 61 24 73M15 48L23 45 31 54M20 61L32 58 37 63M42 76L49 81"/>
        <path fill="url(#seam)" stroke="#967030" stroke-width=".6" d="M62 10L58 17 54 18 52 24 46 30 44 35 38 41 35 49 31 51 25 46 28 55 34 60 39 57 39 52 44 47 46 39 51 33 53 26 58 23Z M12 73L26 73 34 68 44 66 48 62 57 61 65 55 73 53 83 43 80 52 70 60 64 61 58 67 47 70 38 76 23 79Z"/>
        <path fill="none" stroke="#fff1ac" stroke-width="1" d="M30 54l4 3 3-1m6-18 4-7 5-5m-12 44 7-4 8-1m9-7 8-3"/>
      </svg>`));
    dawn.append(creation);
    if (!reduced) cue(creation.firstElementChild!, [
      { transform: "rotate(-145deg)" }, { transform: "rotate(-18deg)", offset: .5 }, { transform: "rotate(12deg)" },
    ], 35000, 7800).effect?.updateTiming({ easing: "cubic-bezier(.2,.6,.45,1)" });
    cue(creation, [{ opacity: 0, transform: reduced ? "none" : "scale(.02)" }, { opacity: 1, offset: .29, transform: "none" },
      { opacity: 1, offset: .82, transform: "none" }, { opacity: 0, transform: reduced ? "none" : "scale(1.28)" }], 35000, 7800);
    for (let i = 0; i < 38; i++) {
      const spark = mote(dawn, i * 47 % 176, i * 19 % 144);
      spark.style.filter = "drop-shadow(0 0 1px #c28421)";
      if (!reduced) cue(spark, [{ opacity: 0 }, { opacity: 1 }, { opacity: 0, transform: "translateY(-37px)" }], 33000 + i * 120, 6500);
    }
    event.onfinish = () => { sky.remove(); stopAudio?.(); };
  }

  return {
    /** `watching`: I'm in the Room and not on a Focus; otherwise it neither shows nor sounds for me, and one under way ends. */
    sync(r: Ritual | null, now: number, won: boolean, watching: boolean) {
      if (watching && r && r.started == null && now - r.at <= RITUAL_WINDOW) {
        if (!hint.isConnected) scene.append(hint);
      } else hint.remove();
      if (won !== golden) {
        golden = won;
        corners.querySelectorAll<HTMLElement>(":scope > i").forEach(dot => {
          dot.style.filter = won ? "hue-rotate(-100deg) drop-shadow(0 0 1px #d48c22)" : "drop-shadow(0 0 1px #00ed86)";
        });
        corners.querySelectorAll<HTMLElement>(":scope > div").forEach(ring => {
          ring.style.filter = won ? "drop-shadow(0 0 2px #dfaa41)" : "drop-shadow(0 0 2px #07af64)";
          ring.replaceChildren(svg(won ? gild(gate) : gate));
        });
      }
      if (started === r?.started) {
        if (started != null && (!watching || now - started >= RITUAL_LENGTH)) { stopAudio?.(); overlay?.remove(); }
        return;
      }
      stopAudio?.();
      overlay?.remove();
      started = r?.started;
      if (watching && started != null && now - started < RITUAL_LENGTH) play(Math.max(0, now - started));
    },
    dispose() {
      corners.remove();
      hint.remove();
      stopAudio?.();
      overlay?.remove();
    },
  };
}
