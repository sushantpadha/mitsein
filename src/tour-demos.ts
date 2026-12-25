// The short animations behind the menu after the tour: small looping scenes made of the game's own sprites. Each draws
// itself for a moment `t` (seconds into its loop), so with reduced motion one frame (`still`) stands for it.
import { furniture, gameBadges, spriteSize, towerArt, towerBlockArt } from "./assets";
import { produce, stages } from "./content/crop-art";
import { decorArt } from "./content/decor-art";
import { lanternStand, skyLantern } from "./content/festival-art";
import { fishArt } from "./content/fish-art";
import { goodsArt } from "./content/goods-art";
import { dishArt } from "./content/recipe-art";
import { h, svg } from "./dom";
import { animalArt, ball, heart, nest } from "./farm/animal-art";
import { bobber, flames, lilypad, pot, reeds, splash } from "./garden/garden-art";
import { art as hopArt, tiles } from "./hop/art";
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
/** How far `t` is from `a` to `b`, 0 to 1. */
const seg = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
/** The scene: 128 by 56 px, on the background `.demo-<name>` in style.css. */
const view = (name: string, ...els: (Node | HTMLElement)[]) => h("div", { class: "demo-view" }, h("div", { class: `demo-scene demo-${name}` }, ...els));
/** A sprite standing with its feet at `foot`. */
const stand = (markup: string, x: number, foot: number) => at(svg(markup), x, foot - spriteSize(markup).h);
const cat = () => characterSprite({ base: "cat", tint: "#f2c48d", head: "", face: "", neck: "scarf" });
const friend = () => characterSprite({ base: "octopus", tint: "#5fb7e5", head: "", face: "glasses", neck: "" });
/** Along an arc from a to b, `up` px high. */
const toss = (el: HTMLElement, a: [number, number], b: [number, number], k: number, up = 14) => move(el, mix(a[0], b[0], k), mix(a[1], b[1], k) - up * Math.sin(Math.PI * k));
/** A step's bounce while something walks. */
const step = (t: number, walking: boolean) => (walking && Math.floor(t * 6) % 2 ? 1 : 0);
/** The caption at `t`: each runs until its time, the last to the end. */
const says = (t: number, lines: [until: number, text: string][]) => (lines.find(([until]) => t < until) ?? lines[lines.length - 1])[1];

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
    const scene = view("pond", at(svg(lilypad), 106, 26), at(svg(lilypad), 62, 46), at(svg(reeds), 118, 14), at(svg(reeds), 34, 42), at(cat(), 13, 17), line, splashes, float, prize, bang);
    const net = h("i", { class: "fish-net", style: { left: "56%", width: "22%" } }, h("i", { style: { width: "36%" } }));
    const shadow = h("span", { class: "fish-shadow" }, svg(fishArt.carp));
    const tap = h("span", { class: "demo-tap" }, "Tap!");
    const pips = [0, 1, 2].map(() => h("i"));
    const gauge = h("div", { class: "demo-gauge" }, h("div", { class: "fish-bar" }, net, shadow, tap), h("span", { class: "fish-pips" }, ...pips));
    return {
      el: h("div", {}, scene, gauge),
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

/** Two turns at the Tower: a block out, and on top; then it wobbles. */
const tower: Demo = {
  icon: gameBadges.tower,
  secs: 10,
  still: 2.6,
  build() {
    const LAYERS = ["777777777777", "7777577777772", "77775775777727"], FOOT = 50, X = 58;
    const stack = h("span", { class: "demo-sprite demo-stack" }), block = at(svg(towerBlockArt), 0, 0), a = at(cat(), 32, 33), b = at(friend(), 82, 33);
    let shown = "";
    const build = (layers: string) => {
      if (shown === layers) return;
      const art = towerArt((shown = layers));
      stack.replaceChildren(svg(art));
      move(stack, X, FOOT - spriteSize(art).h);
    };
    return {
      el: view("lounge", stack, a, b, block),
      draw(t) {
        build(LAYERS[t < 3.6 ? 0 : t < 6.6 ? 1 : 2]);
        const turn = t < 3.8 ? 0 : 1, from = turn ? 3.8 : 0.8, layer = turn ? 7 : 4;
        const y = FOOT - 3 - (layer + 1) * 2, side = turn ? 1 : -1;
        const out = seg(t, from, from + 1.2), up = seg(t, from + 1.2, from + 2.8);
        move(block, mix(X + 3, X + 3 + side * 12, out) - side * 12 * up, mix(y, FOOT - 28 - turn * 2, up) - 6 * Math.sin(Math.PI * up));
        block.hidden = !(t > from && t < from + 2.8);
        a.style.translate = `0 ${turn ? 0 : step(t, t > 0.8 && t < 3.6)}px`;
        b.style.translate = `0 ${turn ? step(t, t < 6.6) : 0}px`;
        stack.style.rotate = t > 6.8 ? `${Math.round(Math.sin((t - 6.8) * 5) * 3) * Math.max(0, 1 - (t - 6.8) / 4)}deg` : "0deg";
        return says(t, [[2, "Pick a block and pull it out. Steady now."], [3.8, "Set it down on top, and it's your friend's turn."], [6.7, "They do the same, and the Tower gets a little taller."], [99, "And a little more wobbly. How high can you go?"]]);
      },
    };
  },
};

/** Desk Hop: up over a row of chairs and a runway of paper planes, with the Roomba behind. */
const hop: Demo = {
  icon: gameBadges.hop,
  secs: 9,
  still: 3.1,
  build() {
    const T = 16, kinds = ["carpet", "chairs", "carpet", "planes", "carpet", "chairs", "carpet", "carpet", "carpet"] as const;
    /** When each hop lands on the next row. What moves is timed to be clear of it. */
    const HOPS = [1.2, 2.2, 3.3, 4.2, 5.2, 6.1];
    const rows = kinds.map((k) => h("i", { class: "demo-row", style: { backgroundImage: tiles[k] } }));
    const movers = [{ row: 1, art: hopArt.chair, x: 140, v: -16 }, { row: 1, art: hopArt.chair, x: 70, v: -16 }, { row: 3, art: hopArt.plane, x: 112, v: 22 }, { row: 3, art: hopArt.plane, x: 50, v: 22 }, { row: 5, art: hopArt.chair, x: 60, v: -14 }, { row: 5, art: hopArt.chair, x: 130, v: -14 }].map((m) => ({ ...m, el: at(svg(m.art), 0, 0) }));
    const props = [{ row: 2, art: hopArt.plant, x: 24 }, { row: 4, art: hopArt.box, x: 88 }, { row: 6, art: hopArt.plant, x: 40 }].map((m) => ({ ...m, el: at(svg(m.art), 0, 0) }));
    const star = at(svg(hopArt.star), 0, 0), a = at(cat(), 0, 0), roomba = h("i", { class: "demo-roomba", style: { backgroundImage: tiles.roomba } }, svg(hopArt.roombaFace));
    return {
      el: view("hop", ...rows, ...props.map((x) => x.el), star, ...movers.map((x) => x.el), a, roomba),
      draw(t) {
        const n = HOPS.filter((at) => t >= at).length, k = n < HOPS.length ? seg(t, HOPS[n] - 0.22, HOPS[n]) : 0, row = n + k;
        const cam = mix(0, 4.6, seg(t, 1.2, 7)) * T, top = (r: number) => 56 - T * (r + 1.6) + cam;
        rows.forEach((el, i) => (el.style.top = `${Math.round(top(i))}px`));
        for (const m of movers) move(m.el, ((((m.x + m.v * t) % 152) + 152) % 152) - 24, top(m.row));
        for (const m of props) move(m.el, m.x, top(m.row));
        move(star, 60, top(4) + 4);
        star.hidden = t >= HOPS[3];
        move(a, 56, top(row) - 6 * Math.sin(Math.PI * k));
        roomba.style.top = `${Math.round(56 - 6 * seg(t, 0, 2) - 5 * seg(t, 6, 8.5))}px`;
        return says(t, [[2.1, "Hop your way across the office, one row at a time."], [4.3, "Watch out for rolling chairs and paper planes."], [6.2, "Pick up what you find on the way."], [99, "And keep moving, because the Roomba is right behind you."]]);
      },
    };
  },
};

/** Eight ball: aim, hold, let go, and one goes down. */
const pool: Demo = {
  icon: gameBadges.pool,
  secs: 9,
  still: 3.2,
  build() {
    const dot = (cls: string, colour: string) => h("i", { class: `demo-ball ${cls}`, style: `--ball:${colour}` });
    const white = dot("", "#f4f1e8"), yellow = dot("", "#f2c230"), stripe = dot("stripe", "#3c6fc4"), black = dot("", "#23222c");
    const pockets = [[4, 4], [64, 3], [124, 4], [4, 52], [64, 53], [124, 52]].map(([x, y]) => h("i", { class: "demo-pocket", style: { left: `${x}px`, top: `${y}px` } }));
    const aim = h("i", { class: "demo-aim" }), fill = h("i"), meter = h("div", { class: "demo-power" }, fill), hold = h("span", { class: "demo-hold" });
    // White, yellow and the pocket are on one line, so it is a straight pot.
    const W = [36, 41], Y = [84, 21], P = [124, 4], A = Math.atan2(Y[1] - W[1], Y[0] - W[0]);
    const place = (el: HTMLElement, x: number, y: number) => move(el, x - 3, y - 3);
    return {
      el: h("div", {}, view("felt", ...pockets, aim, stripe, black, yellow, white), h("div", { class: "demo-gauge" }, meter, hold)),
      draw(t) {
        const HIT = 4.7, power = t > 2.4 && t < 4.4 ? 1 - Math.abs((((t - 2.4) / 0.65) % 2) - 1) : t >= 4.4 && t < 6.5 ? 0.92 : 0;
        const run = 1 - (1 - seg(t, 4.4, HIT)) ** 1.2, roll = 1 - (1 - seg(t, HIT, 5.7)) ** 2, after = 1 - (1 - seg(t, HIT, 5.5)) ** 2;
        place(white, mix(W[0], Y[0] - 5.5 * Math.cos(A), run) + 10 * after, mix(W[1], Y[1] - 5.5 * Math.sin(A), run) - 4 * after);
        place(yellow, mix(Y[0], P[0], roll), mix(Y[1], P[1], roll));
        yellow.hidden = roll >= 0.99;
        place(stripe, 56, 14);
        place(black, 98, 40);
        const swing = mix(-0.5, 0, seg(t, 0.4, 1.9));
        aim.hidden = t >= 4.4;
        Object.assign(aim.style, { left: `${W[0]}px`, top: `${W[1]}px`, rotate: `${A + swing}rad` });
        fill.style.width = `${Math.round(power * 100)}%`;
        hold.textContent = t < 2.4 ? "" : t < 4.4 ? "Hold..." : t < 6.5 ? "Let go!" : "";
        return says(t, [[2.4, "Point at the table to line up your shot."], [4.4, "Hold to start the slider. It moves fast, so watch closely."], [5.8, "Let go at just the right moment to shoot."], [99, "Potted one of yours? Then it's your turn again."]]);
      },
    };
  },
};

/** A seed, the Room's Focus, and a carrot in the Pantry. */
const garden: Demo = {
  icon: produce.carrot,
  secs: 11,
  still: 7,
  build() {
    const kinds = ["tulip", "carrot", "tomato"] as const, xs = [40, 64, 88];
    const soils = xs.map((x) => h("i", { class: "demo-soil", style: { left: `${x - 2}px`, top: "32px" } }));
    const plants = xs.map(() => h("span", { class: "demo-sprite" })), a = at(cat(), 0, 0), picked = at(svg(produce.carrot), 0, 0), crate = stand(furniture.pantryCrate, 110, 34);
    const drops = [0, 1, 2].map(() => h("i", { class: "demo-drop" }));
    const clock = h("b", { class: "demo-tag" });
    const shown = ["", "", ""];
    return {
      el: view("grass", ...soils, ...plants, crate, a, ...drops, picked, clock),
      draw(t) {
        const planted = t >= 1.4, stage = t < 4.4 ? 0 : t < 5.4 ? 1 : t < 6.4 ? 2 : 3, taken = t > 8.4;
        plants.forEach((el, i) => {
          const markup = !planted || (i === 1 && taken) ? "" : stages[kinds[i]][stage];
          if (shown[i] !== markup) {
            shown[i] = markup;
            el.replaceChildren(...(markup ? [svg(markup)] : []));
          }
          if (markup) move(el, xs[i], 43 - spriteSize(markup).h);
        });
        const go = seg(t, 0, 1.2), x = mix(4, 44, go);
        move(a, x + 8 * seg(t, 7.6, 8.2), 14 + step(t, go < 1));
        const wet = t > 2 && t < 3.6;
        drops.forEach((d, i) => {
          d.hidden = !wet;
          move(d, 68 + i * 4, 26 + ((t * 24 + i * 5) % 12));
        });
        clock.hidden = !(t > 3.8 && t < 6.6);
        clock.textContent = `Focus ${25 - Math.round(25 * seg(t, 3.9, 6.4))}:00`;
        picked.hidden = !taken;
        toss(picked, [66, 26], [112, 22], seg(t, 8.4, 9.4));
        return says(t, [[1.9, "Pick a Plot and plant a seed."], [3.8, "Give it some water."], [6.6, "It grows while you and your friends focus."], [8.3, "When you come back for your Break, it's ripe."], [99, "Harvest it into the Pantry for all of you to use."]]);
      },
    };
  },
};

/** The animals come over; a pat, a ball, and an egg. */
const farm: Demo = {
  icon: animalArt("hen-1", "hen", "grown"),
  secs: 11,
  still: 3,
  build() {
    const cow = at(svg(animalArt("cow-1", "cow", "grown")), 0, 0), hen = at(svg(animalArt("hen-1", "hen", "grown")), 0, 0), sheep = at(svg(animalArt("sheep-1", "sheep", "full")), 98, 8);
    const a = at(cat(), 0, 0), love = at(svg(heart), 0, 0), toy = at(svg(ball), 0, 0), laid = at(svg(nest), 88, 40), egg = at(svg(goodsArt.egg), 0, 0);
    return {
      el: view("field", sheep, laid, cow, hen, a, toy, love, egg),
      draw(t) {
        const come = seg(t, 0.6, 2.2);
        move(a, 24, 22);
        cow.classList.add("flip");
        move(cow, mix(84, 44, come), 21 + step(t, come > 0 && come < 1));
        love.hidden = !(t > 2.5 && t < 4.2);
        move(love, 52, 16 - 6 * seg(t, 2.5, 4));
        // The hen fetches the ball and brings it back.
        const out = seg(t, 4.6, 5.4), chase = seg(t, 5, 6), back = seg(t, 6.2, 7.4), hx = mix(30, 100, chase) - 58 * back;
        move(hen, hx, 42 + step(t, (chase > 0 && chase < 1) || (back > 0 && back < 1)));
        hen.classList.toggle("flip", t > 6.1);
        if (back > 0) move(toy, hx - 4, 48);
        else toss(toy, [40, 34], [110, 48], out, 16);
        toy.hidden = t < 4.5 || t > 8;
        laid.hidden = t < 7.8;
        egg.hidden = t < 9;
        toss(egg, [88, 34], [28, 10], seg(t, 9, 9.9));
        return says(t, [[2.4, "Walk up, and the animals come over to say hello."], [4.4, "Tap one to give it a pat."], [7.7, "Throw a ball, and it comes running back with it."], [99, "While your Room focuses, they'll have eggs, milk and wool for you."]]);
      },
    };
  },
};

/** Two things in the pot, a wait, and a Dish shared. */
const cooking: Demo = {
  icon: dishArt["dish-garden-soup"],
  secs: 9,
  still: 6.6,
  build() {
    const fire = stand(furniture.campfire, 56, 48), lick = stand(flames, 56, 41), kettle = stand(pot, 57, 39);
    const one = at(svg(produce.carrot), 0, 0), two = at(svg(produce.tomato), 0, 0), dish = at(svg(dishArt["dish-garden-soup"]), 0, 0);
    const a = at(cat(), 30, 28), b = at(friend(), 84, 28), puffs = [0, 1, 2].map(() => h("i", { class: "demo-puff" })), love = at(svg(heart), 89, 16);
    return {
      el: view("dusk", fire, lick, a, b, one, two, kettle, ...puffs, dish, love),
      draw(t) {
        toss(one, [36, 20], [60, 30], seg(t, 0.8, 1.6));
        toss(two, [36, 20], [62, 30], seg(t, 2, 2.8));
        one.hidden = t < 0.3 || t > 1.6;
        two.hidden = t < 1.7 || t > 2.8;
        lick.style.translate = `0 ${Math.floor(t * 5) % 2}px`;
        puffs.forEach((p, i) => {
          p.hidden = !(t > 3 && t < 5.4);
          move(p, 60 + i * 4, 28 - ((t * 9 + i * 5) % 14));
        });
        dish.hidden = t < 5.4;
        const give = seg(t, 6.8, 7.7);
        if (give > 0) toss(dish, [57, 14], [84, 40], give, 8);
        else move(dish, 57, mix(28, 14, seg(t, 5.4, 6)));
        love.hidden = t < 7.8;
        return says(t, [[3, "Drop two or three things from the Pantry into the pot."], [5.4, "Let it bubble for a moment."], [6.8, "It's Garden soup! There are many more recipes to discover."], [99, "Keep your Dish, or serve it to a friend."]]);
      },
    };
  },
};

/** Written in the evening, read in the morning. */
const letters: Demo = {
  icon: furniture.envelope,
  secs: 10,
  still: 7.4,
  build() {
    const box = stand(furniture.mailbox, 60, 46), a = at(cat(), 0, 0), b = at(friend(), 0, 0), post = at(svg(furniture.envelope), 0, 0), gift = at(svg(produce.strawberry), 0, 0);
    const night = h("i", { class: "demo-night" }), sun = h("i", { class: "demo-sun" }), love = at(svg(heart), 0, 0);
    return {
      el: view("grass", sun, box, a, b, night, post, gift, love),
      draw(t) {
        const come = seg(t, 0, 1.2), leave = seg(t, 3.4, 4.6), friendIn = seg(t, 6, 7);
        move(a, mix(8, 40, come) - 60 * leave, 30 + step(t, come < 1 || (leave > 0 && leave < 1)));
        move(b, mix(134, 78, friendIn), 30 + step(t, friendIn > 0 && friendIn < 1));
        const drop = seg(t, 2.6, 3.3), open = seg(t, 7.1, 7.8);
        gift.hidden = !((t > 1.3 && t < 2.5) || t > 7.9);
        post.hidden = !((t > 1.3 && t < 3.3) || t > 7.1);
        if (t < 5) {
          toss(post, [44, 18], [61, 36], drop, 6);
          move(gift, 45, mix(6, 16, seg(t, 1.7, 2.4)));
        } else {
          toss(post, [61, 36], [82, 18], open, 6);
          move(gift, 83, mix(16, 4, seg(t, 7.9, 8.4)));
        }
        night.style.opacity = String(0.75 * Math.min(1, seg(t, 3.6, 4.6), 1 - seg(t, 5.2, 6)));
        // It comes up from behind the meadow, which starts 12 px down.
        const rise = Math.round(mix(13, 1, seg(t, 5.2, 6.6)));
        sun.style.top = `${rise}px`;
        sun.style.clipPath = `inset(0 0 ${Math.max(0, rise - 2)}px)`;
        love.hidden = t < 8.6;
        move(love, 96, 20);
        return says(t, [[3.4, "Write a friend a Letter, and tuck in something nice."], [5.4, "It waits in the Mailbox overnight."], [7, "In the morning, it's there for them to open."], [99, "What a lovely way to start the day."]]);
      },
    };
  },
};

/** The snail arrives, and a trade. */
const merchant: Demo = {
  icon: furniture.merchant,
  secs: 9,
  still: 5.6,
  build() {
    const snail = at(svg(furniture.merchant), 0, 0), a = at(cat(), 0, 0);
    const pay = (["pumpkin", "carrot"] as const).map((k) => at(svg(produce[k]), 0, 0)), lamp = at(svg(decorArt["lamp-mushroom"]), 0, 0), size = spriteSize(decorArt["lamp-mushroom"]);
    return {
      el: view("grass", snail, a, ...pay, lamp),
      draw(t) {
        const come = seg(t, 0, 2.4);
        move(snail, mix(-30, 20, come), 24 + step(t / 3, come < 1));
        move(a, mix(130, 72, seg(t, 1.2, 2.6)), 31 + step(t, t > 1.2 && t < 2.6));
        pay.forEach((el, i) => {
          const k = seg(t, 3.2 + i * 0.6, 4 + i * 0.6);
          el.hidden = t < 2.8 || k >= 1;
          toss(el, [72 + i * 10, 18], [30, 32], k);
        });
        lamp.hidden = t < 5;
        if (t < 7) toss(lamp, [32, 30], [76, 30 - size.h], seg(t, 5, 5.8));
        else toss(lamp, [76, 30 - size.h], [104, 47 - size.h], seg(t, 7, 7.7), 5);
        return says(t, [[2.7, "On Wednesdays and Thursdays, the Merchant comes to visit."], [4.9, "Offer a few things from your Pantry."], [6.9, "You get a decoration in return."], [99, "Put it up wherever you think it looks best."]]);
      },
    };
  },
};

/** Lantern Night: everyone lets one go. */
const festivals: Demo = {
  icon: skyLantern,
  secs: 9,
  still: 5.5,
  build() {
    const booth = stand(lanternStand, 55, 50), a = at(cat(), 26, 36), b = at(friend(), 86, 36), stars = [[12, 8], [40, 5], [70, 11], [101, 6], [118, 15], [54, 18]].map(([x, y]) => h("i", { class: "demo-star", style: { left: `${x}px`, top: `${y}px` } }));
    const far = [[18, 0.2], [66, 1.4], [106, 0.8]].map(([x, d]) => ({ x, d, el: at(svg(skyLantern), 0, 0) })), mine = at(svg(skyLantern), 0, 0), theirs = at(svg(skyLantern), 0, 0);
    const wish = h("b", { class: "demo-tag" }, "I wish...");
    return {
      el: view("night", ...stars, ...far.map((f) => f.el), booth, a, b, mine, theirs, wish),
      draw(t) {
        far.forEach(({ x, d, el }) => {
          el.style.opacity = "0.5";
          move(el, x + 3 * Math.sin(t + d * 4), 34 - ((t + d * 5) * 6) % 48);
        });
        wish.hidden = !(t > 0.8 && t < 2.6);
        move(mine, 30 + 5 * Math.sin(t) * seg(t, 2.6, 4), mix(26, -12, seg(t, 2.6, 7.4)));
        move(theirs, 90 - 5 * Math.sin(t) * seg(t, 4, 5), mix(26, -12, seg(t, 3.8, 8.6)));
        return says(t, [[2.6, "Every weekend there's something to celebrate. On Lantern Night, you make a wish."], [5.4, "Let your lantern go, and watch your friends' lanterns join it."], [99, "The Room keeps something to remember each festival by."]]);
      },
    };
  },
};

/** The tome opens on what has been found, and one more turns up. */
const collection: Demo = {
  icon: furniture.book,
  secs: 8,
  still: 5,
  build() {
    const book = at(svg(furniture.book), 0, 0), runes = at(svg(furniture.tomeRunes), 53, 40), a = at(cat(), 0, 0);
    const finds = [produce.tomato, fishArt.goldfish, dishArt["dish-omelette"], goodsArt.wool, fishArt.koi, produce.grape].map((art, i) => {
      const { w, h: tall } = spriteSize(art), el = h("span", { class: "demo-find" }, svg(art));
      el.style.left = `${[6, 26, 6, 84, 104, 104][i]}px`;
      el.style.top = `${[4, 18, 34, 6, 22, 38][i]}px`;
      el.style.width = `${w}px`;
      el.style.height = `${tall}px`;
      return el;
    });
    return {
      el: view("study", runes, book, a, ...finds),
      draw(t) {
        move(book, 58, 20 + Math.round(Math.sin(t * 2)));
        move(a, 56, mix(58, 41, seg(t, 0, 0.8)));
        finds.forEach((f, i) => {
          f.style.opacity = String(seg(t, 0.8 + i * 0.25, 1.2 + i * 0.25));
          f.classList.toggle("unknown", i === 4 && t < 4.6);
          f.classList.toggle("fresh", i === 4 && t >= 4.6 && t < 6);
        });
        return says(t, [[3, "The tome remembers everything you've found together."], [4.6, "Some pages are still a mystery, with a hint to help you."], [99, "Find it, and your name goes down next to it."]]);
      },
    };
  },
};

/** Football: pull back, let go, and the ball goes in off the side. */
const football: Demo = {
  icon: gameBadges.flick,
  secs: 9,
  still: 2.6,
  build() {
    const man = (team: string) => h("i", { class: `demo-man ${team}` });
    const me = man("red"), others = [["red", 14, 28], ["red", 40, 13], ["blue", 112, 34], ["blue", 86, 44], ["blue", 97, 26]].map(([team, x, y]) => ({ el: man(team as string), x: x as number, y: y as number }));
    const ball = h("i", { class: "demo-football" }), pull = h("i", { class: "demo-pull" }), tip = h("i", { class: "demo-tip" }), cheer = h("b", { class: "demo-goal" }, "GOAL!");
    // In line: my player, the ball, the side it comes off, and the goal.
    const M = [34, 43], B = [54, 30], S = [91, 5.5], G = [128, 30], A = Math.atan2(S[1] - B[1], S[0] - B[0]);
    const put = (el: HTMLElement, x: number, y: number, r: number) => move(el, x - r, y - r);
    return {
      el: view("pitch", h("i", { class: "demo-grass" }), h("i", { class: "demo-net left" }), h("i", { class: "demo-net" }), ...others.map((o) => o.el), pull, tip, me, ball, cheer),
      draw(t) {
        const HIT = 4.2, len = t < 4 ? 14 * seg(t, 1.2, 2.8) : 0, run = seg(t, 4, HIT), on = 1 - (1 - seg(t, HIT, 5)) ** 2;
        for (const o of others) put(o.el, o.x, o.y, 4);
        const c = Math.cos(A), s = Math.sin(A);
        put(me, mix(M[0], B[0] - 6 * c, run) + 6 * c * on, mix(M[1], B[1] - 6 * s, run) + 6 * s * on, 4);
        const k = 1 - (1 - seg(t, HIT, 5.9)) ** 1.4;
        put(ball, k < 0.5 ? mix(B[0], S[0], k * 2) : mix(S[0], G[0] - 5, k * 2 - 1), k < 0.5 ? mix(B[1], S[1], k * 2) : mix(S[1], G[1] - 2, k * 2 - 1), 2);
        pull.hidden = tip.hidden = len <= 0;
        Object.assign(pull.style, { left: `${M[0]}px`, top: `${M[1]}px`, width: `${len + 4}px`, rotate: `${A + Math.PI}rad` });
        put(tip, M[0] - (len + 4) * c, M[1] - (len + 4) * s, 2);
        me.classList.toggle("on", t < 4);
        cheer.hidden = t < 5.9;
        return says(t, [[1.2, "On your turn, pick any one of your players."], [3.4, "Pull back, just like a slingshot. Further back means a harder shot."], [4.4, "Let go, and off they run!"], [5.9, "You can bounce the ball off the sides and corners."], [99, "Goal! First to three wins, so gather your team."]]);
      },
    };
  },
};

/** Othello: a move traps two pieces and turns them over, then the mark waits on the table. */
const gamesTable: Demo = {
  icon: furniture.gamesTable,
  secs: 8,
  still: 4.5,
  build() {
    const x = (i: number) => 19 + i * 18;
    const cells = [0, 1, 2, 3, 4].map((i) => at(h("i", { class: "demo-cell" }), x(i), 4));
    const mine = [0, 1, 2, 3].map((i) => at(cat(), x(i) + 1, 5));
    const theirs = [1, 2].map((i) => at(friend(), x(i) + 1, 5));
    const dot = at(h("i", { class: "demo-dot" }), x(3) + 6, 10);
    const mark = at(h("b", { class: "demo-mark" }, "!"), 74, 25);
    return {
      el: view("games-table", ...cells, ...mine, ...theirs, dot, stand(furniture.gamesTable, 55, 52), mark),
      draw(t) {
        dot.hidden = t >= 2.5;
        mine[3].hidden = t < 2.5;
        for (const i of [1, 2]) mine[i].hidden = !(theirs[i - 1].hidden = t >= 3.3);
        mark.hidden = t < 5.4;
        return says(t, [[2.5, "Pick a spot that traps your friend's pieces."], [5.4, "They turn over, and they're yours."], [99, "Then get on with your day. A mark on the table tells your friend it's their turn."]]);
      },
    };
  },
};

export const demos: Record<string, Demo> = { "games-table": gamesTable, football, tower, hop, pool, garden, farm, fishing, cooking, letters, merchant, festivals, collection };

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
