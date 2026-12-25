// Football's game screen: the lobby, the pitch (pick a player, pull back, let go; watch the roll) and the winner screen.
// One screen for every Member in the Room: players flick, the rest watch. It reads the state and calls `actions`; the
// launcher keeps the match moving. The pitch is a canvas drawn pixel by pixel at its own size and scaled to fit.
//
// Layout spec. Size: the drawing is 284 by 172 (the 240 by 136 pitch, a 22 by 18 px margin of stands, goals and nets),
// shown at the largest crisp scale that fits, upright (172 by 284) on a tall screen so it fills a phone.
// Placement: the board on top (Red, the flick count, Blue) the pitch in the middle, and a two-line
// bar under it: the status (also what just happened) beside the strength meter, then the keys and End. Labels: "Red 2 – 1 Blue", "Flick 12", "Alice flicks…", "Your flick. Pick one of your
// players, then pull back and let go.", and "Goal!" over the pitch.
import { h } from "../dom";
import type { SoundId } from "../sound-policy";
import { paused, shotNews, teamName, type Available, type Team } from "../team-match";
import { endButton, matchStrip, stripShow, teamLobby, teamOver, teamTag } from "../team-match-ui";
import type { RoomView } from "../view-model";
import { aimToward, BALL, dirOf, FRAME_EVERY, GY0, GY1, numberOf, PLAYERS, pullLength, radiusOf, inside, roll, strengthOfPull, teamOfId, TUNING, type Aim, type Body, type Rolled } from "./physics";
import { flickView, shotsOf, type FlickView, type RawFlick, type RawShot } from "./play";
import "./flick.css";

const P = TUNING.pitch;
/** The drawing's margin round the pitch: stands, goals and nets. */
const MX = 22, MY = 18;
const W = P.w + 2 * MX, H = P.h + 2 * MY;
/** The most of a roll one drawn frame may cover, in ms: 25 frames a second at full speed. */
const SLOWEST_FRAME = 40;
/** A touch target round each of my players, in CSS px (at least 40 across). */
const TOUCH = 20;

const INK = "#16120f";
const TEAM = { red: { base: "#d6453c", alt: "#f4f1e8" }, blue: { base: "#3c6fc4", alt: "#f4f1e8" } } as const;
const GOLD = "#ffe08a";
const DIGITS: Record<number, string[]> = { 1: [".#.", "##.", ".#.", ".#.", "###"], 2: ["###", "..#", "###", "#..", "###"], 3: ["###", "..#", "###", "..#", "###"] };

/** What a screen reader hears of the pitch. It says nothing of where a flick will land. */
export const pitchWords = (score: Record<Team, number>) => `Table Football pitch. Red ${score.red}, Blue ${score.blue}.`;

export interface FlickActions {
  join(team: Team | null): Promise<void>;
  start(): Promise<void>;
  shoot(state: RawFlick, pid: number, aim: Aim): Promise<void>;
  again(): Promise<void>;
  end(): Promise<void>;
  addTime(): Promise<void>;
  /** The server's clock. */
  now(): number;
  back(): void;
  hear(sound: SoundId, by: string): void;
}
export interface FlickScreen {
  el: HTMLElement;
  update(view: RoomView, state: RawFlick, available: Available): void;
  close(): void;
}

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const hash = (x: number, y: number) => {
  let n = (x * 374761393 + y * 668265263) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

const inNet = (x: number, y: number) => y > GY0 && y < GY1 && (x < 0 ? x > -TUNING.goal.depth : x > P.w && x < P.w + TUNING.goal.depth);

export function flickScreen(o: { me: string; actions: FlickActions }): FlickScreen {
  const { actions } = o;
  let view: RoomView | undefined;
  let state: RawFlick = {};
  let available: Available = () => true;
  let fv: FlickView = flickView(null, o.me);
  /** My pick for the flick under way: the player, and the aim (tenths of a degree, strength). */
  let sel: number | null = null;
  let aim: Aim | null = null;
  /** A pull under way: what holds it, and the point it is measured from (the player, or where a finger first went down). */
  let drag: { by: number; anchor: { x: number; y: number } } | null = null;
  let sending = false;
  let sentKey = "";
  let message = "";
  let turnKey = "";
  let shown: number | undefined;
  let phase: string | undefined;
  let upright = false;
  let reveal: { shot: RawShot & { k: number }; rolled: Rolled; from: number; until: number; settled: number; heard: number; last: Record<string, number> } | null = null;
  let raf = 0;
  let wasMine = false;

  // Static parts.
  const board = h("div", { class: "tm-board fl-board" });
  const lobbyCard = teamLobby({
    game: "flick",
    title: "Table Football",
    rules: [
      ["The teams take turns. On yours, pull back from one of your three players and let go."],
      ["It shoots off the other way, harder the further you pull, and everything bounces off the walls."],
      ["The first team to three goals wins, or whoever is ahead after 120 flicks."],
    ],
    actions: { join: (team) => void actions.join(team), start: () => void actions.start() },
  });
  const overCard = teamOver({ actions: { again: () => void actions.again() } });
  const canvas = h("canvas", { class: "fl-pitch", width: String(W), height: String(H), "aria-label": "Table Football pitch", role: "img" });
  const ctx = canvas.getContext("2d")!;
  const goalBanner = h("div", { class: "fl-goal", "aria-hidden": "true", hidden: true }, "Goal!");
  const box = h("div", { class: "fl-box" }, canvas, goalBanner);
  const stage = h("div", { class: "fl-stage" }, box);
  /** The scale: the biggest that fits, in steps of one device pixel, with the pitch lying down or upright. */
  const fit = () => {
    const w = stage.clientWidth, hgt = stage.clientHeight;
    if (!w || !hgt) return;
    // A pixel of slack, so a stage a hair short of a whole scale doesn't drop the pitch a whole step (the margin is only stands).
    const flat = Math.min((w + 1) / W, (hgt + 1) / H);
    const tall = Math.min((w + 1) / H, (hgt + 1) / W);
    upright = tall > flat;
    const dpr = window.devicePixelRatio || 1;
    const k = Math.max(0.5, Math.floor(Math.max(flat, tall) * dpr) / dpr);
    box.style.width = `${(upright ? H : W) * k}px`;
    box.style.height = `${(upright ? W : H) * k}px`;
    const cw = upright ? H : W, ch = upright ? W : H;
    if (canvas.width !== cw) (canvas.width = cw, canvas.height = ch);
  };
  const ro = new ResizeObserver(() => (fit(), paint()));
  ro.observe(stage);

  const status = h("p", { class: "tm-status", "aria-live": "polite" });
  const meterFill = h("span", { class: "fl-fill" });
  const meter = h("div", { class: "fl-meter", role: "meter", "aria-label": "Strength", "aria-valuemin": "0", "aria-valuemax": "100" }, meterFill, h("span", { class: "fl-meter-label" }, "Strength"));
  const stop = endButton(() => void actions.end());
  const keys = h("p", { class: "fl-keys" }, "Keys: 1 2 3 pick a player, ◀ ▶ turn, ▲ ▼ strength, Enter flicks.");
  const strip = matchStrip({ over: "Your Break is over. Finish the match, or pause it for later.", addTime: () => actions.addTime(), pause: () => actions.back(), end: () => void actions.end() });
  const bar = h("div", { class: "tm-bar frame fl-bar" }, h("div", { class: "fl-row" }, status, meter), h("div", { class: "fl-row" }, keys, stop));
  const el = h("div", { class: "flick tm-root", role: "group", "aria-label": "Table Football", tabindex: -1, onkeydown: key }, strip.el, board, h("div", { class: "tm-main" }, lobbyCard.el, stage, overCard.el), bar);

  const name = (uid: string) => view?.members.find((m) => m.uid === uid)?.name ?? "Someone";
  const nameOf = (uid: string) => (uid === o.me ? "You" : name(uid));
  const busy = () => !!reveal && performance.now() < reveal.until;
  const onBreak = () => view?.members.find((m) => m.uid === o.me)?.timer.phase === "break";
  /** A whole team is away from the table, so nobody flicks. */
  const waiting = () => fv.phase === "play" && paused(state.teams ?? {}, available);
  const myTurn = () => fv.phase === "play" && fv.myShot && !waiting() && !busy() && !sending && turnKey !== sentKey;
  const mine = () => (fv.mine ? PLAYERS[fv.mine] : []);
  const bodyOf = (id: number) => fv.table.find((b) => b.id === id);

  // --- The pitch's drawing, always lying down; an upright screen turns it a quarter.
  const land = document.createElement("canvas");
  land.width = W;
  land.height = H;
  const lc = land.getContext("2d")!;
  const bg = document.createElement("canvas");
  bg.width = W;
  bg.height = H;
  const nets = [document.createElement("canvas"), document.createElement("canvas")];
  const NW = TUNING.goal.depth, NH = TUNING.goal.w;
  for (const n of nets) (n.width = NW, n.height = NH);

  const CROWD = ["#c4453c", "#3c6fc4", "#f2c230", "#e8812e", "#8a4fb8", "#e8d8b8", "#4aa864"];
  function drawPitch() {
    const c = bg.getContext("2d")!;
    for (let py = 0; py < H; py++) {
      for (let px = 0; px < W; px++) {
        const x = px + 0.5 - MX, y = py + 0.5 - MY;
        const v = -inside(x, y);
        let col: string;
        if (v <= 0) {
          col = Math.floor(x / 20) % 2 ? "#4aa864" : "#3f9a58";
        } else if (inNet(x, y)) col = "#2a2338";
        else if (v <= 1) col = "#e8e4d8";
        else if (v <= 2.2) col = "#5a4a62";
        else {
          // The stands: a dark bank with a few heads in team scarves.
          const gx = Math.floor(px / 3), gy = Math.floor(py / 3);
          const head = hash(gx, gy);
          col = px % 3 < 2 && py % 3 < 2 && head < 0.4 ? CROWD[Math.floor(hash(gy, gx) * CROWD.length)] : v > 7 && (px + py) % 6 < 3 ? "#2a2338" : "#352c46";
        }
        c.fillStyle = col;
        c.fillRect(px, py, 1, 1);
      }
    }
    // Markings: the halfway line, the centre circle and spot, and each goal's boxes.
    c.fillStyle = "rgba(244,241,232,0.85)";
    const line = (x: number, y: number, w: number, hh: number) => c.fillRect(MX + x, MY + y, w, hh);
    line(P.w / 2 - 0.5, TUNING.bulge.depth, 1, P.h - 2 * TUNING.bulge.depth);
    for (let a = 0; a < 360; a += 2) c.fillRect(Math.round(MX + P.w / 2 + Math.cos((a * Math.PI) / 180) * 20), Math.round(MY + P.h / 2 + Math.sin((a * Math.PI) / 180) * 20), 1, 1);
    c.fillRect(MX + P.w / 2 - 1, MY + P.h / 2 - 1, 2, 2);
    for (const side of [0, 1]) {
      const edge = (x: number, w: number) => (side ? P.w - x - w : x);
      line(edge(0, 24), P.h / 2 - 25, 24, 1);
      line(edge(0, 24), P.h / 2 + 25, 24, 1);
      line(edge(24, 1), P.h / 2 - 25, 1, 51);
      line(edge(0, 11), P.h / 2 - 19, 11, 1);
      line(edge(0, 11), P.h / 2 + 19, 11, 1);
      line(edge(11, 1), P.h / 2 - 19, 1, 39);
      c.fillRect(MX + (side ? P.w - 32 : 32) - 1, MY + P.h / 2 - 1, 2, 2);
    }
    // The goals: a frame round each net, and a post at each end of the line.
    for (const side of [0, 1]) {
      const gx = side ? MX + P.w : MX - TUNING.goal.depth - 1;
      c.fillStyle = "#e8e4d8";
      c.fillRect(gx, MY + GY0 - 1, TUNING.goal.depth + 1, 1);
      c.fillRect(gx, MY + GY1, TUNING.goal.depth + 1, 1);
      c.fillRect(side ? MX + P.w + TUNING.goal.depth : MX - TUNING.goal.depth - 1, MY + GY0 - 1, 1, TUNING.goal.w + 2);
      c.fillStyle = "#fff";
      for (const y of [GY0 - 2, GY1 - 1]) c.fillRect(MX + (side ? P.w : 0) - 1, MY + y, 2, 3);
    }
    // The nets, drawn apart so they can shake.
    for (const n of nets) {
      const nc = n.getContext("2d")!;
      for (let y = 0; y < NH; y++) for (let x = 0; x < NW; x++) {
        nc.fillStyle = (x + y) % 2 ? "#cfcade" : "#4a4260";
        nc.fillRect(x, y, 1, 1);
      }
    }
  }
  drawPitch();

  const maskRows = (r: number) => {
    const rows: number[] = [];
    for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) rows.push(Math.floor(Math.sqrt(Math.max(-1, r * r - dy * dy + 0.4))));
    return rows;
  };
  const discs = new Map<number, number[]>();
  const rowsOf = (r: number) => discs.get(r) ?? (discs.set(r, maskRows(r)), discs.get(r)!);
  function disc(c: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string | ((dx: number, dy: number) => string)) {
    const rows = rowsOf(r);
    rows.forEach((w, i) => {
      if (w < 0) return;
      const dy = i - Math.ceil(r);
      for (let dx = -w; dx <= w; dx++) {
        c.fillStyle = typeof fill === "string" ? fill : fill(dx, dy);
        c.fillRect(cx + dx, cy + dy, 1, 1);
      }
    });
  }
  /** A player: dark outline, shirt in its team's colour with its pattern (Red stripes up and down, Blue a sash across). */
  function drawPlayer(b: Body) {
    const cx = Math.round(MX + b.x), cy = Math.round(MY + b.y);
    const team = teamOfId(b.id)!;
    const r = TUNING.player.r;
    lc.globalAlpha = 0.3;
    disc(lc, cx + 1, cy + 2, r, INK);
    lc.globalAlpha = 1;
    disc(lc, cx, cy, r, INK);
    disc(lc, cx, cy, r - 1, (dx, dy) => {
      const t = TEAM[team];
      if (team === "red") return Math.floor((dx + 8) / 2) % 2 ? t.base : t.alt;
      return Math.abs(dy) <= 1 ? t.alt : t.base;
    });
    // A bright pip for a head.
    lc.fillStyle = "#f2c9a0";
    lc.fillRect(cx - 1, cy - 1, 3, 3);
  }
  function drawBall(b: Body) {
    const cx = Math.round(MX + b.x), cy = Math.round(MY + b.y);
    lc.globalAlpha = 0.3;
    disc(lc, cx + 1, cy + 1, 3, INK);
    lc.globalAlpha = 1;
    disc(lc, cx, cy, 3, INK);
    disc(lc, cx, cy, 2, "#f4f1e8");
    lc.fillStyle = INK;
    lc.fillRect(cx, cy, 1, 1);
    lc.fillRect(cx - 1, cy + 1, 1, 1);
    lc.fillRect(cx + 1, cy - 1, 1, 1);
  }
  /** A ring round a player of mine: dashed when it can be picked, solid when it is picked. */
  function ring(b: Body, picked: boolean) {
    const cx = MX + b.x, cy = MY + b.y;
    const r = TUNING.player.r + 2.4;
    const steps = Math.round(r * 9);
    for (let i = 0; i < steps; i++) {
      if (!picked && i % 3 === 2) continue;
      const a = (i / steps) * 2 * Math.PI;
      lc.fillStyle = picked ? "#fff" : GOLD;
      lc.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
      if (picked) lc.fillRect(Math.round(cx + Math.cos(a) * (r + 1)), Math.round(cy + Math.sin(a) * (r + 1)), 1, 1);
    }
  }
  /** The number a player wears, drawn above it while it can be picked. It is drawn on the screen's canvas, so it stays upright on a tall screen. */
  function digit(b: Body) {
    const g = DIGITS[numberOf(b.id)];
    const cx = upright ? MY + b.y : MX + b.x, cy = upright ? W - (MX + b.x) : MY + b.y;
    const x0 = Math.round(cx) - 1, y0 = Math.round(cy) - TUNING.player.r - 9;
    for (const [ox, oy, col] of [[1, 1, INK], [-1, 1, INK], [1, -1, INK], [-1, -1, INK], [0, 0, "#fff"]] as const) {
      ctx.fillStyle = col;
      g.forEach((row, ry) => [...row].forEach((ch, rx) => ch === "#" && ctx.fillRect(x0 + rx + ox, y0 + ry + oy, 1, 1)));
    }
  }
  /** The pull-back and the direction line. The direction line is a short, fixed length, and says nothing about where it lands. */
  function drawAim(b: Body, a: Aim) {
    const d = dirOf(a.ang);
    const cx = MX + b.x, cy = MY + b.y, r = TUNING.player.r;
    const len = pullLength(a.pw);
    const hot = a.pw < 34 ? GOLD : a.pw < 67 ? "#e8812e" : "#e0453c";
    for (let i = r + 1; i <= r + len; i += 1.5) {
      lc.fillStyle = hot;
      lc.fillRect(Math.round(cx - d.x * i), Math.round(cy - d.y * i), 1, 1);
    }
    const ex = Math.round(cx - d.x * (r + len)), ey = Math.round(cy - d.y * (r + len));
    lc.fillStyle = INK;
    lc.fillRect(ex - 2, ey - 2, 5, 5);
    lc.fillStyle = hot;
    lc.fillRect(ex - 1, ey - 1, 3, 3);
    for (let i = 0; i < TUNING.aimLen; i += 2) {
      lc.fillStyle = "rgba(255,255,255,0.95)";
      lc.fillRect(Math.round(cx + d.x * (r + 3 + i)), Math.round(cy + d.y * (r + 3 + i)), 1, 1);
    }
    const tipx = cx + d.x * (r + 3 + TUNING.aimLen), tipy = cy + d.y * (r + 3 + TUNING.aimLen);
    for (const s of [-1, 1]) for (let i = 1; i <= 3; i++) {
      const bx = tipx - d.x * i - d.y * s * i * 0.8, by = tipy - d.y * i + d.x * s * i * 0.8;
      lc.fillStyle = "#fff";
      lc.fillRect(Math.round(bx), Math.round(by), 1, 1);
    }
  }

  /** The bodies on show now: the replay's frame while one plays, otherwise the table as stored. */
  function shown0(now: number): Body[] {
    if (reveal && now < reveal.until && !calm()) {
      const { rolled } = reveal;
      const i = Math.min(rolled.frames.length - 1, Math.floor((now - reveal.from) / (FRAME_EVERY * TUNING.step * 1000)));
      if (i < rolled.frames.length - 1 || reveal.shot.goal) return rolled.ids.map((id, j) => ({ id, x: rolled.frames[i][j * 2], y: rolled.frames[i][j * 2 + 1] }));
    }
    return fv.table;
  }

  function paint() {
    const now = performance.now();
    lc.clearRect(0, 0, W, H);
    lc.drawImage(bg, 0, 0);
    // The nets shake for a moment after a goal.
    const scoring = reveal && reveal.shot.goal && now < reveal.until ? reveal : null;
    const since = scoring ? now - scoring.settled : -1;
    const shake = scoring && !calm() && since >= 0 && since < 800 ? Math.round(Math.sin(since / 22) * 2 * (1 - since / 800)) : 0;
    // Each net is clipped to its frame, so a shake slides the mesh behind the posts.
    for (const [i, x0, hit] of [[0, MX - TUNING.goal.depth, "blue"], [1, MX + P.w, "red"]] as const) {
      lc.save();
      lc.beginPath();
      lc.rect(x0, MY + GY0, NW, NH);
      lc.clip();
      lc.drawImage(nets[i], x0 + (scoring?.shot.goal === hit ? shake : 0), MY + GY0);
      lc.restore();
    }
    const bodies = shown0(now);
    const canPick = myTurn();
    const mineIds = mine();
    if (canPick && sel !== null && aim) {
      const b = bodies.find((x) => x.id === sel);
      if (b) drawAim(b, aim);
    }
    const players = bodies.filter((b) => b.id !== BALL).sort((a, b) => a.y - b.y);
    for (const b of players) drawPlayer(b);
    for (const b of bodies.filter((x) => x.id === BALL)) drawBall(b);
    if (canPick) for (const b of bodies.filter((x) => mineIds.includes(x.id))) ring(b, b.id === sel);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (upright) ctx.setTransform(0, -1, 1, 0, 0, W);
    ctx.drawImage(land, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (canPick) for (const b of bodies.filter((x) => mineIds.includes(x.id))) digit(b);
  }

  // --- What I can do now.
  /** A pointer's place on the pitch, in pitch px. */
  function pitchPoint(e: PointerEvent | MouseEvent) {
    const r = canvas.getBoundingClientRect();
    const X = ((e.clientX - r.left) / r.width) * canvas.width, Y = ((e.clientY - r.top) / r.height) * canvas.height;
    return upright ? { x: W - Y - MX, y: X - MY } : { x: X - MX, y: Y - MY };
  }
  /** One of my players near the point: within a 40 CSS px round target, or its own size if that is larger. */
  function pickAt(pt: { x: number; y: number }): number | null {
    const css = canvas.getBoundingClientRect().width / canvas.width || 1;
    const reach = Math.max(TUNING.player.r + 1.5, TOUCH / css);
    let best: { id: number; d: number } | null = null;
    for (const id of mine()) {
      const b = bodyOf(id);
      if (!b) continue;
      const d = Math.hypot(b.x - pt.x, b.y - pt.y);
      if (d <= reach && (!best || d < best.d)) best = { id, d };
    }
    return best?.id ?? null;
  }
  /** The default aim when a player is picked by key: toward the ball, at a middling strength. */
  function pick(id: number, withAim: boolean) {
    sel = id;
    message = "";
    const b = bodyOf(id), ball = bodyOf(BALL);
    aim = withAim && b && ball ? { ang: aimToward(b, ball) ?? 0, pw: 55 } : null;
  }
  function pull(e: PointerEvent) {
    if (!drag || sel === null) return;
    const pt = pitchPoint(e);
    const len = Math.hypot(pt.x - drag.anchor.x, pt.y - drag.anchor.y);
    const pw = strengthOfPull(len);
    // The player goes the opposite way to the pull: from where the pointer is, toward where it started.
    const ang = pw === null ? null : aimToward(pt, drag.anchor);
    aim = pw === null || ang === null ? null : { ang, pw };
    message = "";
    paint();
    drawStatus();
  }
  function letGo(e: PointerEvent) {
    if (!drag || drag.by !== e.pointerId) return;
    pull(e);
    drag = null;
    if (aim && sel !== null) commit();
    else (aim = null), paint(), drawStatus();
  }
  function cancelDrag(e?: PointerEvent) {
    if (!drag || (e && drag.by !== e.pointerId)) return;
    drag = null;
    aim = null;
    paint();
    drawStatus();
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (!myTurn() || drag) return;
    const pt = pitchPoint(e);
    const id = pickAt(pt);
    if (id !== null) {
      e.preventDefault();
      const b = bodyOf(id)!;
      sel = id;
      aim = null;
      drag = { by: e.pointerId, anchor: { x: b.x, y: b.y } };
    } else if (sel !== null) {
      e.preventDefault();
      aim = null;
      drag = { by: e.pointerId, anchor: pt };
    } else return;
    canvas.setPointerCapture(e.pointerId);
    // Escape must reach this screen while the mouse is down.
    el.focus({ preventScroll: true });
    message = "";
    paint();
    drawStatus();
  });
  canvas.addEventListener("pointermove", (e) => drag?.by === e.pointerId && pull(e));
  canvas.addEventListener("pointerup", letGo);
  canvas.addEventListener("pointercancel", cancelDrag);
  canvas.addEventListener("lostpointercapture", cancelDrag);
  const blur = () => cancelDrag();
  window.addEventListener("blur", blur);

  function commit() {
    if (!myTurn() || sel === null || !aim) return;
    const pid = sel, shot = aim;
    sending = true;
    sentKey = turnKey;
    message = "";
    draw();
    actions
      .shoot(state, pid, shot)
      .catch(() => ((sentKey = ""), (message = "That didn't go through. The turn may have moved on.")))
      .finally(() => {
        sending = false;
        if (view) update(view, state, available);
      });
  }
  function key(e: KeyboardEvent) {
    if (e.key === "Escape" && (drag || sel !== null)) {
      // Only the aim: the game screen's own Escape leaves.
      e.preventDefault();
      e.stopPropagation();
      cancelDrag();
      sel = aim = null;
      paint();
      drawStatus();
      return;
    }
    if (!myTurn()) return;
    const ids = mine();
    if (e.key >= "1" && e.key <= "3") {
      e.preventDefault();
      pick(ids[Number(e.key) - 1], true);
    } else if (e.key === "Tab") {
      const at = sel === null ? -1 : ids.indexOf(sel);
      const to = at + (e.shiftKey ? -1 : 1);
      // Tab walks through the three players, then moves on to whatever is next on the page.
      if (to < 0 || to >= ids.length) return;
      e.preventDefault();
      pick(ids[to], true);
    } else if (sel !== null && aim && e.key.startsWith("Arrow")) {
      e.preventDefault();
      if (e.key === "ArrowLeft") aim = { ...aim, ang: (aim.ang - TUNING.keys.turn + 3600) % 3600 };
      else if (e.key === "ArrowRight") aim = { ...aim, ang: (aim.ang + TUNING.keys.turn) % 3600 };
      else if (e.key === "ArrowUp") aim = { ...aim, pw: clamp(aim.pw + TUNING.keys.power, 1, 100) };
      else aim = { ...aim, pw: clamp(aim.pw - TUNING.keys.power, 1, 100) };
      message = "";
    } else if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      commit();
      return;
    } else return;
    paint();
    drawStatus();
  }

  // --- Drawing the rest.
  function drawBoard() {
    const side = (t: Team) => h("div", { class: `tm-side team-${t}${fv.up === t && fv.phase === "play" ? " up" : ""}` }, teamTag(t), h("span", { class: "tm-score", "aria-label": `${teamName(t)} ${fv.score[t]}` }, String(fv.score[t])));
    const mid = h("span", { class: "tm-round" }, fv.sudden ? "Next goal wins" : `Flick ${Math.min(fv.flicks + 1, TUNING.maxFlicks)}`, h("small", {}, `First to ${TUNING.firstTo}`));
    board.replaceChildren(side("red"), mid, side("blue"));
    board.hidden = fv.phase !== "play" && fv.phase !== "over";
  }
  function drawStatus() {
    const t = fv.turn;
    const lo = fv.lastOutcome;
    let text = message;
    if (!text) {
      if (reveal && busy()) text = performance.now() < reveal.settled ? `${nameOf(reveal.shot.kicker)} ${reveal.shot.kicker === o.me ? "flick" : "flicks"}…` : reveal.shot.goal ? "Goal!" : "";
      else if (fv.phase === "lobby" || fv.phase === "none") text = "Pick a team, then start.";
      else if (fv.phase === "over") text = fv.abandoned ? (fv.capped ? `Called off after ${TUNING.maxFlicks} flicks.` : "Called off: no winner.") : `${teamName(fv.winner!)} wins the match.`;
      else if (myTurn()) text = sel === null ? "Your flick. Pick one of your players, then pull back and let go." : aim ? `Strength ${aim.pw}. Let go to flick.` : "Pull back from the player, then let go.";
      else if (lo?.note) text = lo.note;
      // Nobody is said to be flicking who isn't there.
      else if (t && !waiting() && available(t.kicker)) text = `${nameOf(t.kicker)} ${t.kicker === o.me ? "flick" : "flicks"}…`;
    }
    if (status.textContent !== text) status.textContent = text;
    const mineNow = myTurn();
    // The strip over a waiting match has its own.
    stop.hidden = !(fv.phase === "play" && fv.mine) || strip.kind() === "left";
    // With the match waiting there may be nothing left to say in the bar.
    bar.hidden = strip.kind() === "left" && !text;
    keys.hidden = !mineNow;
    meter.classList.toggle("off", !(mineNow && aim));
    if (aim) {
      meterFill.style.transform = `scaleX(${aim.pw / 100})`;
      meter.setAttribute("aria-valuenow", String(aim.pw));
    }
    const celebrating = !!reveal && reveal.shot.goal && busy() && performance.now() >= reveal.settled;
    goalBanner.hidden = !celebrating;
  }
  function draw() {
    const mode = fv.phase === "play" || (fv.phase === "over" && busy()) ? "play" : fv.phase === "over" ? "over" : "lobby";
    lobbyCard.el.hidden = mode !== "lobby";
    stage.hidden = mode !== "play";
    overCard.el.hidden = mode !== "over";
    el.dataset.mode = mode;
    drawBoard();
    strip.update(stripShow({ view: view!, me: o.me, teams: fv.teams, running: fv.phase === "play", available, stale: !!fv.turn && actions.now() > fv.turn.at + TUNING.turnMs }));
    if (mode === "lobby") lobbyCard.update({ view: view!, teams: state.teams, rosters: fv.teams, mine: fv.mine, phase: fv.phase, available, watching: (m) => m.timer.phase === "break" && m.activity === "flick", nameOf });
    if (mode === "over") overCard.update({ teams: fv.teams, winner: fv.winner, abandoned: fv.abandoned, detail: `${teamName("red")} ${fv.score.red}, ${teamName("blue")} ${fv.score.blue}${fv.sudden || fv.flicks >= TUNING.softCap ? ` after ${fv.flicks} flicks` : ""}.`, calledOff: fv.capped ? `Nobody scored enough in ${TUNING.maxFlicks} flicks, so there is no winner.` : undefined, nameOf, again: onBreak() });
    if (mode === "play") (fit(), paint(), canvas.setAttribute("aria-label", pitchWords(fv.score)));
    drawStatus();
    const mineNow = myTurn();
    if (mineNow && !wasMine) el.focus({ preventScroll: true });
    wasMine = mineNow;
  }

  /** A newly stored flick, played out the same on every screen: the roll replayed, then the stored table. */
  function play(shot: RawShot & { k: number }, before: Body[]) {
    cancelAnimationFrame(raf);
    const rolled = roll(before, { pid: shot.pid, ang: shot.ang, pw: shot.pw });
    const total = rolled.frames.length * FRAME_EVERY * TUNING.step * 1000;
    const roll0 = calm() ? 0 : Math.min(total, TUNING.revealMs);
    const ms = calm() ? (shot.goal ? 1500 : 700) : roll0 + (shot.goal ? TUNING.goalMs : 500);
    const t0 = performance.now();
    reveal = { shot, rolled, from: t0, until: t0 + ms, settled: t0 + roll0, heard: 0, last: {} };
    actions.hear("kick", shot.kicker);
    if (calm()) {
      actions.hear(shot.goal ? "goal" : "click", shot.kicker);
      draw();
    } else {
      draw();
      let last = t0;
      const tick = () => {
        if (!reveal) return;
        const now = performance.now();
        // On a slow screen the roll plays slower instead of skipping ahead, down to half speed. A gap over 2 s is a hidden tab: catch up.
        const late = Math.min(now - last - SLOWEST_FRAME, (now - last) / 2);
        last = now;
        if (late > 0 && late < 2000) (reveal.from += late, reveal.until += late, reveal.settled &&= reveal.settled + late);
        const frame = Math.floor((now - reveal.from) / (FRAME_EVERY * TUNING.step * 1000));
        while (reveal.heard < reveal.rolled.events.length && reveal.rolled.events[reveal.heard].at <= frame) {
          const ev = reveal.rolled.events[reveal.heard++];
          const id: SoundId = ev.kind === "goal" ? "goal" : ev.kind === "wall" ? "cushion" : "click";
          if (id === "goal" || (ev.v > 12 && now - (reveal.last[id] ?? -1e9) > 70)) {
            reveal.last[id] = now;
            actions.hear(id, shot.kicker);
          }
        }
        paint();
        if (reveal.settled && now >= reveal.settled) {
          reveal.settled = 0;
          drawStatus();
        }
        if (now < reveal.until) raf = requestAnimationFrame(tick);
        else if (view) update(view, state, available);
      };
      raf = requestAnimationFrame(tick);
    }
    if (calm()) setTimeout(() => view && update(view, state, available), ms + 30);
  }

  function update(v: RoomView, s: RawFlick, a: Available) {
    view = v;
    state = s;
    available = a;
    fv = flickView(s, o.me);
    const shots = shotsOf(s);
    const news = shotNews(shown, shots.length);
    shown = shots.length;
    if (news === "drop") (cancelAnimationFrame(raf), (reveal = null));
    else if (news === "play" && fv.last && fv.lastBefore) play(fv.last, fv.lastBefore);
    if (phase !== undefined && phase !== fv.phase) {
      if (fv.phase === "play" && phase === "lobby") actions.hear("whistle", o.me);
      if (fv.phase === "over" && phase === "play" && !fv.abandoned) setTimeout(() => actions.hear("cheer", o.me), calm() ? 0 : 1200);
    }
    phase = fv.phase;
    // A pick goes stale with its turn.
    const k = fv.turn ? `${fv.turn.k}:${fv.turn.kicker}` : "";
    if (k !== turnKey) {
      turnKey = k;
      sentKey = "";
      sel = aim = null;
      message = "";
      drag = null;
    }
    if (!myTurn()) drag = null;
    draw();
  }

  return {
    el,
    update,
    close() {
      cancelAnimationFrame(raf);
      window.removeEventListener("blur", blur);
      ro.disconnect();
    },
  };
}
