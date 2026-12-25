// The Desk Hop overlay: input, the frame loop, the camera, live teammates and the results card.
// Rules live in sim.ts and world.ts; this file wires them to the DOM and to the Room's `hop` data.
import { h } from "../dom";
import { client } from "../client";
import type { HopPlayer, HopRun, RawHop } from "../room-client";
import { fitScale } from "../room-scene";
import type { SoundId } from "../sound-policy";
import type { MemberView, RoomView } from "../view-model";
import { hopBlocker, leapMeter, leaveRun, newSim, posOf, revive, REVIVE_REACH, scoreNow, step, tryLeap, tryMove, type Cause, type Dir, type SimEvent } from "./sim";
import { createHopView, type ActorFrame, type RopeFrame } from "./view";
import { CHAIN_COLORS, COLS, driftOf, gateOpens, gateRowOf, isGateRow, laneAt, roombaFront, ropeLimit, ROPE_MAX, runChains, TILE, VISIBLE_ROWS } from "./world";
import { LIVE_MS } from "./live";
import { endedBy, knockedBy } from "./brief";
import "./hop.css";

const HEARTBEAT_MS = 8000;
const SWIPE_PX = 22;
/** The row at the bottom of the screen trails the furthest row by this much. */
const CAM_LEAD = 2;

export interface HopGameOpts {
  roomId: string;
  me: string;
  /** The Room stage the overlay covers. */
  host: HTMLElement;
  run: HopRun;
  hop: RawHop;
  view: RoomView;
  play(sound: SoundId): void;
  /** What the results card's main button says, and whether it works. */
  again(): { text: string; disabled: boolean };
  onAgain(): void;
  onClose(): void;
}

export interface HopGame {
  seed: number;
  update(hop: RawHop, view: RoomView): void;
  /** The run is over for everyone: the results are up. */
  done(): boolean;
  /** Leaves the run (if still in it) and removes the overlay. */
  close(): void;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const hashOf = (s: string) => [...s].reduce((a, c) => a + c.charCodeAt(0), 0);
const typing = (e: Event) => {
  const t = e.target as HTMLElement | null;
  return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
};
const KEYS: Record<string, Dir> = { ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down", ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right" };

export function openHopGame(o: HopGameOpts): HopGame {
  const doc = o.host.ownerDocument;
  const win = doc.defaultView ?? window;
  const reduced = win.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const seed = o.run.seed;
  let hop = o.hop;
  let view = o.view;
  const worldT = () => (client.now() - o.run.startsAt) / 1000;
  /** Joined after the countdown: I play as a Chain of one so the Chains already formed stay as they are. */
  const late = client.now() > o.run.startsAt;
  const sim = newSim(seed, Math.max(0, worldT()), 4 + (hashOf(o.me) % 3));

  // ---- DOM
  const picture = createHopView();
  const score = h("div", { class: "hop-score" });
  const matesEl = h("ul", { class: "hop-mates", "aria-label": "Other players" });
  const toast = h("div", { class: "hop-toast", role: "status", "aria-live": "polite" });
  const count = h("div", { class: "hop-count", "aria-hidden": "true" });
  const hint = h("div", { class: "hop-hint", role: "status", "aria-live": "polite" });
  const leave = h("button", { class: "btn small hop-leave", "aria-label": "Leave Desk Hop", onclick: () => close() }, "✕ Leave");
  const meter = h("i");
  const leap = h("button", { class: "btn primary hop-leap", "aria-label": "Leap: two rows forward, safe in the air", onclick: () => doLeap() }, "Leap", h("span", { class: "meter" }, meter));
  const hud = h("div", { class: "hop-hud" }, score, matesEl, toast, hint, count, leave, leap);
  const box = h("div", { class: "hop-box", role: "application", "aria-label": "Desk Hop. Arrow keys or WASD to hop, Space to leap.", tabindex: -1 }, picture.el, hud);
  const overlay = h("div", { class: "hop-overlay", role: "dialog", "aria-label": "Desk Hop" }, box);
  o.host.append(overlay);

  const layout = () => {
    const k = fitScale(o.host.clientWidth, o.host.clientHeight);
    box.style.setProperty("--hop-w", `${COLS * TILE * k}px`);
    box.style.setProperty("--hop-h", `${VISIBLE_ROWS * TILE * k}px`);
    picture.el.style.transform = `scale(${k})`;
  };
  layout();
  const ro = new ResizeObserver(layout);
  ro.observe(o.host);
  box.focus({ preventScroll: true });

  // ---- Other players
  const fresh = (p: HopPlayer, nowMs: number) => nowMs - p.at <= LIVE_MS;
  const others = () => Object.entries(hop.players ?? {}).filter(([uid, p]) => uid !== o.me && p.seed === seed);
  /** Others in this run who are still Members of the Room: the HUD and results show only them. */
  const mates = () => others().filter(([uid]) => member(uid));
  const alive = () => {
    const n = client.now();
    return others().filter(([, p]) => p.state === "play" && fresh(p, n));
  };
  const finished = (p: HopPlayer) => p.state === "out" || !fresh(p, client.now());
  /** Where a teammate is now; on a spill they ride the drift since their last write. */
  const remoteCx = (p: HopPlayer, nowMs: number) => {
    let cx = p.col + 0.5;
    if (p.state === "play") {
      const lane = laneAt(seed, p.row);
      if (lane.kind === "spill") cx = Math.min(COLS + 0.5, Math.max(-0.5, cx + (driftOf(lane) * Math.max(0, nowMs - p.at)) / 1000));
    }
    return cx;
  };
  const shown = new Map<string, { row: number; cx: number }>();
  const member = (uid: string): MemberView | undefined => view.members.find((m) => m.uid === uid);

  // ---- Chains and Gates
  interface Standing {
    uid: string;
    row: number;
    col: number;
    state: "play" | "down";
  }
  /**
   * The run's Chains and their plates, from everyone who has written for this seed plus me. Out and gone players
   * stay in and late joiners play alone, so Chains don't reshuffle. Recomputed only when the roster changes.
   */
  let chainKey = "";
  let chainMemo: { chains: string[][]; plates: number[][] } = { chains: [], plates: [] };
  const chains = () => {
    const roster = [{ uid: o.me, late }, ...others().map(([uid, p]) => ({ uid, late: !!p.late }))];
    const key = roster.map((r) => `${r.uid}${r.late ? "+" : ""}`).join(" ");
    if (key !== chainKey) ((chainKey = key), (chainMemo = runChains(roster)));
    return chainMemo;
  };
  /** Who in a Chain is standing (play or down), and where. */
  const standingIn = (chain: string[]): Standing[] => {
    const out: Standing[] = [];
    for (const uid of chain) {
      if (uid === o.me) {
        if (sim.state !== "out") out.push({ uid, row: sim.hop ? -1 : sim.row, col: Math.floor(sim.cx), state: sim.state });
        continue;
      }
      const p = hop.players?.[uid];
      if (p && p.seed === seed && !finished(p)) out.push({ uid, row: p.row, col: Math.round(p.col), state: p.state === "down" ? "down" : "play" });
    }
    return out;
  };
  /** How many Gates my Chain has opened, as far as anyone has written. */
  const gatesKnown = (chain: string[]) => chain.reduce((n, uid) => (uid === o.me ? n : Math.max(n, hop.players?.[uid]?.gates ?? 0)), sim.gates);
  let blockMsg = "";
  let blockUntil = 0;
  const say = (msg: string) => {
    blockMsg = msg;
    blockUntil = Date.now() + 1600;
  };
  const blocked = (dir: Dir, leap: boolean) => {
    const why = hopBlocker(sim, dir, leap);
    if (why === "rope") say("The rope holds. Wait for your Chain");
    else if (why === "gate") say("The Gate is shut. Everyone on a plate");
  };

  // ---- Sync
  let lastPush = 0;
  let dirty = false;
  const push = () => {
    dirty = false;
    lastPush = Date.now();
    client
      .hopMove(o.roomId, { seed, ...(late ? { late } : {}), row: sim.row, col: round2(sim.cx - 0.5), state: sim.state, score: scoreNow(sim), gates: sim.gates })
      .catch((e) => console.warn("Hop not sent:", e));
  };
  /** What last knocked me over. */
  let knock: Cause | undefined;
  let bestSent = false;
  const sendBest = () => {
    if (bestSent) return;
    bestSent = true;
    client.hopBest(o.roomId, scoreNow(sim)).catch((e) => console.warn("Best not saved:", e));
  };

  const handle = (events: SimEvent[]) => {
    for (const e of events) {
      if (e.type === "hop") o.play("hop");
      else if (e.type === "land") dirty = true;
      else if (e.type === "pickup") (o.play("pickup"), (dirty = true));
      else if (e.type === "bubble") o.play("bonk");
      else if (e.type === "knock") ((knock = e.cause), o.play("bonk"), !reduced && picture.shake());
      else if (e.type === "down" || e.type === "revive") ((dirty = true), e.type === "revive" && o.play("revive"));
      else if (e.type === "out") {
        dirty = true;
        sendBest();
      }
    }
  };
  const doMove = (dir: Dir) => {
    const t = worldT();
    if (t < 0) return;
    const ev = tryMove(sim, t, dir);
    if (ev) handle(ev);
    else blocked(dir, false);
  };
  const doLeap = () => {
    const t = worldT();
    if (t < 0) return;
    const ev = tryLeap(sim, t);
    if (ev) handle(ev);
    else if (t >= sim.leapReadyAt) blocked("up", true);
  };

  // ---- Input
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      return close();
    }
    if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    const dir = KEYS[e.key];
    if (dir) {
      e.preventDefault();
      doMove(dir);
    } else if (e.key === " " || e.code === "Space") {
      const t = e.target as HTMLElement;
      if (t instanceof HTMLButtonElement && t !== leap) return; // let a focused button keep its Space
      e.preventDefault();
      if (!e.repeat) doLeap();
    }
  };
  doc.addEventListener("keydown", onKey, true);
  let drag: { x: number; y: number; fired: boolean } | null = null;
  box.addEventListener("pointerdown", (e) => {
    if ((e.target as Element).closest("button")) return;
    drag = { x: e.clientX, y: e.clientY, fired: false };
    box.setPointerCapture?.(e.pointerId);
  });
  box.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) < SWIPE_PX) return;
    doMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
    drag = { x: e.clientX, y: e.clientY, fired: true };
  });
  box.addEventListener("pointerup", () => {
    if (drag && !drag.fired) doMove("up"); // a tap hops forward
    drag = null;
  });
  box.addEventListener("pointercancel", () => (drag = null));

  // ---- Frame
  let cam = -CAM_LEAD;
  let last = performance.now();
  let raf = 0;
  let closed = false;
  let resultsKey = "";
  let showingResults = false;
  const results = h("div", { class: "hop-results frame", role: "group", "aria-label": "Results" });

  function reviveCheck(t: number) {
    const n = client.now();
    for (const [, p] of alive()) {
      if (p.row === sim.row && Math.abs(remoteCx(p, n) - sim.cx) <= REVIVE_REACH) return handle(revive(sim, t));
    }
  }

  /** Updates the rope, and opens my Chain's next Gate when everyone standing is on a plate. */
  function chainCheck() {
    const { chains: cs, plates } = chains();
    const mi = cs.findIndex((c) => c.includes(o.me));
    if (mi < 0) return;
    const mine = cs[mi];
    const stand = standingIn(mine);
    sim.ropeMax = ropeLimit(stand.filter((m) => m.uid !== o.me).map((m) => m.row));
    const known = gatesKnown(mine);
    if (known > sim.gates) {
      sim.gates = known;
      dirty = true;
    }
    if (sim.state === "out") return;
    const plateRow = gateRowOf(sim.gates) - 1;
    if (gateOpens(plates[mi], plateRow, stand)) {
      sim.gates++;
      dirty = true;
      o.play("revive");
      say(mine.length > 1 ? "Gate open! Team bonus" : "Gate open!");
    }
  }

  const done = () => sim.state === "out" && worldT() >= 0 && others().every(([, p]) => finished(p));

  function tick(t: number) {
    if (t < 0) {
      count.textContent = String(Math.ceil(-t));
      return;
    }
    if (count.textContent) count.textContent = "";
    if (sim.state === "out") return;
    handle(step(sim, t, alive().length > 0));
    chainCheck();
    if (sim.state === "down") reviveCheck(t);
    if (dirty || Date.now() - lastPush > HEARTBEAT_MS) push();
  }

  function draw(t: number, dt: number) {
    const n = client.now();
    const mine = posOf(sim, t);
    const { chains: cs, plates } = chains();
    const mi = cs.findIndex((c) => c.includes(o.me));
    const colorOf = (uid: string) => {
      const ci = cs.findIndex((c) => c.includes(uid));
      return cs.flat().length > 1 && ci >= 0 ? CHAIN_COLORS[ci % CHAIN_COLORS.length] : undefined;
    };
    const actors: ActorFrame[] = [
      {
        uid: o.me,
        name: member(o.me)?.name ?? "You",
        character: member(o.me)?.character,
        row: mine.row,
        cx: mine.cx,
        lift: reduced ? 0 : mine.lift,
        state: sim.state,
        me: true,
        inv: t < sim.invulnUntil || (!!sim.hop && sim.hop.leap),
        shield: sim.bubble && sim.state !== "out",
        color: colorOf(o.me),
      },
    ];
    // Each player's camera follows their own furthest row; once out, it follows whoever leads.
    let lead = -Infinity;
    for (const [uid, p] of others()) {
      const m = member(uid);
      if (!m) continue;
      const gone = finished(p);
      const goal = { row: p.row, cx: remoteCx(p, n) };
      let s = shown.get(uid);
      if (!s) shown.set(uid, (s = { ...goal }));
      const k = reduced ? 1 : 1 - Math.exp(-dt * 28);
      const dist = Math.hypot(goal.row - s.row, goal.cx - s.cx);
      s.row += (goal.row - s.row) * k;
      s.cx += (goal.cx - s.cx) * k;
      if (sim.state === "out" && !gone && p.state === "play") lead = Math.max(lead, p.row);
      actors.push({ uid, name: m.name, character: m.character, row: s.row, cx: s.cx, lift: reduced ? 0 : Math.min(0.4, dist * 0.5), state: gone ? "out" : p.state, me: false, inv: false, shield: false, color: colorOf(uid) });
    }
    if (sim.state !== "out") lead = sim.furthest;
    if (lead > -Infinity) {
      const target = lead - CAM_LEAD;
      cam = reduced ? Math.max(cam, target) : Math.max(cam, cam + (target - cam) * (1 - Math.exp(-dt * 7)));
    }
    const at = new Map(actors.map((a) => [a.uid, a]));
    const lit = new Set<string>();
    const ropes: RopeFrame[] = [];
    cs.forEach((chain, ci) => {
      const color = CHAIN_COLORS[ci % CHAIN_COLORS.length];
      for (const m of standingIn(chain)) if (isGateRow(m.row + 1) && plates[ci].includes(m.col)) lit.add(`${m.row},${m.col}`);
      const live = chain.map((uid) => at.get(uid)).filter((a): a is ActorFrame => !!a && a.state !== "out");
      live.sort((a, b) => a.row - b.row);
      for (let i = 1; i < live.length; i++) ropes.push({ color, a: live[i - 1], b: live[i], taut: live[i].row - live[i - 1].row >= ROPE_MAX - 0.5 });
    });
    const gates = mi >= 0 ? gatesKnown(cs[mi]) : sim.gates;
    picture.render({ seed, t, cam, roomba: roombaFront(Math.max(0, t) - sim.t0), actors, collected: sim.collected, chains: cs, mine: mi, gates, lit, ropes });
  }

  /** "2/3 on plates" when my Chain's next Gate is close. */
  const gateHint = () => {
    if (sim.state === "out") return "";
    const { chains: cs, plates: all } = chains();
    const mi = cs.findIndex((c) => c.includes(o.me));
    if (mi < 0) return "";
    const next = gateRowOf(sim.gates);
    if (sim.row >= next || sim.row < next - 6) return "";
    const stand = standingIn(cs[mi]);
    if (stand.length <= 1) return "Step on the plate to open the Gate";
    const plates = all[mi];
    const on = new Set(stand.filter((m) => m.row === next - 1 && plates.includes(m.col)).map((m) => m.col)).size;
    return `${on}/${stand.length} on plates`;
  };

  let matesKey = "";
  const hudText = () => {
    score.textContent = `Score ${scoreNow(sim)}`;
    const rows = mates().map(([uid, p]) => {
      const st = finished(p) ? "out" : p.state === "down" ? "down" : "";
      return { name: member(uid)!.name, score: p.score, st };
    });
    const key = JSON.stringify(rows);
    if (key !== matesKey) {
      matesKey = key;
      matesEl.replaceChildren(...rows.map((r) => h("li", { class: r.st }, `${r.name} ${r.score}${r.st ? ` ${r.st}` : ""}`)));
    }
    const msg =
      sim.state === "down"
        ? `${knockedBy(knock)}! A teammate can hop onto you`
        : sim.state === "out"
          ? others().some(([, p]) => !finished(p))
            ? `${endedBy(sim.cause, knock)} Score ${scoreNow(sim)}. Watching`
            : ""
          : "";
    if (toast.textContent !== msg) toast.textContent = msg;
    const hintMsg = Date.now() < blockUntil ? blockMsg : gateHint();
    if (hint.textContent !== hintMsg) hint.textContent = hintMsg;
    const ready = leapMeter(sim, worldT());
    meter.style.width = `${Math.round(ready * 100)}%`;
    leap.setAttribute("aria-disabled", String(ready < 1 || sim.state !== "play"));
  };

  function renderResults() {
    const mineScore = scoreNow(sim);
    const rows = [
      { uid: o.me, score: mineScore },
      ...mates().map(([uid, p]) => ({ uid, score: p.score })),
    ].sort((a, b) => b.score - a.score);
    const best = (uid: string) => Math.max(hop.best?.[uid] ?? 0, uid === o.me ? mineScore : 0);
    const again = o.again();
    const key = JSON.stringify([rows, view.members.map((m) => [m.uid, m.name, best(m.uid)]), again]);
    if (key === resultsKey) return;
    resultsKey = key;
    const name = (uid: string) => member(uid)?.name ?? "Someone";
    results.replaceChildren(
      h("h2", {}, endedBy(sim.cause, knock)),
      h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, "This run"), h("th", { class: "n" }, "Score"))), h("tbody", {}, ...rows.map((r) => h("tr", {}, h("td", {}, name(r.uid)), h("td", { class: "n" }, String(r.score)))))),
      h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, "Best"), h("th", { class: "n" }, "Score"))), h("tbody", {}, ...view.members.map((m) => h("tr", {}, h("td", {}, m.name), h("td", { class: "n" }, String(best(m.uid))))))),
      h(
        "div",
        { class: "row" },
        h("button", { class: "btn primary", disabled: again.disabled, onclick: () => o.onAgain() }, again.text),
        h("button", { class: "btn", onclick: () => close() }, "Back to Room"),
      ),
    );
  }

  function frame(ts: number) {
    if (closed) return;
    raf = win.requestAnimationFrame(frame);
    const dt = Math.min(0.1, (ts - last) / 1000);
    last = ts;
    const t = worldT();
    tick(t);
    draw(t, dt);
    hudText();
    if (done()) {
      if (!showingResults) {
        showingResults = true;
        box.append(results);
        resultsKey = "";
        leap.hidden = true;
      }
      // Focus the card when it appears, or when a redraw drops the focus it had; never pull focus from chat or the frame.
      const keep = resultsKey === "" || results.contains(doc.activeElement);
      renderResults();
      if (keep && !results.contains(doc.activeElement)) (results.querySelector("button:not(:disabled)") as HTMLElement | null)?.focus({ preventScroll: true });
    }
  }

  function close() {
    if (closed) return;
    closed = true;
    win.cancelAnimationFrame(raf);
    if (sim.state !== "out") {
      handle(leaveRun(sim));
      push();
    }
    doc.removeEventListener("keydown", onKey, true);
    ro.disconnect();
    picture.destroy();
    overlay.remove();
    o.onClose();
  }

  push();
  raf = win.requestAnimationFrame(frame);

  return {
    seed,
    done,
    update(nextHop, nextView) {
      hop = nextHop;
      view = nextView;
    },
    close,
  };
}
