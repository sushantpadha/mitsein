// The short animations behind the menu after the tour: small looping scenes made of the game's own sprites. Each draws
// itself for a moment `t` (seconds into its loop), so with reduced motion one frame (`still`) stands for it.
import { fishArt } from "./content/fish-art";
import { h, svg } from "./dom";
import { bobber, lilypad, reeds, splash } from "./garden/garden-art";
import { characterSprite } from "./room-scene";

interface Demo {
  icon: string;
  secs: number;
  still: number;
  /** `draw` puts everything where it is at `t` and returns the caption. */
  build(): { el: HTMLElement; draw(t: number): string };
}
/** A sprite at x, y in the scene's px. */
const at = (el: Element, x: number, y: number) => h("span", { class: "demo-sprite", style: { left: `${x}px`, top: `${y}px` } }, el);
const move = (el: HTMLElement, x: number, y: number) => ((el.style.left = `${Math.round(x)}px`), (el.style.top = `${Math.round(y)}px`));
const mix = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, Math.max(0, k));

/** Cast, wait, a bite, three pulls while the fish is over the light patch, and the catch. */
const fishing: Demo = {
  icon: fishArt.carp,
  secs: 11,
  still: 4.75,
  build() {
    // The fish swims as sin(a), and is over the patch (sin = 0.4) at each of these.
    const REEL = 3.6, SPEED = 2.4, TAPS = [2.73, 6.695, 9.013].map((a) => REEL + a / SPEED), END = TAPS[2] + 0.5;
    const TIP = { x: 47, y: 13 }, FLOAT = { x: 88, y: 33 };
    const float = at(svg(bobber), 0, 0), splashes = at(svg(splash), FLOAT.x - 3, FLOAT.y - 1), prize = at(svg(fishArt.carp), 0, 0);
    const bang = h("b", { class: "demo-bang" }, "!");
    const line = svg(`<svg xmlns="http://www.w3.org/2000/svg" class="demo-line" viewBox="0 0 128 56"><path d="M27 27L${TIP.x} ${TIP.y}" stroke="#6b4429" stroke-width="1.5"/><path class="l" stroke="#fbf5ef" stroke-width="0.5" fill="none"/></svg>`);
    const string = line.querySelector(".l")!;
    const cat = characterSprite({ base: "cat", tint: "#f2c48d", head: "", face: "", neck: "scarf" });
    const scene = h("div", { class: "demo-pond" }, at(svg(lilypad), 106, 26), at(svg(lilypad), 62, 46), at(svg(reeds), 118, 14), at(svg(reeds), 34, 42), at(cat, 13, 17), line, splashes, float, prize, bang);
    const net = h("i", { class: "fish-net", style: { left: "56%", width: "22%" } }, h("i", { style: { width: "36%" } }));
    const shadow = h("span", { class: "fish-shadow" }, svg(fishArt.carp));
    const tap = h("span", { class: "demo-tap" }, "Tap!");
    const pips = [0, 1, 2].map(() => h("i"));
    const gauge = h("div", { class: "demo-gauge" }, h("div", { class: "fish-bar" }, net, shadow, tap), h("span", { class: "fish-pips" }, ...pips));
    return {
      el: h("div", {}, h("div", { class: "demo-view" }, scene), gauge),
      draw(t) {
        const caught = t > END, bite = t > 2.9 && t < REEL, reeling = t >= REEL && !caught;
        // The float flies out in an arc, bobs, and dips on a bite.
        const k = Math.min(1, t / 0.8);
        const dip = bite || reeling ? 2 + Math.round(Math.sin(t * 20)) : Math.round(Math.sin(t * 3) * 0.6);
        const x = mix(TIP.x, FLOAT.x, k), y = k < 1 ? mix(TIP.y, FLOAT.y, k) - 14 * Math.sin(Math.PI * k) : FLOAT.y + dip;
        move(float, x, y);
        float.hidden = caught;
        const up = Math.min(1, Math.max(0, (t - END) / 0.7));
        const px = mix(FLOAT.x - 6, 32, up), py = mix(FLOAT.y, 22, up) - 12 * Math.sin(Math.PI * up);
        move(prize, px, py);
        prize.hidden = !caught;
        const [lx, ly] = caught ? [px + 7, py + 2] : [x + 1, y];
        string.setAttribute("d", `M${TIP.x} ${TIP.y}Q${(TIP.x + lx) / 2} ${(TIP.y + ly) / 2 + (reeling || caught ? 0 : 6)} ${lx} ${ly}`);
        splashes.hidden = !((t > 0.8 && t < 1.2) || bite || (reeling && t % 0.6 < 0.3));
        bang.hidden = !bite;
        // The bar, as in the game: the fish swims to and fro, and a tap over the patch pulls it in.
        const a = Math.max(0, (Math.min(t, END) - REEL) * SPEED);
        gauge.classList.toggle("off", !reeling);
        shadow.style.left = `${50 + 40 * Math.sin(a)}%`;
        shadow.classList.toggle("left", Math.cos(a) < 0);
        const tapping = TAPS.some((s) => t >= s - 0.05 && t < s + 0.22);
        tap.hidden = !tapping;
        net.classList.toggle("on", tapping);
        pips.forEach((p, i) => p.classList.toggle("full", t >= TAPS[i]));
        if (t < 1) return "Press Cast to throw out your line.";
        if (t < 2.9) return "Now relax and wait for a bite.";
        if (bite) return "A bite! Tap to hook it.";
        return reeling ? "Tap whenever the fish swims over the light patch." : "You caught a carp! It goes into the Pantry for you all to share.";
      },
    };
  },
};

export const demos: Record<string, Demo> = { fishing };

/** The animation for `id`, looping until it leaves the page. */
export function demo(id: string): HTMLElement {
  const d = demos[id];
  const { el, draw } = d.build();
  const words = h("p", { class: "demo-words" });
  const root = h("div", { class: "tour-demo" }, h("div", { "aria-hidden": "true" }, el), words);
  const show = (t: number) => {
    const text = draw(t);
    if (words.textContent !== text) words.textContent = text;
  };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    show(d.still);
    return root;
  }
  const from = performance.now();
  const tick = () => {
    if (!root.isConnected) return;
    show(((performance.now() - from) / 1000) % d.secs);
    requestAnimationFrame(tick);
  };
  show(0);
  // By the next frame it is on the page.
  requestAnimationFrame(tick);
  return root;
}
