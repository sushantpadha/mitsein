// The shootout's game screen: the lobby, the pitch (a kick, a keeper's pick, the reveal) and the winner screen.
// One screen for every Member in the Room: players pick, the rest watch. It reads the state and calls `actions`; the
// launcher keeps the match moving.
import { furniture } from "../assets";
import { h, svg } from "../dom";
import { characterSprite, fitScale } from "../room-scene";
import type { SoundId } from "../sound-policy";
import { otherTeam, teamName, type Team } from "../team-match";
import { drawBoard, endButton, personTag, teamLobby, teamOver } from "../team-match-ui";
import type { RoomView } from "../view-model";
import { cellName, COLS, inSweetSpot, meterAt, moveCell, ROWS, TUNING, type Cell, type Kick, type Outcome } from "./kick";
import { shootoutView, shotsOf, SHOOTOUT, type Available, type RawShootout, type RawShot, type RawTurn, type ShootoutView } from "./play";
import "./shootout.css";

/** The pitch's logical size, like the Room's, scaled to fit. Tunable. */
const W = 176, H = 144;
/** The goal's box on the pitch, and where the ball rests and the players stand (top-left of a 16px Character). Tunable. */
const GOAL = { x: 34, y: 14, w: 108, h: 54 };
const CELL = { w: GOAL.w / COLS, h: GOAL.h / ROWS };
const BALL = { x: 84, y: 112 };
const KICKER = { x: 56, y: 112 };
const KEEPER = { x: 80, y: 48 };

export interface ShootoutActions {
  join(team: Team | null): Promise<void>;
  start(): Promise<void>;
  kick(turn: RawTurn, kick: Kick): Promise<void>;
  dive(turn: RawTurn, dive: Cell): Promise<void>;
  /** A new lobby, with the same teams. */
  again(): Promise<void>;
  /** End the match, for everyone. */
  end(): Promise<void>;
  back(): void;
  hear(sound: SoundId, by: string): void;
}
export interface ShootoutScreen {
  el: HTMLElement;
  update(view: RoomView, state: RawShootout, available: Available): void;
  close(): void;
}

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const cellAt = (c: Cell) => ({ x: GOAL.x + c.col * CELL.w, y: GOAL.y + (ROWS - 1 - c.row) * CELL.h });
const centre = (c: Cell) => ({ x: cellAt(c).x + CELL.w / 2, y: cellAt(c).y + CELL.h / 2 });
const same = (a: Cell | null, b: Cell | null) => !!a && !!b && a.col === b.col && a.row === b.row;

export function shootoutScreen(o: { me: string; actions: ShootoutActions }): ShootoutScreen {
  const { actions } = o;
  let view: RoomView | undefined;
  let state: RawShootout = {};
  let available: Available = () => true;
  let sv: ShootoutView = shootoutView(null, o.me);
  /** My choice for the turn under way. */
  let aim: Cell | null = null;
  let dive: Cell | null = null;
  let meterStart = 0;
  let sending = false;
  let message = "";
  let raf = 0;
  let turnKey = "";
  /** The settled shots already on screen, and the shot being played out (until `until`). */
  let shown: number | undefined;
  let reveal: { shot: RawShot & { k: number }; until: number } | null = null;
  let phase: string | undefined;

  // Static parts.
  const board = h("div", { class: "tm-board" });
  const lobbyCard = teamLobby({
    title: "Penalty shootout",
    rules: `Kick ${SHOOTOUT.perRound} each a round. A level round goes to one more kick each. Win ${SHOOTOUT.roundsToWin} rounds to win. Uneven teams are fine.`,
    actions: { join: (team) => void actions.join(team), start: () => void actions.start() },
  });
  const overCard = teamOver({ actions: { again: () => void actions.again(), back: () => actions.back() } });
  const lobby = lobbyCard.el;
  const over = overCard.el;
  const sky = h("div", { class: "so-sky" });
  const net = h("div", { class: "so-goal" });
  const cells = Array.from({ length: COLS * ROWS }, (_, i) => {
    const c = { col: i % COLS, row: Math.floor(i / COLS) };
    const b = h("button", { class: "so-cell", type: "button", "aria-label": cellName(c), onclick: () => choose(c) });
    Object.assign(b.style, { left: `${cellAt(c).x}px`, top: `${cellAt(c).y}px`, width: `${CELL.w}px`, height: `${CELL.h}px` });
    return { c, b };
  });
  const keeperEl = h("div", { class: "so-person so-keeper" });
  const kickerEl = h("div", { class: "so-person so-kicker" });
  const ball = h("div", { class: "so-ball", "aria-hidden": "true" });
  const ballArt = svg(furniture.football);
  ball.append(ballArt);
  const banner = h("p", { class: "so-banner", "aria-hidden": "true", hidden: true });
  const pitch = h("div", { class: "so-pitch" }, sky, h("div", { class: "so-grass" }), net, keeperEl, ...cells.map((x) => x.b), kickerEl, ball, banner);
  const box = h("div", { class: "so-pitch-box" }, pitch);
  const stage = h("div", { class: "so-stage" }, box);
  const fit = () => {
    const k = fitScale(stage.clientWidth, stage.clientHeight);
    box.style.width = `${W * k}px`;
    box.style.height = `${H * k}px`;
    pitch.style.transform = `scale(${k})`;
  };
  const ro = new ResizeObserver(fit);
  ro.observe(stage);

  const status = h("p", { class: "tm-status", "aria-live": "polite" });
  const mark = h("span", { class: "tm-mark" });
  const sweet = h("span", { class: "tm-sweet" });
  const meter = h("div", { class: "tm-meter", role: "meter", "aria-label": "Kick power: stop it in the green", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": "0" }, sweet, mark);
  const powerText = (p: number) => `${p}, ${inSweetSpot(p) ? "in the green" : p > TUNING.sweet.to ? "too hard" : "too soft"}`;
  const go = h("button", { class: "btn primary tm-go", type: "button", onclick: () => commit() }, "Kick!");
  const stop = endButton(() => void actions.end());
  const controls = h("div", { class: "tm-controls" }, meter, go);
  const bar = h("div", { class: "tm-bar frame" }, status, controls, stop);
  const el = h("div", { class: "shootout tm-root", role: "group", "aria-label": "Penalty shootout", tabindex: -1, onkeydown: key }, board, h("div", { class: "tm-main" }, lobby, stage, over), bar);
  // The sweet spot on the meter is the tuned band.
  sweet.style.left = `${TUNING.sweet.from}%`;
  sweet.style.width = `${TUNING.sweet.to - TUNING.sweet.from}%`;

  const name = (uid: string) => view?.members.find((m) => m.uid === uid)?.name ?? "Someone";
  const member = (uid: string) => view?.members.find((m) => m.uid === uid);
  const nameOf = (uid: string) => (uid === o.me ? "You" : name(uid));
  const busy = () => !!reveal && performance.now() < reveal.until;

  const sprite = personTag;

  // --- What I can do now.
  const myTurn = () => (sv.phase === "play" && !busy() && !sending ? sv.owe : null);

  function choose(c: Cell) {
    const owe = myTurn();
    if (!owe) return;
    const now = owe === "kick" ? aim : dive;
    // Choosing the cell that is already chosen goes with it.
    if (same(now, c)) return commit();
    if (owe === "kick") {
      aim = c;
      meterStart = performance.now();
    } else dive = c;
    message = "";
    draw();
  }
  function commit() {
    const owe = myTurn();
    const turn = sv.turn;
    if (!owe || !turn) return;
    if (owe === "kick" && aim && meterStart) {
      const power = meterAt(performance.now() - meterStart);
      return send(actions.kick(turn, { ...aim, power }), inSweetSpot(power) ? "In the green. Waiting for the keeper…" : power > TUNING.sweet.to ? "Too hard! Waiting for the keeper…" : "A soft one. Waiting for the keeper…");
    }
    if (owe === "dive" && dive) send(actions.dive(turn, dive), `You dive ${cellName(dive)}. Waiting for the kick…`);
  }
  function send(p: Promise<void>, ok: string) {
    sending = true;
    message = ok;
    cancelAnimationFrame(raf);
    draw();
    p.catch(() => (message = "That didn't go through. The turn may have moved on."))
      .finally(() => {
        sending = false;
        if (view) update(view, state, available);
      });
  }
  function key(e: KeyboardEvent) {
    const owe = myTurn();
    if (!owe) return;
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      choose0(moveCell((owe === "kick" ? aim : dive) ?? { col: 1, row: 0 }, e.key), e.target);
    } else if ((e.key === " " || e.key === "Enter") && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      commit();
    }
  }
  /** An arrow key picks without committing, and keeps the focus on the cell it lands on. */
  function choose0(c: Cell, from: EventTarget | null) {
    const owe = myTurn();
    if (!owe) return;
    if (owe === "kick") {
      if (!same(aim, c)) meterStart = performance.now();
      aim = c;
    } else dive = c;
    message = "";
    draw();
    if (from instanceof HTMLButtonElement && from.classList.contains("so-cell")) cells.find((x) => same(x.c, c))?.b.focus();
  }
  // --- Drawing.
  const drawBoard0 = () => drawBoard(board, { phase: sv.phase, standing: sv.standing, up: sv.up }, SHOOTOUT, { hit: "goal", miss: "miss", none: "no kicks yet" });

  const drawLobby = () =>
    lobbyCard.update({
      view: view!,
      teams: state.teams,
      rosters: sv.teams,
      mine: sv.mine,
      phase: sv.phase,
      available,
      watching: (m) => m.timer.phase === "break" && m.activity === "football",
      nameOf,
    });

  const drawOver = () => overCard.update({ teams: sv.teams, standing: sv.standing, winner: sv.winner, abandoned: sv.abandoned, nameOf });

  /** Who stands on the pitch: the shot being played out, else the turn under way. Redrawn only when it changes. */
  let peopleKey = "";
  function drawPeople() {
    const shot = reveal && busy() ? reveal.shot : null;
    const t = shot ?? sv.turn;
    if (!t) return;
    const team = shot ? shot.team : sv.up;
    const key = JSON.stringify([shot?.k, t.kicker, t.keeper, team, view?.members.map((m) => [m.uid, m.character])]);
    if (key === peopleKey) return;
    const sameShot = !!shot && peopleKey.startsWith(`[${shot.k},`);
    peopleKey = key;
    kickerEl.replaceChildren(sprite(member(t.kicker), team ?? undefined, nameOf(t.kicker)));
    keeperEl.replaceChildren(sprite(member(t.keeper), team ? otherTeam(team) : undefined, nameOf(t.keeper)));
    Object.assign(kickerEl.style, { left: `${KICKER.x}px`, top: `${KICKER.y}px`, zIndex: String(KICKER.y) });
    Object.assign(keeperEl.style, { left: `${KEEPER.x}px`, top: `${KEEPER.y}px`, zIndex: "20" });
    if (!sameShot) resetBall();
  }
  function resetBall() {
    Object.assign(ball.style, { left: `${BALL.x}px`, top: `${BALL.y}px`, transform: "none", opacity: "1" });
    keeperEl.style.transform = "none";
    banner.hidden = true;
  }

  function drawStatus() {
    const t = sv.turn;
    const owe = myTurn();
    const mine = sv.mine;
    let text = message;
    if (!text) {
      if (reveal && busy()) text = resultLine(reveal.shot);
      else if (sv.phase === "lobby" || sv.phase === "none") text = "Pick a team, then start.";
      else if (sv.phase === "over") text = sv.abandoned ? "Called off: a team has nobody playing." : `${teamName(sv.winner!)} wins the shootout.`;
      else if (owe === "kick") text = aim ? "Stop the marker in the green, then Kick!" : "Your kick: tap where to aim.";
      else if (owe === "dive") text = dive ? "Dive!" : "Your dive: tap where the keeper goes.";
      else if (t) {
        const waiting = !t.kicked ? `${nameOf(t.kicker)} ${t.kicker === o.me ? "kick" : "kicks"}…` : `${nameOf(t.keeper)} ${t.keeper === o.me ? "dive" : "dives"}…`;
        text = !mine ? `Watching: ${waiting}` : t.kicker === o.me || t.keeper === o.me ? `Picked. Waiting: ${waiting}` : `${nameOf(t.kicker)} kicks, ${nameOf(t.keeper)} keeps.`;
      }
    }
    if (status.textContent !== text) status.textContent = text;
    // The controls: the meter and Kick for a kick, Dive for a dive.
    controls.hidden = !owe;
    meter.hidden = owe !== "kick" || !aim;
    go.textContent = owe === "kick" ? "Kick!" : "Dive!";
    go.disabled = !(owe === "kick" ? aim : dive);
    go.hidden = !owe;
    stop.hidden = !(sv.phase === "play" && mine);
    // The cells.
    for (const { c, b } of cells) {
      b.disabled = !owe;
      b.setAttribute("aria-pressed", String(same(owe === "kick" ? aim : owe === "dive" ? dive : null, c)));
      b.classList.toggle("picked", same(owe === "kick" ? aim : owe === "dive" ? dive : null, c));
      b.classList.toggle("aimed", !!reveal && busy() && same(reveal.shot, c));
      b.classList.toggle("dived", !!reveal && busy() && reveal.shot.dcol === c.col && reveal.shot.drow === c.row);
    }
  }

  const resultLine = (s: RawShot) =>
    s.outcome === "goal" ? `GOAL! ${name(s.kicker)} scores.` : s.outcome === "saved" ? `SAVED! ${name(s.keeper)} keeps it out.` : `Over the bar! ${name(s.kicker)} hit it too hard.`;

  function meterLoop() {
    cancelAnimationFrame(raf);
    if (myTurn() !== "kick" || !aim || !meterStart) return;
    const frame = () => {
      const p = meterAt(performance.now() - meterStart);
      mark.style.left = `${p}%`;
      meter.setAttribute("aria-valuenow", String(p));
      meter.setAttribute("aria-valuetext", powerText(p));
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }

  function draw() {
    const mode = sv.phase === "play" || (sv.phase === "over" && busy()) ? "play" : sv.phase === "over" ? "over" : "lobby";
    lobby.hidden = mode !== "lobby";
    stage.hidden = mode !== "play";
    over.hidden = mode !== "over";
    el.dataset.mode = mode;
    drawBoard0();
    if (mode === "lobby") drawLobby();
    if (mode === "over") drawOver();
    if (mode === "play") (fit(), drawPeople());
    drawStatus();
    meterLoop();
    // My turn has just come: the keys are mine.
    const mineNow = !!myTurn();
    if (mineNow && !wasMine) el.focus({ preventScroll: true });
    wasMine = mineNow;
  }
  let wasMine = false;

  /** A newly settled shot, played out the same on every screen: the kick, the dive, the result. */
  function play(shot: RawShot & { k: number }) {
    reveal = { shot, until: performance.now() + (calm() ? 900 : TUNING.revealMs) };
    actions.hear("kick", shot.kicker);
    setTimeout(() => actions.hear(shot.outcome === "goal" ? "goal" : shot.outcome === "saved" ? "save" : "miss", shot.kicker), calm() ? 0 : 450);
    draw();
    const to = shot.outcome === "over" ? { x: centre(shot).x, y: GOAL.y - 14 } : centre(shot);
    const ballTo = { x: to.x - 3.5, y: to.y - 3.5 };
    const dv = centre({ col: shot.dcol, row: shot.drow });
    const lean = shot.dcol === 1 ? 0 : shot.dcol < 1 ? -35 : 35;
    const keeperTo = { x: dv.x - (KEEPER.x + 8), y: dv.y - (KEEPER.y + 8) };
    banner.textContent = shot.outcome === "goal" ? "GOAL!" : shot.outcome === "saved" ? "SAVED!" : "OVER!";
    banner.className = `so-banner ${shot.outcome}`;
    banner.hidden = false;
    const moves = [
      [ball, { left: `${ballTo.x}px`, top: `${ballTo.y}px`, transform: "scale(0.7)", opacity: shot.outcome === "over" ? "0.8" : "1" }, 450],
      [keeperEl, { transform: `translate(${keeperTo.x}px, ${keeperTo.y}px) rotate(${lean}deg)` }, 420],
    ] as const;
    for (const [node, style, ms] of moves) {
      const from = node === ball ? { left: `${BALL.x}px`, top: `${BALL.y}px`, transform: "none" } : { transform: "none" };
      if (!calm()) node.animate([from, style], { duration: ms, easing: "ease-out" });
      Object.assign(node.style, style);
    }
    setTimeout(() => view && update(view, state, available), reveal.until - performance.now() + 30);
  }

  function update(v: RoomView, s: RawShootout, a: Available) {
    view = v;
    state = s;
    available = a;
    sv = shootoutView(s, o.me);
    const shots = shotsOf(s);
    // The first look is history; a later shot is played out.
    if (shown === undefined) shown = shots.length;
    else if (shots.length > shown) {
      shown = shots.length;
      play(shots[shots.length - 1]);
    }
    if (phase !== undefined && phase !== sv.phase) {
      if (sv.phase === "play" && phase === "lobby") actions.hear("whistle", o.me);
      if (sv.phase === "over" && phase === "play" && !sv.abandoned) setTimeout(() => actions.hear("cheer", o.me), calm() ? 0 : TUNING.revealMs);
    }
    phase = sv.phase;
    // A pick goes stale with its turn.
    const k = sv.turn ? `${sv.turn.k}` : "";
    if (k !== turnKey) {
      turnKey = k;
      aim = dive = null;
      meterStart = 0;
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
