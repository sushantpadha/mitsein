// The parts of a team game's screen that every game shares: the lobby, the winner card, the End button and the strip. A game's
// own file draws its table, its scoreboard and its bar. Each takes what it shows and calls back; nothing here reads
// the database.
import { h } from "./dom";
import { characterSprite } from "./room-scene";
import { nameList, savedFor } from "./seats";
import { canStart, otherTeam, savedTeam, stripOf, teamName, TEAMS, type Available, type Lobby, type Phase, type Rosters, type Strip, type TableGame, type Team } from "./team-match";
import type { Timer } from "./timers";
import type { MemberView, RoomView } from "./view-model";
import "./team-match.css";

export const teamTag = (t: Team) => h("span", { class: `tm-tag team-${t}` }, teamName(t));

/** A Character with a name under it. */
export const personTag = (m: MemberView | undefined, team: Team | undefined, label: string) =>
  h("span", { class: `tm-body${team ? ` team-${team}` : ""}` }, h("span", { class: "tm-sprite" }, m ? characterSprite(m.character) : ""), h("span", { class: "tm-name" }, label));

export interface LobbyActions {
  join(team: Team | null): void;
  start(): void;
}
export interface LobbyShow {
  view: RoomView;
  teams: Lobby | undefined;
  /** Each team's Members, and mine. */
  rosters: Record<Team, string[]>;
  mine: Team | null;
  phase: Phase | "none";
  available: Available;
  /** Members to list as watching: on a Break at this game and on no team. */
  watching(m: MemberView): boolean;
  nameOf(uid: string): string;
}
/** The lobby card: Red and Blue with who is on each, Join and Start. It redraws only when what it shows changes. */
export function teamLobby(o: { game: TableGame; title: string; rules: (string | Node)[][]; actions: LobbyActions }) {
  const el = h("div", { class: "tm-card frame tm-lobby" });
  let key = "";
  return {
    el,
    update(a: LobbyShow) {
      const ready = canStart(a.teams ?? {}, a.available) && !!a.mine;
      const saved = savedFor(a.view.members.filter((m) => !a.watching(m)), o.game, a.teams ?? {});
      const next = JSON.stringify([a.rosters, a.view.members.map((m) => [m.uid, m.name, m.character, a.available(m.uid)]), a.mine, ready, a.phase, saved]);
      if (next === key) return;
      key = next;
      const member = (uid: string) => a.view.members.find((m) => m.uid === uid);
      /** Those still in the Room; one who left it has gone from the team too. */
      const here = (t: Team) => a.rosters[t].filter((u) => member(u));
      /** The seat kept for those not here yet. */
      const savedOn = saved.names.length ? savedTeam(a.teams ?? {}) : null;
      const column = (t: Team) =>
        h(
          "div",
          { class: `tm-team team-${t}` },
          h("h3", {}, teamName(t)),
          h(
            "ul",
            { class: "tm-roster", "aria-label": `${teamName(t)} team` },
            ...here(t).map((u) => h("li", { class: a.available(u) ? "" : "away" }, personTag(member(u), t, a.nameOf(u)), a.available(u) ? "" : h("small", {}, "not here"))),
            savedOn === t ? h("li", { class: "empty saved" }, `Saved for ${nameList(saved.names)}`) : here(t).length ? "" : h("li", { class: "empty" }, "Nobody yet"),
          ),
          h("button", { class: "btn small", type: "button", "aria-pressed": String(a.mine === t), onclick: () => o.actions.join(a.mine === t ? null : t) }, a.mine === t ? `Leave ${teamName(t)}` : `Join ${teamName(t)}`),
        );
      const inTeam = new Set(Object.keys(a.teams ?? {}));
      const watching = a.view.members.filter((m) => !inTeam.has(m.uid) && a.watching(m));
      el.replaceChildren(
        h("h3", { class: "tm-title" }, o.title),
        h("ul", { class: "tm-rules" }, ...o.rules.map((line) => h("li", {}, ...line.map((x) => (typeof x === "string" ? x : x.cloneNode(true)))))),
        h("div", { class: "tm-teams" }, ...TEAMS.map(column)),
        ...saved.notes.map((n) => h("p", { class: "tm-hint tm-saved-note" }, n)),
        watching.length ? h("p", { class: "tm-watching" }, `Watching: ${watching.map((m) => a.nameOf(m.uid)).join(", ")}`) : "",
        h("button", { class: "btn primary", type: "button", disabled: !ready, onclick: () => o.actions.start() }, "Start"),
        ready ? "" : h("p", { class: "tm-hint" }, !a.mine ? "Join a team to start." : "Needs someone here on each team."),
      );
    },
  };
}

export interface OverShow {
  teams: Record<Team, string[]>;
  winner: Team | null;
  abandoned: boolean;
  /** What a game adds under the winner: its score. */
  detail?: string;
  /** What to say, in place of "The match was called off", when there's no winner. */
  calledOff?: string;
  nameOf(uid: string): string;
  /** A rematch needs a Break, so there's none to offer once mine has run out. */
  again: boolean;
}
/** The winner card, or "Called off" when the match ended with no winner. */
export function teamOver(o: { actions: { again(): void; back(): void } }) {
  const el = h("div", { class: "tm-card frame tm-over" });
  return {
    el,
    update(a: OverShow) {
      const w = a.winner;
      const names = (t: Team) => a.teams[t].map(a.nameOf).join(", ") || "nobody";
      el.replaceChildren(
        h("h3", { class: "tm-title" }, a.abandoned ? "Called off" : `${teamName(w!)} wins!`),
        a.abandoned
          ? h("p", {}, a.calledOff ?? "The match was called off, so there is no winner.")
          : h("div", { class: "tm-result" }, h("p", { class: `tm-winner team-${w}` }, "Winner: ", teamTag(w!), ` ${names(w!)}`), h("p", { class: "tm-loser" }, "Loser: ", teamTag(otherTeam(w!)), ` ${names(otherTeam(w!))}`)),
        a.detail && !a.abandoned ? h("p", { class: "tm-detail" }, a.detail) : "",
        h("div", { class: "row" }, a.again ? h("button", { class: "btn primary", type: "button", onclick: () => o.actions.again() }, "Play again") : "", h("button", { class: "btn", type: "button", onclick: () => o.actions.back() }, "Back to Room")),
      );
    },
  };
}

/** "End the match", which asks again within 4 s before it ends it for everyone. */
export function endButton(end: () => void) {
  let until = 0;
  const el = h("button", {
    class: "btn small quiet tm-end",
    type: "button",
    onclick: () => {
      const now = performance.now();
      if (now > until) {
        until = now + 4000;
        el.textContent = "Really end it?";
        setTimeout(() => (el.textContent = "End the match"), 4000);
        return;
      }
      until = 0;
      end();
    },
  }, "End the match");
  return el;
}

export interface StripShow {
  /** My own timer. */
  timer: Timer;
  /** A match under way (or the Tower), and whether I'm in it. */
  running: boolean;
  playing: boolean;
  /** Who has left, while that keeps the match waiting; empty while it can go on. */
  gone: string[];
  /** I may end the match. */
  canEnd: boolean;
}

/** What a match's strip shows: the names of the teams that are away, and whether I may end it. */
export function stripShow(a: { view: RoomView; me: string; teams: Rosters; running: boolean; available: Available; /** The turn has sat long enough for a watcher to end a match everyone left. */ stale: boolean }): StripShow {
  const mine = a.view.members.find((m) => m.uid === a.me)!;
  const playing = TEAMS.some((t) => a.teams[t].includes(a.me));
  const away = a.running ? TEAMS.filter((t) => !a.teams[t].some(a.available)) : [];
  const gone = away.flatMap((t) => a.teams[t]).map((u) => a.view.members.find((m) => m.uid === u)?.name ?? "Someone");
  return { timer: mine.timer, running: a.running, playing, gone, canEnd: playing || (away.length === TEAMS.length && a.stale) };
}

/**
 * The strip above the board: the Break's last minute, a team that left, or the Break being over. Its sentence is a live
 * region that only changes when the news does, so a screen reader hears it once.
 */
export function matchStrip(o: { over: string; addTime(): Promise<void>; pause?(): void; end?(): void }) {
  const say = h("p", { role: "status" });
  const row = h("div", { class: "tm-strip-row" });
  const el = h("div", { class: "tm-strip" }, say, row);
  let key = "";
  let kind: Strip = null;
  let last: StripShow;
  let playOn: number | undefined;
  /** The end of the Break that "Add 5 minutes" failed to move. */
  let failed: { endsAt?: number } | null = null;
  /** Focus goes back to the game, not to nowhere, as the buttons go. */
  const back = () => el.parentElement?.focus({ preventScroll: true });
  const button = (label: string, onclick: (b: HTMLButtonElement) => void, primary = false) =>
    h("button", { class: `btn${primary ? " primary" : ""}`, type: "button", onclick: (e: Event) => onclick(e.currentTarget as HTMLButtonElement) }, label);
  const more = (primary: boolean) =>
    button(
      "Add 5 minutes",
      (b) => {
        // A second tap while the first is on its way would add ten.
        b.disabled = true;
        back();
        const endsAt = last.timer.endsAt;
        void o
          .addTime()
          .catch((e) => {
            console.warn("Time not added:", e);
            failed = { endsAt };
            update(last);
          })
          .finally(() => (b.disabled = false));
      },
      primary,
    );
  const pause = () => (o.pause ? button("Pause", () => o.pause!()) : "");
  const playOnButton = () =>
    button("Play on", () => {
      playOn = last.timer.endsAt;
      back();
      update(last);
    });
  function buttons(a: StripShow) {
    if (kind === "warn") return [more(true), playOnButton()];
    if (kind === "over") return [more(false), pause()];
    if (kind === "left") return [a.playing ? pause() : "", a.canEnd && o.end ? endButton(o.end) : ""];
    return [];
  }
  function update(a: StripShow) {
    last = a;
    kind = stripOf({ ...a, paused: a.gone.length > 0, playOn });
    if (failed && failed.endsAt !== a.timer.endsAt) failed = null;
    const unadded = failed && (kind === "warn" || kind === "over");
    const text = unadded ? "Your 5 minutes weren't added. Try again in a moment." : kind === "warn" ? "Your Break ends in 1 minute." : kind === "left" ? `${nameList(a.gone)} left the table. The match waits here.` : kind === "over" ? o.over : "";
    const next = `${kind}|${text}|${a.playing}|${a.canEnd}`;
    if (next === key) return;
    key = next;
    el.className = kind ? `tm-strip frame on ${kind}` : "tm-strip";
    say.textContent = text;
    row.replaceChildren(...buttons(a));
  }
  return { el, update, kind: () => kind };
}
