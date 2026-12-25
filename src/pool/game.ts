// Pool's game screen: the lobby, the table (aim, power, watch the roll) and the winner screen. One screen for every
// Member in the Room: players shoot, the rest watch. It reads the state and calls `actions`; the launcher keeps the
// match moving. The table is a canvas drawn pixel by pixel at its own size and scaled to fit.
//
// Layout spec. Size: the drawing is 256 by 136 (the 240 by 120 playfield and an 8 px rail), shown at the largest
// crisp scale that fits, upright (136 by 256) on a tall screen so it fills a phone. Placement: the board on top, the
// table in the middle with the strength slider (at least 56 px thick) under it, or beside it when upright, and the
// status and the last result below. Labels: "Red · Solids · 5 left", "Alice shoots", "Foul: hit a stripe first.",
// and "Hold to power up, let go to shoot" on the slider.
import { h } from "../dom";
import { longAim, setLongAim } from "./aim";
import type { SoundId } from "../sound-policy";
import { paused, shotNews, teamName, type Available, type Team } from "../team-match";
import { endButton, matchStrip, stripShow, teamLobby, teamOver } from "../team-match-ui";
import type { RoomView } from "../view-model";
import { aimToward, ballsOf, dirOf, FRAME_EVERY, placeCue, POCKETS, roll, sweepPower, TUNING, type Aim, type Ball, type Group, type Rolled } from "./physics";
import { poolView, pottedOf, shotsOf, type PoolView, type RawPool, type RawShot } from "./play";
import "./pool.css";

/** The table drawing's size: the playfield with a rail round it. */
const RAIL = 8;
const W = TUNING.table.w + 2 * RAIL, H = TUNING.table.h + 2 * RAIL;
/** The slider's thickness, CSS px: a big target for a thumb. */
const SLIDER = 46;
const GAP = 6;
/** Ball colours by id (1 to 7, and 9 to 15 as 1 to 7 with a stripe); the 8 is dark. */
const COLOURS = ["#f4f1e8", "#f2c230", "#3c6fc4", "#e0453c", "#8a4fb8", "#e8812e", "#e86fa8", "#8a5a34"];
const colourOf = (id: number) => (id === 8 ? "#23222c" : COLOURS[id > 8 ? id - 8 : id]);
const DISC = [[2, 3], [1, 5], [0, 7], [0, 7], [0, 7], [1, 5], [2, 3]] as const;
const INNER = [[1, 3], [0, 5], [0, 5], [0, 5], [1, 3]] as const;
const GROUP_WORDS: Record<Group, string> = { solid: "Solids", stripe: "Stripes" };

/** What a screen reader hears of the table. It says nothing of where a shot will land. */
export const tableWords = (balls: Ball[]) => `Pool table with ${balls.filter((b) => b.id !== 0).length} balls and the white ball.`;

export interface PoolActions {
  join(team: Team | null): Promise<void>;
  start(): Promise<void>;
  shoot(state: RawPool, aim: Aim, cue?: { x: number; y: number }): Promise<void>;
  again(): Promise<void>;
  end(): Promise<void>;
  addTime(): Promise<void>;
  /** The server's clock. */
  now(): number;
  back(): void;
  hear(sound: SoundId, by: string): void;
}
export interface PoolScreen {
  el: HTMLElement;
  update(view: RoomView, state: RawPool, available: Available): void;
  close(): void;
}

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
/** Which way to aim to start with: toward the ball nearest the cue ball. */
function startAim(table: Ball[]): number {
  const cue = table.find((b) => b.id === 0);
  const near = table.filter((b) => b.id !== 0).sort((a, b) => (cue ? Math.hypot(a.x - cue.x, a.y - cue.y) - Math.hypot(b.x - cue.x, b.y - cue.y) : 0))[0];
  return (cue && near && aimToward(cue, near)) || 0;
}

/** A ball as a tiny picture in the board, so a group can be told apart by its look. */
const pip = (id: number, gone: boolean) => h("i", { class: `pl-pip${id === 8 ? " eight" : id > 8 ? " stripe" : ""}${gone ? " gone" : ""}`, style: `--ball:${colourOf(id)}` });

export function poolScreen(o: { me: string; actions: PoolActions }): PoolScreen {
  const { actions } = o;
  let view: RoomView | undefined;
  let state: RawPool = {};
  let available: Available = () => true;
  let pv: PoolView = poolView(null, o.me);
  /** My aim for the shot under way (tenths of a degree), and the white ball's place when I had it in hand. */
  let angle: number | null = null;
  let placed: { x: number; y: number } | null = null;
  let placing = false;
  /** The slider is running: since when, and what holds it (a pointer id, or the Space key). */
  let run: { from: number; by: number | "key"; pw: number } | null = null;
  let sending = false;
  let sentKey = "";
  let message = "";
  let turnKey = "";
  let shown: number | undefined;
  let phase: string | undefined;
  let upright = false;
  let reveal: { shot: RawShot & { k: number }; rolled: Rolled; from: number; until: number; settled: number; heard: number; last: Record<string, number> } | null = null;
  let raf = 0;
  let sliderRaf = 0;
  let wasMine = false;

  // Static parts.
  const board = h("div", { class: "pl-board" });
  const lobbyCard = teamLobby({
    game: "pool",
    title: "Pool",
    rules: [
      ["Point to aim, hold the strength slider, and let go at the right moment to shoot."],
      ["The first ball potted after the break makes you solids ", pip(3, false), " or stripes ", pip(11, false), ". Pot your own and you shoot again."],
      ["Clear yours, then pot the 8 ball ", pip(8, false), " to win. Pot the white or hit a wrong ball first, and the other team places the white ball."],
    ],
    actions: { join: (team) => void actions.join(team), start: () => void actions.start() },
  });
  const overCard = teamOver({ actions: { again: () => void actions.again(), back: () => actions.back() } });
  const strip = matchStrip({ over: "Your Break is over. Finish the match, or pause it for later.", addTime: () => actions.addTime(), pause: () => actions.back(), end: () => void actions.end() });
  const why = h("p", { class: "pl-why", "aria-live": "polite" });
  const canvas = h("canvas", { class: "pl-table", width: String(W), height: String(H), "aria-label": "Pool table", role: "img" });
  const ctx = canvas.getContext("2d")!;
  const box = h("div", { class: "pl-box" }, canvas);
  const sliderFill = h("span", { class: "pl-fill" });
  const sliderLabel = h("span", { class: "pl-slider-label" }, "Hold to power up, let go to shoot");
  const slider = h("div", { class: "pl-slider", role: "button", "aria-label": "Strength. Hold, then let go to shoot." }, sliderFill, sliderLabel);
  const rig = h("div", { class: "pl-rig" }, box, slider);
  const stage = h("div", { class: "pl-stage" }, rig);
  /** The scale: the biggest that fits, to a whole pixel across, with the table lying down or upright. */
  const fit = () => {
    const w = stage.clientWidth, hgt = stage.clientHeight;
    if (!w || !hgt) return;
    const flat = Math.min(w / W, (hgt - SLIDER - GAP) / H);
    const tall = Math.min((w - SLIDER - GAP) / H, hgt / W);
    upright = tall > flat;
    const k = Math.max(0.5, Math.floor(Math.max(flat, tall) * W) / W);
    const bw = (upright ? H : W) * k, bh = (upright ? W : H) * k;
    rig.classList.toggle("upright", upright);
    box.style.width = `${bw}px`;
    box.style.height = `${bh}px`;
    slider.style[upright ? "height" : "width"] = `${upright ? bh : bw}px`;
    slider.style[upright ? "width" : "height"] = `${SLIDER}px`;
    const cw = upright ? H : W, ch = upright ? W : H;
    if (canvas.width !== cw) (canvas.width = cw, canvas.height = ch);
  };
  const ro = new ResizeObserver(() => (fit(), paint()));
  ro.observe(stage);

  const status = h("p", { class: "tm-status", "aria-live": "polite" });
  const place = h("button", { class: "btn primary", type: "button", onclick: () => confirmPlace() }, "Place the white ball here");
  const stop = endButton(() => void actions.end());
  const longer = h("button", { class: "btn small pl-longer", type: "button", "aria-pressed": String(longAim()), onclick: () => (setLongAim(!longAim()), longer.setAttribute("aria-pressed", String(longAim())), paint()) }, "Longer aim line");
  const keys = h("p", { class: "pl-keys" }, "Keys: ◀ ▶ turn, hold Space for power, let go to shoot.");
  const bar = h("div", { class: "tm-bar frame" }, status, why, place, keys, longer, stop);
  const el = h("div", { class: "pool tm-root", role: "group", "aria-label": "Pool", tabindex: -1, onkeydown: key, onkeyup: keyUp }, strip.el, board, h("div", { class: "tm-main" }, lobbyCard.el, stage, overCard.el), bar);

  const name = (uid: string) => view?.members.find((m) => m.uid === uid)?.name ?? "Someone";
  const nameOf = (uid: string) => (uid === o.me ? "You" : name(uid));
  const busy = () => !!reveal && performance.now() < reveal.until;
  /** A whole team is away from the table, so nobody shoots. */
  const onBreak = () => view?.members.find((m) => m.uid === o.me)?.timer.phase === "break";
  const waiting = () => pv.phase === "play" && paused(state.teams ?? {}, available);
  const myTurn = () => pv.phase === "play" && pv.myShot && !waiting() && !busy() && !sending && turnKey !== sentKey;
  const cueOf = (t: Ball[]) => t.find((b) => b.id === 0);
  /** The table as I see it to shoot: the white ball where I put it, when I had it in hand. */
  const tableForMe = () => (pv.inHand && placed ? pv.table.map((b) => (b.id === 0 ? { ...b, ...placed } : b)) : pv.table);

  // --- The table's drawing, always lying down; an upright screen turns it a quarter.
  const land = document.createElement("canvas");
  land.width = W;
  land.height = H;
  const lc = land.getContext("2d")!;
  const bg = document.createElement("canvas");
  bg.width = W;
  bg.height = H;
  function drawDisc(c: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
    for (let y = -Math.ceil(r); y <= Math.ceil(r); y++) for (let x = -Math.ceil(r); x <= Math.ceil(r); x++) if (x * x + y * y <= r * r) c.fillRect(Math.round(cx) + x, Math.round(cy) + y, 1, 1);
  }
  function drawTable() {
    const c = bg.getContext("2d")!;
    c.fillStyle = "#4a2f1c";
    c.fillRect(0, 0, W, H);
    c.fillStyle = "#8a5a34";
    c.fillRect(1, 1, W - 2, H - 2);
    c.fillStyle = "#a8743f";
    c.fillRect(1, 1, W - 2, 1);
    c.fillStyle = "#1f6b3c";
    c.fillRect(RAIL - 2, RAIL - 2, TUNING.table.w + 4, TUNING.table.h + 4);
    c.fillStyle = "#3f9a58";
    c.fillRect(RAIL, RAIL, TUNING.table.w, TUNING.table.h);
    c.fillStyle = "#4aa864";
    for (let y = RAIL; y < RAIL + TUNING.table.h; y += 8) c.fillRect(RAIL, y, TUNING.table.w, 4);
    c.fillStyle = "#58b672";
    for (let y = RAIL; y < RAIL + TUNING.table.h; y += 4) c.fillRect(RAIL + TUNING.cue.x, y, 1, 2);
    c.fillStyle = "#16120f";
    for (const p of POCKETS) drawDisc(c, RAIL + p.x, RAIL + p.y, p.r - 0.5);
  }
  drawTable();

  /** A ball, 7 px across: solids are a colour with a white dot, stripes a white ball with a coloured band, the 8 dark with a white ring. */
  function drawBall(c: CanvasRenderingContext2D, b: { id: number; x: number; y: number }, alpha = 1) {
    const x = Math.round(RAIL + b.x) - 3, y = Math.round(RAIL + b.y) - 3;
    c.globalAlpha = alpha;
    c.fillStyle = "#16120f";
    DISC.forEach(([off, n], i) => c.fillRect(x + off, y + i, n, 1));
    const inner = (f: string, rows: readonly number[] = [0, 1, 2, 3, 4]) => {
      c.fillStyle = f;
      for (const i of rows) c.fillRect(x + 1 + INNER[i][0], y + 1 + i, INNER[i][1], 1);
    };
    if (b.id === 0) {
      inner("#f4f1e8");
      c.fillStyle = "#c9c4b4";
      c.fillRect(x + 4, y + 4, 2, 1);
    } else if (b.id > 8) {
      inner("#f4f1e8");
      inner(colourOf(b.id), [1, 2, 3]);
    } else {
      inner(colourOf(b.id));
      c.fillStyle = "#f4f1e8";
      if (b.id === 8) {
        c.fillRect(x + 2, y + 2, 3, 3);
        c.fillStyle = "#23222c";
        c.fillRect(x + 3, y + 3, 1, 1);
      } else c.fillRect(x + 3, y + 3, 1, 1);
    }
    c.globalAlpha = 1;
  }
  /** The aim: a line of fixed length from the white ball, short or long. It is the same wherever it points, up to the cushion. */
  function drawAim(cue: Ball, ang: number) {
    const d = dirOf(ang);
    lc.fillStyle = "rgba(255,255,255,0.9)";
    for (let i = 0; i < (longAim() ? TUNING.aimLong : TUNING.aimLen); i += 2) {
      const x = cue.x + d.x * (5 + i), y = cue.y + d.y * (5 + i);
      if (x < 0 || y < 0 || x > TUNING.table.w || y > TUNING.table.h) break;
      lc.fillRect(Math.round(RAIL + x), Math.round(RAIL + y), 1, 1);
    }
    for (let i = 0; i < 12; i++) {
      lc.fillStyle = i % 4 < 2 ? "#e8c98a" : "#8a5a34";
      lc.fillRect(Math.round(RAIL + cue.x - d.x * (5 + i)), Math.round(RAIL + cue.y - d.y * (5 + i)), 1, 1);
    }
  }

  /** The balls on show now: the replay's frame while one plays, otherwise the table as stored. */
  function shown0(now: number): Ball[] {
    if (reveal && now < reveal.until && !calm()) {
      const { rolled } = reveal;
      const i = Math.min(rolled.frames.length - 1, Math.floor((now - reveal.from) / (FRAME_EVERY * TUNING.step * 1000)));
      if (i < rolled.frames.length - 1) return rolled.ids.flatMap((id, j) => (rolled.frames[i][j * 2] === -1 ? [] : [{ id, x: rolled.frames[i][j * 2], y: rolled.frames[i][j * 2 + 1] }]));
    }
    return tableForMe();
  }

  function paint() {
    const now = performance.now();
    lc.clearRect(0, 0, W, H);
    lc.drawImage(bg, 0, 0);
    const balls = shown0(now);
    const cue = cueOf(balls);
    if (cue && angle !== null && myTurn() && !placing) drawAim(cue, angle);
    for (const b of balls.filter((x) => x.id !== 0)) drawBall(lc, b);
    if (cue) drawBall(lc, cue, placing ? 0.75 : 1);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (upright) ctx.setTransform(0, -1, 1, 0, 0, W);
    ctx.drawImage(land, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // --- What I can do now.
  /** A pointer's place on the table, in table px. */
  function tablePoint(e: PointerEvent | MouseEvent) {
    const r = canvas.getBoundingClientRect();
    const X = ((e.clientX - r.left) / r.width) * canvas.width, Y = ((e.clientY - r.top) / r.height) * canvas.height;
    return upright ? { x: W - Y - RAIL, y: X - RAIL } : { x: X - RAIL, y: Y - RAIL };
  }
  function aimAt(e: PointerEvent) {
    const cue = cueOf(tableForMe());
    const a = cue && aimToward(cue, tablePoint(e));
    if (a !== null && a !== undefined) {
      angle = a;
      message = "";
      paint();
    }
  }
  function moveCue(want: { x: number; y: number }) {
    const spot = placeCue(pv.table, want);
    if (spot) {
      placed = spot;
      paint();
    }
  }
  function confirmPlace() {
    if (!placing || !myTurn()) return;
    placing = false;
    angle = angle ?? startAim(tableForMe());
    message = "";
    draw();
  }
  /** The slider shows its fill while it runs. */
  function sliderTick() {
    if (!run) return;
    run.pw = sweepPower(performance.now() - run.from);
    showSlider();
    sliderRaf = requestAnimationFrame(sliderTick);
  }
  function showSlider() {
    const pw = run?.pw ?? 0;
    sliderFill.style.transform = upright ? `scaleY(${pw / 100})` : `scaleX(${pw / 100})`;
    slider.classList.toggle("on", !!run);
  }
  function begin(by: number | "key", at: number) {
    if (!myTurn() || placing || angle === null || run) return false;
    run = { from: at, by, pw: 1 };
    cancelAnimationFrame(sliderRaf);
    sliderTick();
    return true;
  }
  /** Let go: the strength is what the slider read at the moment of release. */
  function finish(at: number) {
    if (!run) return;
    const pw = sweepPower(at - run.from);
    cancelRun();
    commit(pw);
  }
  function cancelRun() {
    run = null;
    cancelAnimationFrame(sliderRaf);
    showSlider();
  }

  const mouse = (e: PointerEvent) => e.pointerType === "mouse";
  canvas.addEventListener("pointermove", (e) => {
    if (!myTurn() || run) return;
    if (placing) return void (e.buttons || mouse(e) ? moveCue(tablePoint(e)) : undefined);
    if (mouse(e) || e.buttons) aimAt(e);
  });
  canvas.addEventListener("pointerdown", (e) => {
    if (!myTurn()) return;
    e.preventDefault();
    if (placing) {
      moveCue(tablePoint(e));
      if (mouse(e)) confirmPlace();
      else canvas.setPointerCapture(e.pointerId);
      return;
    }
    aimAt(e);
    if (mouse(e)) {
      canvas.setPointerCapture(e.pointerId);
      begin(e.pointerId, e.timeStamp);
    } else canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointerup", (e) => run?.by === e.pointerId && finish(e.timeStamp));
  canvas.addEventListener("pointercancel", (e) => run?.by === e.pointerId && cancelRun());
  canvas.addEventListener("lostpointercapture", (e) => run?.by === e.pointerId && cancelRun());
  slider.addEventListener("pointerdown", (e) => {
    if (!myTurn()) return;
    e.preventDefault();
    if (placing) return confirmPlace();
    if (angle === null) angle = startAim(tableForMe());
    slider.setPointerCapture(e.pointerId);
    begin(e.pointerId, e.timeStamp);
  });
  slider.addEventListener("pointerup", (e) => run?.by === e.pointerId && finish(e.timeStamp));
  slider.addEventListener("pointercancel", (e) => run?.by === e.pointerId && cancelRun());
  slider.addEventListener("lostpointercapture", (e) => run?.by === e.pointerId && cancelRun());
  window.addEventListener("blur", cancelRun);

  function commit(pw: number) {
    if (!myTurn() || angle === null) return;
    const shot: Aim = { ang: angle, pw };
    const cue = pv.inHand ? (placed ?? { ...TUNING.cue }) : undefined;
    sending = true;
    sentKey = turnKey;
    message = "";
    draw();
    actions
      .shoot(state, shot, cue)
      .catch(() => ((sentKey = ""), (message = "That didn't go through. The turn may have moved on.")))
      .finally(() => {
        sending = false;
        if (view) update(view, state, available);
      });
  }
  function key(e: KeyboardEvent) {
    if (e.key === "Escape" && run) {
      cancelRun();
      return;
    }
    if (!myTurn()) return;
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const step = arrows[e.key];
    if (step) {
      e.preventDefault();
      if (placing) {
        const c = cueOf(tableForMe());
        if (c) moveCue({ x: c.x + step[0] * TUNING.keys.move, y: c.y + step[1] * TUNING.keys.move });
      } else if (step[0]) {
        angle = ((angle ?? startAim(tableForMe())) + step[0] * TUNING.keys.turn + 3600) % 3600;
        message = "";
        paint();
      }
    } else if (e.key === " " && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      if (e.repeat || placing) return;
      if (angle === null) angle = startAim(tableForMe());
      begin("key", e.timeStamp);
    } else if (e.key === "Enter" && placing && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      confirmPlace();
    }
  }
  function keyUp(e: KeyboardEvent) {
    if (e.key === " " && run?.by === "key") finish(e.timeStamp);
  }

  // --- Drawing the rest.
  function drawBoard() {
    const side = (t: Team) => {
      const left = pv.left[t];
      const g = pv.groups[t];
      const group = g ? GROUP_WORDS[g] : "Open";
      const count = left ? `${left.length} left` : "";
      const pips = g ? ballsOf(g).map((id) => pip(id, !left?.includes(id))) : [];
      if (g && left && left.length === 0) pips.push(pip(8, !pv.table.some((b) => b.id === 8)));
      return h("div", { class: `tm-side team-${t}${pv.up === t && pv.phase === "play" ? " up" : ""}` }, h("span", { class: `tm-tag team-${t}` }, teamName(t)), h("span", { class: "pl-group" }, [group, count].filter(Boolean).join(" · ")), h("span", { class: "pl-pips" }, ...pips));
    };
    board.replaceChildren(side("red"), side("blue"));
    board.hidden = pv.phase !== "play" && pv.phase !== "over";
  }
  function drawStatus() {
    const t = pv.turn;
    const lo = pv.lastOutcome;
    let text = message;
    if (!text) {
      if (reveal && busy()) text = performance.now() < reveal.settled ? `${nameOf(reveal.shot.kicker)} ${reveal.shot.kicker === o.me ? "shoot" : "shoots"}…` : "";
      else if (pv.phase === "lobby" || pv.phase === "none") text = "Pick a team, then start.";
      else if (pv.phase === "over") text = pv.abandoned ? "Called off: no winner." : `${teamName(pv.winner!)} wins the match.`;
      else if (myTurn()) text = placing ? "You have the white ball in hand. Move it, then place it." : angle === null ? "Your shot. Point at the table to aim." : "Your shot. Hold the slider and let go to shoot.";
      // Nobody is said to be shooting who isn't there.
      else if (t && !waiting() && available(t.kicker)) text = `${nameOf(t.kicker)} ${t.kicker === o.me ? "shoot" : "shoots"}…`;
    }
    if (status.textContent !== text) status.textContent = text;
    const settledNow = !reveal || !busy() || performance.now() >= reveal.settled;
    const named = settledNow && lo && pv.phase !== "lobby" ? lo.note : "";
    if (why.textContent !== named) why.textContent = named;
    const mine = myTurn();
    // The strip over a waiting match has its own.
    stop.hidden = !(pv.phase === "play" && pv.mine) || strip.kind() === "left";
    // With the match waiting there may be nothing left to say in the bar.
    bar.hidden = strip.kind() === "left" && !text && !named;
    keys.hidden = longer.hidden = !mine;
    place.hidden = !(mine && placing);
    slider.classList.toggle("off", !mine || placing);
    slider.setAttribute("aria-disabled", String(!mine || placing));
  }
  function draw() {
    const mode = pv.phase === "play" || (pv.phase === "over" && busy()) ? "play" : pv.phase === "over" ? "over" : "lobby";
    lobbyCard.el.hidden = mode !== "lobby";
    stage.hidden = mode !== "play";
    overCard.el.hidden = mode !== "over";
    why.hidden = mode === "lobby";
    el.dataset.mode = mode;
    drawBoard();
    strip.update(stripShow({ view: view!, me: o.me, teams: pv.teams, running: pv.phase === "play", available, stale: !!pv.turn && actions.now() > pv.turn.at + TUNING.turnMs }));
    if (mode === "lobby") lobbyCard.update({ view: view!, teams: state.teams, rosters: pv.teams, mine: pv.mine, phase: pv.phase, available, watching: (m) => m.timer.phase === "break" && m.activity === "pool", nameOf });
    if (mode === "over") overCard.update({ teams: pv.teams, winner: pv.winner, abandoned: pv.abandoned, nameOf, again: onBreak() });
    if (mode === "play") (fit(), paint(), canvas.setAttribute("aria-label", tableWords(pv.table)));
    drawStatus();
    const mineNow = myTurn();
    if (mineNow && !wasMine) el.focus({ preventScroll: true });
    wasMine = mineNow;
  }

  /** A newly stored shot, played out the same on every screen: the roll replayed, then the stored table. */
  function play(shot: RawShot & { k: number }, before: Ball[]) {
    cancelAnimationFrame(raf);
    const rolled = roll(before, { ang: shot.ang, pw: shot.pw });
    const total = rolled.frames.length * FRAME_EVERY * TUNING.step * 1000;
    const roll0 = calm() ? 0 : Math.min(total, TUNING.revealMs);
    const ms = calm() ? 700 : roll0 + 500;
    const t0 = performance.now();
    reveal = { shot, rolled, from: t0, until: t0 + ms, settled: t0 + roll0, heard: 0, last: {} };
    actions.hear("cue", shot.kicker);
    if (calm()) {
      actions.hear(pottedOf(shot).some((id) => id !== 0) ? "pot" : "click", shot.kicker);
      draw();
    } else {
      draw();
      const tick = () => {
        if (!reveal) return;
        const now = performance.now();
        const frame = Math.floor((now - reveal.from) / (FRAME_EVERY * TUNING.step * 1000));
        while (reveal.heard < reveal.rolled.events.length && reveal.rolled.events[reveal.heard].at <= frame) {
          const ev = reveal.rolled.events[reveal.heard++];
          const id: SoundId = ev.kind === "pot" ? "pot" : ev.kind === "cushion" ? "cushion" : "click";
          if (ev.v > 12 && now - (reveal.last[id] ?? -1e9) > 70) {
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

  function update(v: RoomView, s: RawPool, a: Available) {
    view = v;
    state = s;
    available = a;
    pv = poolView(s, o.me);
    const shots = shotsOf(s);
    const news = shotNews(shown, shots.length);
    shown = shots.length;
    if (news === "drop") (cancelAnimationFrame(raf), (reveal = null));
    else if (news === "play" && pv.last && pv.lastBefore) play(pv.last, pv.lastBefore);
    if (phase !== undefined && phase !== pv.phase) {
      if (pv.phase === "play" && phase === "lobby") actions.hear("whistle", o.me);
      if (pv.phase === "over" && phase === "play" && !pv.abandoned) setTimeout(() => actions.hear("cheer", o.me), calm() ? 0 : 1200);
    }
    phase = pv.phase;
    // An aim goes stale with its turn.
    const k = pv.turn ? `${pv.turn.k}:${pv.turn.kicker}` : "";
    if (k !== turnKey) {
      turnKey = k;
      sentKey = "";
      angle = null;
      placed = null;
      message = "";
      cancelRun();
    }
    if (!pv.myShot || !pv.inHand) placing = false;
    else if (!placed) (placing = true), (placed = { ...(cueOf(pv.table) ?? TUNING.cue) });
    if (!myTurn()) cancelRun();
    draw();
  }

  return {
    el,
    update,
    close() {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(sliderRaf);
      window.removeEventListener("blur", cancelRun);
      ro.disconnect();
    },
  };
}
