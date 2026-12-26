// The Games table's popup: walk to the table, then the board. Its own chunk: import it with `import()`.
import { client } from "../client";
import { GAMES_TABLE_SPOT } from "../desk-layout";
import { h, svg } from "../dom";
import type { Popup, Popups } from "../popup";
import { characterSprite } from "../room-scene";
import type { SoundId } from "../sound-policy";
import { memberColor } from "../theme";
import type { MemberView, RoomView } from "../view-model";
import { untilThere } from "../walk-end";
import { free, games, gameSig, gone, otherPlayer, plays, replay, resultDue, STALE, type GameKind, type PastGame, type Position, type RawTable, type Side } from "./game";
import { sawGame, sawResult, seenResult, tableMark } from "./mark";

export interface TableUiOptions {
  roomId: string;
  popups: Popups;
  view(): RoomView | null;
  walking(uid: string): boolean;
  /** Plays a sound on this device. */
  hear?(sound: SoundId): void;
  /** The Games table in the scene, whose mark goes once its end has been seen. */
  table(): HTMLElement | null;
}
export type TableUi = ReturnType<typeof tableUi>;

const about: Record<GameKind, string> = {
  othello: "Trap your friend's pieces between yours to turn them over.",
  four: "Be the first to line up four in a row.",
};
const rules: Record<GameKind, string> = {
  othello: "Trap their pieces in a line between yours to turn them over. Most pieces at the end wins.",
  four: "Line up four in a row, across, down or on a slant.",
};

export function tableUi(o: TableUiOptions) {
  let waiting: (() => void) | undefined;
  const cancel = () => (waiting?.(), (waiting = undefined));
  let open: { popup: Popup; body: HTMLElement } | undefined;
  let shown = "";
  /** "Put it away" was pressed once on a game still being played. */
  let asking = false;
  let busy = false;
  let failed = false;
  /** The last result first shown in this popup, which stays for as long as it is open. */
  let showing: string | undefined;
  /** The game and move count last drawn: only a move that arrives while I watch is animated and heard. */
  let drawn: { n: number; moves: number } | undefined;

  function act(write: () => Promise<void>) {
    if (busy) return;
    busy = true;
    failed = false;
    asking = false;
    write()
      .catch((e) => ((failed = true), console.warn("The Games table:", e)))
      // No forced redraw: a move's own has already started its animation.
      .finally(() => ((busy = false), update()));
  }

  const button = (key: string, label: string, onclick: () => void, cls = "") => h("button", { type: "button", class: `btn small ${cls}`, "data-key": key, onclick }, label);

  function update() {
    const view = o.view(), me = view?.members.find((m) => m.isMe);
    if (!open || !view || !me) return;
    // A Focus is quiet: the board goes.
    if (me.timer.phase === "focus") return open.popup.close();
    const t = view.gamesTable;
    const stale = !!t && !t.over && t.at + STALE < client.now();
    const next = JSON.stringify([t, view.members.map((m) => [m.uid, m.name, m.desk, m.character]), asking, failed, stale]);
    if (next === shown) return;
    shown = next;
    const { body } = open;
    const active = body.ownerDocument.activeElement as HTMLElement | null;
    const held = body.contains(active) ? (active!.dataset.key ?? "") : undefined;
    body.replaceChildren(...content(view, me, t));
    if (held !== undefined) (body.querySelector<HTMLElement>(`[data-key="${held}"]`) ?? body).focus({ preventScroll: true });
    if (t?.over && plays(t, me.uid)) {
      sawGame(o.roomId, me.uid, t.at);
      const el = o.table();
      if (el) tableMark(el, view);
    }
  }

  function content(view: RoomView, me: MemberView, t: RawTable | undefined): HTMLElement[] {
    const members = new Map(view.members.map((m) => [m.uid, m]));
    const ids = new Set(members.keys());
    const name = (uid: string) => (uid === me.uid ? "You" : (members.get(uid)?.name ?? "Someone"));
    const piece = (uid: string | undefined, cls = "") => {
      const m = uid ? members.get(uid) : undefined;
      return h("span", { class: `gt-piece ${cls}`, style: m ? `--member: ${memberColor(m.desk)}` : "", "aria-hidden": "true" }, characterSprite(m?.character));
    };
    const status = (text: string) => h("p", { class: "gt-status", role: "status" }, failed ? "That didn't go through. Please try again." : text);
    const line = (cls: string, text: string) => h("p", { class: cls }, text);
    /** How the game before went: always if `early`, and otherwise until each of its players has seen it. */
    const past = (p: PastGame | undefined, early = true) => {
      if (!p || !(early || showing === gameSig(p) || resultDue(p, me.uid, seenResult(o.roomId, me.uid)))) return [];
      const end = replay(p.game, p.log);
      if (!end.over) return [];
      if (p.first === me.uid || p.other === me.uid) (sawResult(o.roomId, me.uid, gameSig(p)), (showing = gameSig(p)));
      return [line("gt-past", `Last time: ${result(end, p.game, p.first, p.other)}`)];
    };
    /** "Bob won at Othello, 20 to 16." */
    function result(end: Position, kind: GameKind, first: string, other: string) {
      if (end.winner === undefined) return `${games[kind].name} ended in a draw.`;
      const who = name(end.winner === 0 ? first : other);
      if (kind === "four") return `${who} got four in a row.`;
      const [a, b] = end.count;
      return `${who} won at Othello, ${Math.max(a, b)} to ${Math.min(a, b)}.`;
    }
    const offer = () =>
      h(
        "div",
        { class: "gt-games" },
        ...(Object.keys(games) as GameKind[]).map((kind) =>
          h(
            "button",
            { type: "button", class: "btn gt-game", "data-key": kind, onclick: () => act(() => client.setOutGame(o.roomId, kind)) },
            h("b", {}, games[kind].name),
            h("small", {}, about[kind]),
          ),
        ),
      );
    const putAway = () => button("away", "Put it away", () => act(() => client.clearGame(o.roomId, t?.at)));

    if (!t) return [status("Pick a game. It stays on the table, so you can each play a turn whenever you pass by."), offer()];

    const away = gone(t, ids);
    // A finished game still shows how it ended.
    if (away !== undefined && !t.over) return [status("One of the players has left the Room, so this game can't go on."), offer()];

    if (!t.guest) {
      drawn = undefined;
      const title = h("h3", { class: "gt-name" }, games[t.game].name);
      if (t.host === me.uid)
        return [title, status("The board is set out. The game starts as soon as a friend sits down, even if you've gone by then."), h("div", { class: "gt-seats" }, piece(me.uid), h("span", { class: "gt-piece gt-empty", "aria-hidden": "true" })), ...past(t.last), h("div", { class: "gt-actions" }, putAway())];
      return [
        title,
        status(`${name(t.host)} set out ${games[t.game].name} and saved you a seat.`),
        h("div", { class: "gt-seats" }, piece(t.host), h("span", { class: "gt-piece gt-empty", "aria-hidden": "true" })),
        line("gt-rule", rules[t.game]),
        ...past(t.last),
        h("div", { class: "gt-actions" }, button("sit", "Sit down and start", () => act(() => client.sitAtGame(o.roomId, t.at)), "primary"), ...(free(t, ids, client.now()) ? [putAway()] : [])),
      ];
    }

    const g = games[t.game], end = replay(t.game, t.log), players = [t.first!, otherPlayer(t, t.first!)!] as const;
    const mine = plays(t, me.uid), myTurn = !end.over && t.turn === me.uid;
    const fresh = drawn && drawn.n === t.n && end.moves > drawn.moves;
    drawn = { n: t.n, moves: end.moves };
    if (fresh) o.hear?.("block");

    const chip = (side: Side) =>
      h(
        "div",
        { class: `gt-player${!end.over && end.next === side ? " up" : ""}${end.over && end.winner === side ? " won" : ""}` },
        piece(players[side]),
        h("span", { class: "gt-who" }, name(players[side])),
        t.game === "othello" ? h("b", { class: "gt-count", "aria-label": `${end.count[side]} pieces` }, String(end.count[side])) : null,
      );

    const where = (i: number) => `row ${((i / g.cols) | 0) + 1}, column ${(i % g.cols) + 1}`;
    const playable = new Set(myTurn ? end.legal : []);
    const cells = end.board.map((side, i) => {
      const cls = [
        "gt-cell",
        i === end.last ? "last" : "",
        fresh && i === end.last ? "fresh" : "",
        end.turned.includes(i) ? (fresh ? "turned fresh" : "turned") : "",
        end.line.includes(i) ? "line" : "",
        playable.has(i) ? "open" : "",
      ].filter(Boolean).join(" ");
      const holds = side === undefined ? null : piece(players[side], `p${side}`);
      const label = side === undefined ? "" : `${name(players[side])}, ${where(i)}${i === end.last ? ", the last move" : ""}`;
      // Othello's open cells are its buttons; Drop four's are whole columns, laid over the board below.
      if (t.game === "othello" && playable.has(i))
        return h("button", { type: "button", class: cls, "data-key": `c${i}`, "aria-label": `Play ${where(i)}`, onclick: () => act(() => client.playMove(o.roomId, i)) });
      return h("div", { class: cls, ...(label && { role: "img", "aria-label": label }) }, holds);
    });
    const columns =
      t.game === "four"
        ? [...playable].map((i) =>
            h("button", { type: "button", class: "gt-column", "data-key": `c${i % g.cols}`, "aria-label": `Drop a piece in column ${(i % g.cols) + 1}`, style: `--col: ${i % g.cols}`, onclick: () => act(() => client.playMove(o.roomId, i)) }),
          )
        : [];
    const board = h("div", { class: `gt-board gt-${t.game}${myTurn ? " mine" : ""}`, role: "group", "aria-label": `${g.name} board`, style: `--cols: ${g.cols}; --rows: ${g.rows}` }, ...cells, ...columns);

    const other = name(otherPlayer(t, me.uid) ?? players[1]);
    // Seen as it ended, so a rematch needn't say it again.
    if (end.over && mine) sawResult(o.roomId, me.uid, gameSig({ game: t.game, first: players[0], other: players[1], log: t.log ?? "" }));
    let text: string;
    if (end.over) {
      if (!mine) text = result(end, t.game, players[0], players[1]);
      else if (end.winner === undefined) text = "It's a draw.";
      else {
        const won = players[end.winner] === me.uid;
        const [a, b] = end.count, score = `${Math.max(a, b)} to ${Math.min(a, b)}`;
        if (t.game === "four") text = won ? "You got four in a row!" : `${other} got four in a row.`;
        else text = won ? `You win, ${score}!` : `${other} wins, ${score}.`;
      }
    } else if (!mine) text = `${name(players[0])} and ${name(players[1])} are playing. It's ${name(t.turn!)}'s turn.`;
    else if (myTurn) {
      const how = t.game === "othello" ? "Tap a dot." : "Tap a column.";
      text = end.passed ? `${other} had no move, so it's your turn again. ${how}` : `Your turn. ${how}`;
    } else text = end.passed ? `You had no move, so ${other} goes again.` : `It's ${other}'s turn. The board will keep until you're back.`;

    const actions: HTMLElement[] = [];
    // A game long left is anyone's to put away.
    if (!end.over && (mine || free(t, ids, client.now()))) {
      if (asking && mine)
        actions.push(
          h("span", { class: "gt-ask" }, "End this game?"),
          button("away", "Yes, put it away", () => act(() => client.clearGame(o.roomId, t.at))),
          button("keep", "Keep playing", () => ((asking = false), update())),
        );
      else actions.push(mine ? button("away", "Put it away", () => ((asking = true), update())) : putAway());
    }
    return [
      h("div", { class: "gt-players" }, chip(0), chip(1)),
      status(text),
      // The other may have set the next game out before I saw how the last one ended.
      ...(!end.over ? past(t.last, end.moves < 2) : []),
      board,
      ...(end.over ? [h("p", { class: "gt-again" }, mine ? "Play again? Whoever went second starts." : "The table is free."), offer()] : [line("gt-rule", rules[t.game])]),
      ...(actions.length ? [h("div", { class: "gt-actions" }, ...actions)] : []),
    ];
  }

  function popup() {
    const body = h("div", { class: "gt", tabindex: -1, role: "group", "aria-label": "Board" });
    shown = "";
    asking = failed = false;
    drawn = showing = undefined;
    const p = o.popups.modal({ title: "Games table", content: body, focus: body, onclose: () => open?.popup === p && (open = undefined) });
    open = { popup: p, body };
    update();
  }

  return {
    cancel,
    update,
    /** Walks me to the table, then opens the board. */
    use() {
      cancel();
      const me = () => o.view()?.members.find((m) => m.isMe);
      if (!me()) return;
      const since = Date.now(), spot = GAMES_TABLE_SPOT;
      const there = () => {
        const m = me()!;
        return m.where.scene === "room" && ((m.place?.scene === "room" && m.place.x === spot.x && m.place.y === spot.y) || Math.hypot(m.where.at.x - spot.x, m.where.at.y - spot.y) <= 2);
      };
      // Appearing Away, I can't walk, so it opens where I am.
      const away = me()!.manualAway;
      if (!away && !there()) void client.walkTo(o.roomId, { scene: "room", ...spot }).catch((e) => console.warn("Not there:", e));
      const check = () => {
        const m = me();
        if (!m || m.timer.phase === "focus" || Date.now() - since > 20_000) return cancel();
        if (!away && (!there() || o.walking(m.uid))) return;
        cancel();
        popup();
      };
      waiting = untilThere(check);
      check();
    },
  };
}
