import { h, svg } from "./dom";
import { COUCH } from "./desk-layout";

function skyline() {
  const blocks: string[] = [];
  for (let i = 0, x = -3; x < 176; i++) {
    const w = 7 + i * 7 % 9, y = 16 + i * 17 % 11;
    const wall = ["#875376", "#ac6476", "#955675", "#714d71"][i % 4];
    blocks.push(`<path fill="${wall}" d="M${x} ${y}h${w}v16h-${w}zM${x+2} ${y}v-2h4v2z"/>
      <path fill="#583e66" d="M${x+w-3} ${y}h3v16h-3z"/>`);
    for (let u = 1; u < w - 4; u += 3) for (let v = y + 2; v < 31; v += 4) {
      const lit = (u * 7 + v + i) % 5 < 2;
      blocks.push(`<rect x="${x+u}" y="${v}" width="2" height="2" fill="${lit ? "#ffcd83" : "#513e63"}"/>`);
    }
    x += w;
  }
  return blocks.join("");
}

export function rooftop() {
  const bulbs = Array.from({ length: 13 }, (_, i) => {
    const x = 1 + i * 5, y = Math.round(1 + x * (62 - x) / 144);
    return `<path fill="#503854" d="M${x} ${y}v3h1v-3z"/><rect x="${x}" y="${y+2}" width="2" height="2" fill="${i%3 ? "#fff0ae" : "#ff9d68"}" style="filter:drop-shadow(0 0 1px #ffd25c)"/>`;
  }).join("");
  const art = `<svg width="176" height="144" shape-rendering="crispEdges">
  <defs>
    <linearGradient id="dusk" x2="0" y2="1">
      <stop stop-color="#99669c"/><stop offset=".35" stop-color="#f28791"/><stop offset=".7" stop-color="#ffb374"/><stop offset="1" stop-color="#ffdb98"/>
    </linearGradient>
    <pattern id="cement" width="44" height="28" patternUnits="userSpaceOnUse">
      <rect width="44" height="28" fill="#b77370"/>
      <path fill="#ae696a" d="M0 0h44v1H0zM0 14h44v1H0zM0 0h1v14H0zm22 14h1v14h-1zM9 6h2v1H9zm25 17h3v1h-3z"/>
      <path fill="#ca8275" d="M2 1h18v1H2zm22 14h12v1H24zM7 21h3v1H7z"/>
    </pattern>
  </defs>
  <rect width="176" height="36" fill="url(#dusk)"/>
  <circle cx="92" cy="16" r="8" fill="#fff5b7" style="filter:drop-shadow(0 0 5px #ffd280)"/>
  <path fill="#ffbc9c" d="M60 7h9V5h7v2h4v1H60zM109 10h9V8h6v2h7v1h-22zM37 14h7v-2h8v2h6v1H37z"/>
  <path fill="#ffe3ad" d="M79 17h11v1H79zm16-4h9v1h-9zm-31-5h12v1H64z"/>
  <path fill="#cc7987" d="M0 21h36v-6h5v4h13v-3h4v-5h4v9h7v-3h7v4h5v-2h16v-4h6v3h4v-6h5v4h5v3h12v-6h5v8h42v12H0z"/>
  ${skyline()}
  <path fill="#483756" d="M104 10h1v12h-1zm-3 2h7v1h-7zm1 2h5v1h-5zM7 19h13v2H7zm1 1h2v11H8zm9 0h2v11h-2zM5 7h2V5h4V4h5v1h4v2h2v12H5z"/>
  <path fill="#695074" d="M6 8h15v2H6zm0 4h15v1H6zm0 4h15v1H6z"/>
  <path fill="#f69a79" d="M20 7h2v11h-2zm-4-2h4v1h-4z"/>
  <path stroke="#503854" fill="none" d="M0 1Q31 15 62 1M122 4Q146 13 176 2"/>
  ${bulbs}
  <path fill="#503854" d="M121 2h2v30h-2zm51-1h2v30h-2z"/>
  <path fill="#ffcc98" d="M126 5h9v11h-9zM154 6h5v9h-5z"/>
  <path fill="#dd7469" d="M126 12h9v1h-9zm0 2h9v1h-9z"/>
  <path fill="#92c7ba" d="M140 7h3v2h4V7h3l3 4-3 2-1-2v7h-9v-7l-1 2-3-2z"/>
  <path fill="#79618a" d="M162 5h7v11h-3V9h-1v7h-3z"/>
  <path fill="#563952" d="M127 4h1v3h-1zm6 1h1v3h-1zm8 1h1v3h-1zm7 0h1v3h-1zm15-2h1v3h-1z"/>
  <rect y="36" width="176" height="108" fill="url(#cement)"/>
  <path fill="#945565" d="M0 29h176v10H0z"/>
  <path fill="#f5a275" d="M0 29h176v2H0z"/>
  <path fill="#713f58" d="M0 31h176v2H0zm0 6h176v2H0z"/>
  <path fill="#ffc28d" opacity=".18" d="M85 39h15l46 105H45z"/>
  <path fill="#633e5d" opacity=".3" d="M0 39h34L0 83zm176 0h-16l16 36zM0 144v-29l26 29zm176 0v-38l-32 38z"/>
  <g transform="translate(${COUCH.x-7} ${COUCH.feet-14})">
    <path fill="#713951" d="M0 0h80v25H0z"/>
    <path fill="#a64150" d="M1 1h78v22H1z"/>
    <path stroke="#f9b77f" fill="none" d="M2 3h76v18H2zM5 4v16m70-16v16M8 19h64"/>
    <path stroke="#ffe4a2" stroke-dasharray="1 2" d="M0 24h80M0 2h80"/>
  </g>
  <g transform="translate(26 92)" fill="none" stroke="#f3ad8f">
    <path d="M0 0h10v16H0zm0 5h10M0 11h10M5 0v5m0 6v5M0 0l2-4h6l2 4"/>
    <path d="M4 8h2m-4 5h1m4-10h1"/>
  </g>
  </svg>`;
  return h("div", { class: "bg", "aria-hidden": "true", style: { inset: "0", overflow: "hidden", pointerEvents: "none" } }, svg(art));
}

const plane = `<svg width="13" height="6" shape-rendering="crispEdges">
  <path fill="#674563" d="M0 0h2l2 2h7l2 2H2zM5 0h2l3 2H7zM4 6l3-3h3L6 6z"/>
  <path fill="#ffe0a1" d="M4 2h7v1H4zM0 0h1v1H0z"/>
</svg>`;
const pigeon = `<svg width="11" height="9" shape-rendering="crispEdges">
  <path fill="#493750" d="M2 0h4v3h2v1h3v2H9v1H3V6H1V1h1z"/>
  <path fill="#8d8aa6" d="M2 1h3v3h3v1h1v1H3V5H2z"/>
  <path fill="#4f867f" d="M2 3h3v1H2z"/><path fill="#26243f" d="M2 1h1v1H2zm3 3h2v1H5z"/>
  <path fill="#ffbc68" d="M0 2h2v1H0zm3 5h1v2H3zm3 0h1v2H6z"/>
  <path class="wing" fill="#635c83" d="M4 4h4v1h2v1H5z"/>
</svg>`;

export function rooftopVisits(root: HTMLElement, hear?: (name: string) => (() => void) | undefined) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stops: (() => void)[] = [];
  let companion: number | undefined;
  let count = 0;
  let timer = window.setTimeout(visit, 4500);
  function visit() {
    const bird = count++ % 2 === 0;
    timer = window.setTimeout(visit, count === 1 ? 13500 : 38000 + Math.random() * 44000);
    stops.length = 0;
    const x = count % 4 === 1 ? 105 : 48;
    arrive(bird, x);
    if (bird && Math.random() < .5) companion = window.setTimeout(() => arrive(true, x + 16), 320);
  }
  function arrive(bird: boolean, x: number) {
    if (document.hidden || !root.isConnected) return;
    const el = h("div", { style: { position: "absolute", left: "0", top: "0" } }, svg(bird ? pigeon : plane));
    root.append(el);
    const duration = bird ? 7200 : 12000;
    const path = bird ? [[x+32,-10,0],[x+9,12,.11],[x,20,.18],[x,20,.42],[x-3,18,.46],[x-6,20,.5],[x-6,20,.77],[x-23,8,.9],[x-43,-10,1]]
      : [[-14,12,0],[178,0,1]];
    const frames = path.map(([left, top, offset]) => ({ offset, transform: `translate(${left}px,${top}px)` }));
    const motion = el.animate(reduced ? [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }] : frames, { duration, fill: "both" });
    if (reduced) el.style.transform = bird ? `translate(${x}px,20px)` : "translate(80px,4px)";
    if (bird && !reduced) {
      const wing = el.querySelector<SVGElement>(".wing")!;
      wing.style.transformOrigin = "5px 5px";
      for (const delay of [0, 5500]) wing.animate([{ transform: "rotate(-60deg)" }, { transform: "rotate(25deg)" }],
        { duration: 115, iterations: 11, direction: "alternate", delay, easing: "steps(2)" });
    }
    const stop = hear?.(bird ? "rooftop-pigeon" : "rooftop-plane");
    if (stop) stops.push(stop);
    motion.onfinish = () => el.remove();
  }
  return () => {
    clearTimeout(timer);
    clearTimeout(companion);
    stops.forEach(stop => stop());
  };
}
