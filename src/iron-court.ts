import { INK } from "./outline";

/** The outline's near-black, written so that `gild` leaves it dark. */
const EDGE = INK.toUpperCase();

export const courtArt = `<svg xmlns="http://www.w3.org/2000/svg" width="176" height="144" shape-rendering="crispEdges">
<defs>
  <pattern id="ashlar" width="24" height="10" patternUnits="userSpaceOnUse">
    <rect width="24" height="10" fill="#100f1a"/>
    <path fill="#292838" d="M0 0h10v3H9v1H0zm11 0h12v4H11zM0 5h4v4H0zm5 0h12v4H6V8H5zm13 1h1V5h5v4h-6z"/>
    <path stroke="#403f52" d="M0 .5h6m6 0h8M6 5.5h5"/>
  </pattern>
  <pattern id="slate" width="16" height="12" patternUnits="userSpaceOnUse">
    <rect width="16" height="12" fill="#0e0f18"/>
    <path fill="#1b1b29" d="M0 0h15v11H0z"/><path fill="#272738" d="M0 0h15v1H1v9H0z"/>
  </pattern>
  <g id="wing">
    <path fill="#201d30" d="M42 34V11l9-10 9 10v23z"/>
    <path fill="#343955" d="M44 31V12l7-8 7 8v19z"/>
    <path fill="#8792b3" d="M44 23l5-8 3 4 6-8v20H44z"/>
    <path fill="#414766" d="M44 26l5-8 2 5 6-8 1 4v12H44z"/>
    <path fill="#171c31" d="M44 25l3-4 3 7 4-5 4 3v6H44z"/>
    <path fill="#272338" d="M50 5h2v27h-2zM44 13h14v1H44z"/>
    <path fill="#998898" d="M41 32h20v2H41z"/>
    <path fill="#c38438" d="M63 3h11v26l-6 5-5-5z"/>
    <path fill="#06362f" d="M64 4h9v24l-5 4-4-4z"/>
    <path fill="#ffe09a" d="M62 2h13v2H62zm7 9h-2v2h-2v5h2v2h4v-2h-3v-2h-1v-3h2z"/>
    <path fill="#6b392d" d="M72 42v-3h3V29h-3v-2h8v2h-3v10h3v3z"/>
    <path fill="#f4b852" d="M75 29h1v11h-3v1h6v-1h-3V29zm-3-3h8v2h-8z"/>
    <path fill="#fff1b0" d="M73 26v-4h2v4zm4 0v-6h2v6z"/>
    <path fill="#ff9a3c" d="M73 21v-3h2v3zm4-2v-3h2v3z"/>
  </g>
  <pattern id="runner" width="20" height="16" patternUnits="userSpaceOnUse">
    <rect width="20" height="16" fill="#491427"/>
    <path fill="#813145" d="M8 8l2-2 2 2-2 2zM0 0h2v2H0z"/>
  </pattern>
</defs>
<rect width="176" height="144" fill="url(#slate)"/>
<rect width="176" height="38" fill="url(#ashlar)"/>
<path fill="#211e30" d="M0 35h176v4H0z"/>
<path fill="#89502c" d="M76 38h24v106H76z"/>
<rect x="78" y="38" width="20" height="106" fill="url(#runner)"/>
<use href="#wing"/><use href="#wing" transform="translate(176) scale(-1 1)"/>
<g transform="translate(-44 1) scale(1.5)">
<path fill="#d09347" d="M82 1h12v12H82z"/>
<path fill="#392338" d="M83 2h10v10H83z"/>
<path fill="#928194" d="M85 4l2 2h2l2-2v5h-6z"/>
<path fill="#fff0b9" d="M86 7h1v1h-1zm3 0h1v1h-1zm-4 3h6v1h-6z"/>
</g>
</svg>`;

export function visor(base: string, side = false) {
  if (side) return `<svg width="16" height="16" shape-rendering="crispEdges"><g transform="translate(0 ${base === "octopus" ? -1 : 0})">
    <path fill="#181828" d="M7 6l5-2 3 4v3l-4 1-4-3z"/>
    <path fill="#575568" d="M8 6l4-1 2 2h-4zm2 3h4v1l-3 1z"/>
    <path fill="#89ffd1" d="M10 7l3 1v1h-2z"/>
    <path fill="#b5b5c6" d="M8 6h2v1H8z"/>
  </g></svg>`;
  const x = base === "cat" ? 1 : 2, y = base === "octopus" ? 3 : 4;
  return `<svg width="16" height="16" shape-rendering="crispEdges"><g transform="translate(${x} ${y})">
    <path fill="#181828" d="M0 2l6-2 6 2v4L6 9 0 6z"/>
    <path fill="#575568" d="M1 2l5-2 5 2v1H1zM2 6l3-1h2l3 1-4 2z"/>
    <path fill="#b5b5c6" d="M1 2h3v1H1zm5-1h1v5H6zm3 1h2v1H9z"/>
    <path fill="#89ffd1" d="M2 3l3 1v1H3zm8 0L7 4v1h2z"/>
    <path fill="#ffca69" d="M5 5h2v1H5z"/>
  </g></svg>`;
}

/** In place of the Couch. It can be used, so it has the bold dark edge (outline.ts), drawn with a filter as its shape is made of paths. */
export const throne = `<svg width="66" height="48" data-edge="bold" style="margin-top:-24px;filter:drop-shadow(1px 0 ${EDGE}) drop-shadow(-1px 0 ${EDGE}) drop-shadow(0 1px ${EDGE}) drop-shadow(0 -1px ${EDGE})" shape-rendering="crispEdges">
<defs>
  <pattern id="velvet" width="10" height="10" patternUnits="userSpaceOnUse">
    <rect width="10" height="10" fill="#07372f"/>
    <path fill="#0c4a3c" d="M0 5l5-5 5 5-5 4z"/>
    <path fill="#b57936" d="M4 4h2v2H4z"/>
  </pattern>
  <g id="arm">
    <path fill="#17131e" d="M2 46V31h3V9l4-6 4 6v6h6L33 3v42H9v3H3z"/>
    <path fill="#8b4c25" d="M6 36V10l3-5 3 5v7h7L33 5v4L21 20H11v16z"/>
    <path fill="#ffce6e" d="M7 11l2-5 2 5H9v20H7zm4 6h9L33 5v2L20 18h-9z"/>
    <path fill="#46303a" d="M3 33h6v13H3z"/>
    <path fill="#c78b3d" d="M1 31h10v5H1zM3 37h2v8H3z"/>
    <path fill="#ffe39a" d="M1 31h10v1H1zm4-3h2v2H5z"/>
    <path fill="#10544a" d="M4 33l2-2 2 2-2 2z"/>
  </g>
</defs>
<use href="#arm"/><use href="#arm" transform="translate(66) scale(-1 1)"/>
<path fill="url(#velvet)" d="M12 35V20h9L33 9l12 11h9v15z"/>
<path fill="#96602e" d="M26 5l5 1 1-6 3 6 4-3-2 7h-8z"/>
<path fill="#ffe395" d="M31 4h2v4h-2zm-2 5h7v1h-7z"/>
<path fill="#05241f" d="M10 35h46v8H10z"/>
<path fill="#11614d" d="M10 36h46v4H10z"/>
<path fill="#22816a" d="M11 36h11v1H11zm13 1h14v1H24zm17-1h12v1H41z"/>
<path fill="#0b302b" d="M14 26h3v1h-3zm2 1h3v1h-3zm29-5h2v2h-2zm-6 10h3v1h-3z"/><path fill="#643723" d="M7 16h2v2H7zm50 10h2v2h-2z"/>
<path fill="#ae7134" d="M9 43h48v2H9z"/>
<path fill="#ffcf73" d="M10 43h46v1H10z"/>
</svg>`;

const ivory: Record<string, string> = {
  "#100f1a": "#c99e67", "#292838": "#fff5d9", "#403f52": "#ffffff",
  "#0e0f18": "#ddc397", "#1b1b29": "#fff9eb", "#272738": "#ffffff",
  "#211e30": "#bc8946", "#491427": "#f4daa1", "#813145": "#fffbea",
  "#06362f": "#fff9e2", "#ffe09a": "#ba792e", "#201d30": "#b88342",
  "#343955": "#9bd4ee", "#8792b3": "#ffffff", "#414766": "#c1deeb",
  "#171c31": "#8eb9cc", "#272338": "#d9ab60", "#998898": "#fffbe9",
  "#17131e": "#a37032", "#07372f": "#ffeac4", "#0c4a3c": "#fffefa",
  "#05241f": "#c89c57", "#11614d": "#fff2cf", "#22816a": "#ffffff",
  "#0b302b": "#dfb773", "#46303a": "#e2b369", "#643723": "#ffdf94",
  "#181828": "#b57d35", "#575568": "#fffdf2", "#b5b5c6": "#ffe8a2",
  "#89ffd1": "#5d463b", "#ffca69": "#ffffff", "#392338": "#c69041",
  "#020710": "#fffcea", "#10544a": "#fff7db", "#087655": "#be883e", "#64ffb5": "#ffe289", "#17d995": "#ffcd68",
};

export function gild(art: string) {
  return art.replace(/#[a-f0-9]{6}/g, color => ivory[color] ?? color);
}

export const monarch = `<svg width="32" height="36" viewBox="0 0 32 36" shape-rendering="crispEdges">
  <path fill="#181828" d="M2 34l4-17 4-3V7h12v7l4 3 4 17z"/>
  <path fill="#07372f" d="M4 33l4-15 8 4 8-4 4 15z"/>
  <path fill="#0c4a3c" d="M7 32l4-11 3 2-2 9zm13 0-2-9 3-2 4 11z"/>
  <path fill="#ffce65" d="M7 18l9 4 9-4v2l-9 5-9-5zM8 10V2l5 4 3-6 3 6 5-4v8z"/>
  <path fill="#181828" d="M7 9l9-3 9 3v8l-9 5-9-5z"/>
  <path fill="#575568" d="M8 10l8-3 8 3v3l-8-2-8 2zm1 5 7 2 7-2v2l-7 4-7-4z"/>
  <path fill="#89ffd1" d="M9 12l5 1v2l-4-1zm14 0-5 1v2l4-1z"/>
  <path fill="#b5b5c6" d="M15 8h2v9h-2z"/>
</svg>`;

export function court(won: boolean) {
  const windows = [51, 125].map((x, i) => `<g transform="translate(${x} 11)" style="filter:drop-shadow(0 0 2px ${i ? "#ffae85" : "#79ffff"})">
    <circle r="4" fill="${i ? "#f48369" : "#439cec"}"/>
    <path fill="${i ? "#ffe498" : "#81ffd8"}" d="M-3-2h4v2h-2v2h-1v-3h-1zM1 1h2v1H1z"/>
    <path fill="#fff" d="M-2-3h4v1h-4z"/>
  </g>`).join("");
  if (!won) return courtArt.replace("</svg>", windows + "</svg>");
  return gild(courtArt.replace(/<path fill="#928194"[^]*?<\/g>/, monarch.replace('width="32" height="36"', 'x="83" y="2" width="10" height="10"') + "</g>"));
}
