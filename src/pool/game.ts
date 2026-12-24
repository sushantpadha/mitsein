// Pool's game screen: the lobby, the table (aim, shoot, watch the roll) and the winner screen. One screen for every
// Member in the Room: players shoot, the rest watch. It reads the state and calls `actions`; the launcher keeps the
// match moving. The table is a canvas drawn pixel by pixel at its own size (176 by 96) and scaled up to fit.
import { h } from "../dom";
import type { SoundId } from "../sound-policy";
import { teamName, type Available, type Team } from "../team-match";
import { drawBoard, endButton, teamLobby, teamOver } from "../team-match-ui";
import type { RoomView } from "../view-model";
import { aimFromPull, dirOf, firstContact, FRAME_EVERY, POCKETS, pullLength, roll, TUNING, type Aim, type Ball, type Rolled } from "./physics";
import { poolView, POOL, pointsOf, pottedOf, shotsOf, type PoolView, type RawPool, type RawShot } from "./play";
import "./pool.css";

/** The table drawing's size: the playfield with a rail round it. Tunable. */
const RAIL = 8;
const W = TUNING.table.w + 2 * RAIL, H = TUNING.table.h + 2 * RAIL;
/** How near the cue ball a drag may start, in table px (generous, for a finger). */
const GRAB = 22;
const BALL_COLOURS = ["#f4f1e8", "#e0453c", "#f2c230", "#3c6fc4", "#3fae5a", "#8a4fb8", "#e8812e"];
const BALL_NAMES = ["white", "red", "yellow", "blue", "green", "purple", "orange"];
/** Where every ball is, for a screen reader: across and down the table, in percent. */
export const tableWords = (balls: Ball[]) =>
  `Pool table. ${balls.map((b) => `${BALL_NAMES[b.id]} ${Math.round((b.x / TUNING.table.w) * 100)} across, ${Math.round((b.y / TUNING.table.h) * 100)} down`).join("; ")}.`;

export interface PoolActions {
  join(team: Team | null): Promise<void>;
  start(): Promise<void>;
  shoot(state: RawPool, aim: Aim): Promise<void>;
  again(): Promise<void>;
  end(): Promise<void>;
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
function startAim(table: Ball[]): Aim {
  const cue = table.find((b) => b.id === 0);
  const near = table.filter((b) => b.id !== 0).sort((a, b) => (cue ? Math.hypot(a.x - cue.x, a.y - cue.y) - Math.hypot(b.x - cue.x, b.y - cue.y) : 0))[0];
  if (!cue || !near) return { ang: 0, pw: 50 };
  const turns = Math.atan2(near.y - cue.y, near.x - cue.x) / (2 * Math.PI);
  return { ang: Math.round((((turns % 1) + 1) % 1) * 3600) % 3600, pw: 50 };
}

export function poolScreen(o: { me: string; actions: PoolActions }): PoolScreen {
  const { actions } = o;
  let view: RoomView | undefined;
  let state: RawPool = {};
  let available: Available = () => true;
  let pv: PoolView = poolView(null, o.me);
  /** My aim for the shot under way, and whether a finger or mouse is dragging it now. */
  let aim: Aim | null = null;
  let dragging = false;
  let sending = false;
  /** The turn my shot went in for: it may still be showing after the write is done. */
  let sentKey = "";
  let message = "";
  let turnKey = "";
  let shown: number | undefined;
  let phase: string | undefined;
  /** The shot being played out on this screen: its frames, from when, and when the next turn can be taken. */
  let reveal: { shot: RawShot & { k: number }; rolled: Rolled; from: number; until: number; settled: number; heard: number; last: Record<string, number> } | null = null;
  let raf = 0;
  let wasMine = false;

  // Static parts.
  const board = h("div", { class: "tm-board" });
  const lobbyCard = teamLobby({
    title: "Pool",
    rules: `Take ${POOL.perRound} shots each a round: drag back from the white ball to aim, pull further to hit harder. Every ball you pot scores. Clearing the table ends the round. A level round goes to one more shot each. Win ${POOL.roundsToWin} rounds to win.`,
    actions: { join: (team) => void actions.join(team), start: () => void actions.start() },
  });
  const overCard = teamOver({ actions: { again: () => void actions.again(), back: () => actions.back() } });
  const canvas = h("canvas", { class: "pl-table", width: String(W), height: String(H), "aria-label": "Pool table", role: "img" });
  const ctx = canvas.getContext("2d")!;
  const box = h("div", { class: "pl-box" }, canvas);
  const stage = h("div", { class: "pl-stage" }, box);
  const fit = () => {
    const w = stage.clientWidth, hgt = stage.clientHeight;
    const k = Math.min(w / W, hgt / H);
    const s = Math.max(1, w < 600 ? k : Math.floor(k));
    box.style.width = `${W * s}px`;
    box.style.height = `${H * s}px`;
  };
  const ro = new ResizeObserver(() => (fit(), paint()));
  ro.observe(stage);

  const status = h("p", { class: "tm-status", "aria-live": "polite" });
  const fill = h("span", { class: "pl-fill" });
  const meter = h("div", { class: "tm-meter pl-power", role: "meter", "aria-label": "Shot power", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": "0" }, fill);
  const go = h("button", { class: "btn primary pl-go", type: "button", onclick: () => commit() }, "Shoot!");
  const stop = endButton(() => void actions.end());
  const controls = h("div", { class: "tm-controls" }, meter, go);
  const keys = h("p", { class: "pl-keys" }, "Keys: ◀ ▶ turn, ▲ ▼ power, Enter shoots.");
  const bar = h("div", { class: "tm-bar frame" }, status, controls, keys, stop);
  const el = h("div", { class: "pool tm-root", role: "group", "aria-label": "Pool", tabindex: -1, onkeydown: key }, board, h("div", { class: "tm-main" }, lobbyCard.el, stage, overCard.el), bar);

  const name = (uid: string) => view?.members.find((m) => m.uid === uid)?.name ?? "Someone";
  const nameOf = (uid: string) => (uid === o.me ? "You" : name(uid));
  const busy = () => !!reveal && performance.now() < reveal.until;
  const myTurn = () => pv.phase === "play" && pv.myShot && !busy() && !sending && turnKey !== sentKey;
  const cueOf = (t: Ball[]) => t.find((b) => b.id === 0);

  // --- The table's drawing.
  const bg = document.createElement("canvas");
  bg.width = W;
  bg.height = H;
  const px = (c: CanvasRenderingContext2D, x: number, y: number, w = 1, hh = 1) => c.fillRect(Math.round(x), Math.round(y), w, hh);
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
    // The head string, where the cue ball starts.
    c.fillStyle = "#58b672";
    for (let y = RAIL; y < RAIL + TUNING.table.h; y += 4) c.fillRect(RAIL + TUNING.cue.x, y, 1, 2);
    c.fillStyle = "#16120f";
    for (const p of POCKETS) drawDisc(c, RAIL + p.x, RAIL + p.y, p.r - 0.5);
  }
  drawTable();

  function drawBall(c: CanvasRenderingContext2D, b: { id: number; x: number; y: number }, alpha = 1) {
    const x = Math.round(RAIL + b.x) - 3, y = Math.round(RAIL + b.y) - 3;
    const disc = [[2, 3], [1, 5], [0, 7], [0, 7], [0, 7], [1, 5], [2, 3]] as const;
    c.globalAlpha = alpha;
    c.fillStyle = "#16120f";
    disc.forEach(([off, n], i) => c.fillRect(x + off, y + i, n, 1));
    c.fillStyle = BALL_COLOURS[b.id % BALL_COLOURS.length];
    [[1, 3], [0, 5], [0, 5], [0, 5], [1, 3]].forEach(([off, n], i) => c.fillRect(x + 1 + off, y + 1 + i, n, 1));
    c.fillStyle = b.id === 0 ? "#c9c4b4" : "rgba(0,0,0,0.25)";
    c.fillRect(x + 4, y + 4, 2, 1);
    c.fillStyle = "#fff";
    c.fillRect(x + 2, y + 2, 1, 1);
    c.globalAlpha = 1;
  }
  /** A dotted line, in whole pixels. */
  function dots(c: CanvasRenderingContext2D, a: { x: number; y: number }, b: { x: number; y: number }, colour: string, every = 2) {
    const n = Math.round(Math.hypot(b.x - a.x, b.y - a.y));
    c.fillStyle = colour;
    for (let i = 0; i <= n; i += every) c.fillRect(Math.round(RAIL + a.x + ((b.x - a.x) * i) / (n || 1)), Math.round(RAIL + a.y + ((b.y - a.y) * i) / (n || 1)), 1, 1);
  }

  /** The balls on show now: the replay's frame while one plays, otherwise the table as stored. */
  function shown0(now: number): Ball[] {
    if (reveal && now < reveal.until && !calm()) {
      const { rolled } = reveal;
      const i = Math.min(rolled.frames.length - 1, Math.floor((now - reveal.from) / (FRAME_EVERY * TUNING.step * 1000)));
      if (i < rolled.frames.length - 1) return rolled.ids.flatMap((id, j) => (rolled.frames[i][j * 2] === -1 ? [] : [{ id, x: rolled.frames[i][j * 2], y: rolled.frames[i][j * 2 + 1] }]));
      return pv.last ? fromLast(pv.last) : pv.table;
    }
    // Under reduced motion the stored result shows at once; after the hold, the table for the next shot.
    return reveal && now < reveal.until && pv.last ? fromLast(pv.last) : pv.table;
  }
  const fromLast = (s: RawShot) => Object.entries(s.pos).map(([id, p]) => ({ id: Number(id), x: p.x / 10, y: p.y / 10 }));

  function paint() {
    const now = performance.now();
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(bg, 0, 0);
    const balls = shown0(now);
    const cue = cueOf(balls);
    if (cue && aim && myTurn()) drawAim(cue);
    for (const b of balls.filter((x) => x.id !== 0)) drawBall(ctx, b);
    if (cue) drawBall(ctx, cue);
  }
  /** The stick behind the cue ball (as long as the power), and the guide line ahead to the first thing it touches. */
  function drawAim(cue: Ball) {
    if (!aim) return;
    const d = dirOf(aim.ang);
    const back = { x: cue.x - d.x * (5 + pullLength(aim.pw)), y: cue.y - d.y * (5 + pullLength(aim.pw)) };
    dots(ctx, { x: cue.x - d.x * 5, y: cue.y - d.y * 5 }, back, "#e8c98a", 1);
    dots(ctx, { x: cue.x - d.x * 5, y: cue.y - d.y * 5 + 1 }, { x: back.x, y: back.y + 1 }, "#8a5a34", 1);
    if (TUNING.guideLen <= 0) return;
    const hit = firstContact(view ? pv.table : [], aim.ang);
    const len = Math.min(hit.dist, TUNING.guideLen);
    dots(ctx, cue, { x: cue.x + d.x * len, y: cue.y + d.y * len }, "rgba(255,255,255,0.9)", 3);
    if (hit.hit === "ball" && hit.dist <= TUNING.guideLen) {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = "#fff";
      const gx = Math.round(RAIL + cue.x + d.x * hit.dist) - 3, gy = Math.round(RAIL + cue.y + d.y * hit.dist) - 3;
      [[2, 3], [1, 5], [0, 7], [0, 7], [0, 7], [1, 5], [2, 3]].forEach(([off, n], i) => ctx.fillRect(gx + off, gy + i, n, 1));
      ctx.globalAlpha = 1;
    }
  }

  // --- What I can do now.
  function logicalPoint(e: PointerEvent) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W - RAIL, y: ((e.clientY - r.top) / r.height) * H - RAIL };
  }
  function drag(e: PointerEvent) {
    const cue = cueOf(pv.table);
    if (!cue) return;
    const p = logicalPoint(e);
    // The shot goes the other way from where I pull, as when pulling a cue back.
    const next = aimFromPull(cue, { x: 2 * cue.x - p.x, y: 2 * cue.y - p.y });
    if (next) {
      aim = next;
      message = "";
      draw();
    }
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (!myTurn()) return;
    const cue = cueOf(pv.table);
    const p = logicalPoint(e);
    if (!cue || (!aim && Math.hypot(p.x - cue.x, p.y - cue.y) > GRAB)) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    dragging = true;
    drag(e);
  });
  canvas.addEventListener("pointermove", (e) => dragging && drag(e));
  const release = () => (dragging = false);
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  function commit() {
    if (!myTurn() || !aim) return;
    const shot = aim;
    sending = true;
    sentKey = turnKey;
    message = "Shot!";
    draw();
    actions
      .shoot(state, shot)
      .catch(() => ((sentKey = ""), (message = "That didn't go through. The turn may have moved on.")))
      .finally(() => {
        sending = false;
        if (view) update(view, state, available);
      });
  }
  function key(e: KeyboardEvent) {
    if (!myTurn()) return;
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-TUNING.keys.turn, 0], ArrowRight: [TUNING.keys.turn, 0], ArrowUp: [0, TUNING.keys.power], ArrowDown: [0, -TUNING.keys.power] };
    const step = arrows[e.key];
    if (step) {
      e.preventDefault();
      const a = aim ?? startAim(pv.table);
      aim = { ang: (a.ang + step[0] + 3600) % 3600, pw: clamp(a.pw + step[1], 1, 100) };
      message = "";
      draw();
    } else if ((e.key === " " || e.key === "Enter") && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      commit();
    }
  }

  // --- Drawing the rest.
  const resultLine = (s: RawShot) => {
    const n = pointsOf(s), scratch = pottedOf(s).includes(0);
    const who = nameOf(s.kicker);
    return `${n ? `${who} potted ${n} ball${n > 1 ? "s" : ""}!` : scratch ? `${who} potted the white ball.` : `${who} missed.`}${n && scratch ? " The white ball went in too." : ""}${Object.keys(s.pos).length === 1 ? " The table is cleared!" : ""}`;
  };
  function drawStatus() {
    const t = pv.turn;
    let text = message;
    if (!text) {
      if (reveal && busy()) text = performance.now() < reveal.settled ? `${nameOf(reveal.shot.kicker)} ${reveal.shot.kicker === o.me ? "shoot" : "shoots"}…` : resultLine(reveal.shot);
      else if (pv.phase === "lobby" || pv.phase === "none") text = "Pick a team, then start.";
      else if (pv.phase === "over") text = pv.abandoned ? "Called off: a team has nobody playing." : `${teamName(pv.winner!)} wins the match.`;
      else if (myTurn()) text = aim ? "Pull further to hit harder, then Shoot!" : "Your shot: drag back from the white ball to aim.";
      else if (t) text = pv.mine ? `${nameOf(t.kicker)} ${t.kicker === o.me ? "shoot" : "shoots"}…` : `Watching: ${nameOf(t.kicker)} shoots…`;
    }
    if (status.textContent !== text) status.textContent = text;
    const mine = myTurn();
    controls.hidden = !mine;
    go.disabled = !aim;
    fill.style.width = `${aim?.pw ?? 0}%`;
    meter.setAttribute("aria-valuenow", String(aim?.pw ?? 0));
    meter.setAttribute("aria-valuetext", aim ? `Power ${aim.pw}, pointing ${Math.round(aim.ang / 10)} degrees` : "Not aimed");
    stop.hidden = !(pv.phase === "play" && pv.mine);
    keys.hidden = !mine;
  }
  function draw() {
    const mode = pv.phase === "play" || (pv.phase === "over" && busy()) ? "play" : pv.phase === "over" ? "over" : "lobby";
    lobbyCard.el.hidden = mode !== "lobby";
    stage.hidden = mode !== "play";
    overCard.el.hidden = mode !== "over";
    el.dataset.mode = mode;
    drawBoard(board, { phase: pv.phase, standing: pv.standing, up: pv.up }, POOL, { hit: "potted", miss: "no pot", none: "no shots yet" });
    if (mode === "lobby") lobbyCard.update({ view: view!, teams: state.teams, rosters: pv.teams, mine: pv.mine, phase: pv.phase, available, watching: (m) => m.timer.phase === "break" && m.activity === "pool", nameOf });
    if (mode === "over") overCard.update({ teams: pv.teams, standing: pv.standing, winner: pv.winner, abandoned: pv.abandoned, nameOf });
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
    // The result is said once the balls have stopped, not before.
    reveal = { shot, rolled, from: t0, until: t0 + ms, settled: t0 + roll0, heard: 0, last: {} };
    actions.hear("cue", shot.kicker);
    if (calm()) {
      // No motion: jump to where the balls ended, with one sound for the result.
      actions.hear(pointsOf(shot) ? "pot" : "click", shot.kicker);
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
    // The first look is history; a later shot is played out.
    if (shown === undefined) shown = shots.length;
    else if (shots.length > shown) {
      shown = shots.length;
      if (pv.last && pv.lastBefore) play(pv.last, pv.lastBefore);
    }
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
      aim = null;
      message = "";
    }
    draw();
  }

  return {
    el,
    update,
    close() {
      cancelAnimationFrame(raf);
      ro.disconnect();
    },
  };
}