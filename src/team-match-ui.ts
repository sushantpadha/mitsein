// The parts of a team game's screen that every game shares: the scoreboard, the lobby, the winner card and the End
// button. A game's own file draws its table and its bar. Each takes what it shows and calls back; nothing here reads
// the database.
import { h } from "./dom";
import { characterSprite } from "./room-scene";
import { canStart, otherTeam, teamName, TEAMS, type Available, type Lobby, type MatchConfig, type Phase, type Standing, type Team } from "./team-match";
import type { MemberView, RoomView } from "./view-model";
import "./team-match.css";

export const teamTag = (t: Team) => h("span", { class: `tm-tag team-${t}` }, teamName(t));

/** A Character with a name under it. */
export const personTag = (m: MemberView | undefined, team: Team | undefined, label: string) =>
  h("span", { class: `tm-body${team ? ` team-${team}` : ""}` }, h("span", { class: "tm-sprite" }, m ? characterSprite(m.character) : ""), h("span", { class: "tm-name" }, label));

export interface BoardView {
  phase: Phase | "none";
  standing: Standing;
  /** The team shooting now. */
  up: Team | null;
}
/** What the scoreboard calls a shot that scored, one that didn't, and none yet (also for screen readers). */
export interface ShotWords {
  hit: string;
  miss: string;
  none: string;
}

/** The scoreboard: each team's rounds won, this round's shots and its score. Empty in the lobby. */
export function drawBoard(board: HTMLElement, sv: BoardView, config: MatchConfig, words: ShotWords) {
  if (sv.phase === "none" || sv.phase === "lobby") return board.replaceChildren();
  const s = sv.standing;
  const round = s.current ?? s.rounds[s.rounds.length - 1];
  const side = (t: Team) => {
    const shots = round.shots[t];
    const pips = Array.from({ length: Math.max(config.perRound, shots.length) }, (_, i) => (i < shots.length ? (shots[i].points ? "●" : "✕") : "○"));
    return h(
      "div",
      { class: `tm-side team-${t}${sv.up === t && sv.phase === "play" ? " up" : ""}` },
      teamTag(t),
      h("span", { class: "tm-rounds", "aria-label": `${teamName(t)} has won ${s.wins[t]} of ${config.roundsToWin} rounds` }, `${s.wins[t]} won`),
      h("span", { class: "tm-pips", "aria-label": `${teamName(t)} this round: ${shots.map((x) => (x.points ? words.hit : words.miss)).join(", ") || words.none}` }, pips.join(" ")),
      h("span", { class: "tm-score" }, String(round.score[t])),
    );
  };
  board.replaceChildren(side("red"), h("span", { class: "tm-round" }, `Round ${round.index + 1}`, round.suddenDeath ? h("small", {}, "one more each") : ""), side("blue"));
}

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
export function teamLobby(o: { title: string; rules: string; actions: LobbyActions }) {
  const el = h("div", { class: "tm-card frame tm-lobby" });
  let key = "";
  return {
    el,
    update(a: LobbyShow) {
      const ready = canStart(a.teams ?? {}, a.available) && !!a.mine;
      const next = JSON.stringify([a.rosters, a.view.members.map((m) => [m.uid, m.name, m.character, a.available(m.uid)]), a.mine, ready, a.phase]);
      if (next === key) return;
      key = next;
      const member = (uid: string) => a.view.members.find((m) => m.uid === uid);
      /** Those still in the Room; one who left it has gone from the team too. */
      const here = (t: Team) => a.rosters[t].filter((u) => member(u));
      const column = (t: Team) =>
        h(
          "div",
          { class: `tm-team team-${t}` },
          h("h3", {}, teamName(t)),
          h(
            "ul",
            { class: "tm-roster", "aria-label": `${teamName(t)} team` },
            ...(here(t).length
              ? here(t).map((u) => h("li", { class: a.available(u) ? "" : "away" }, personTag(member(u), t, a.nameOf(u)), a.available(u) ? "" : h("small", {}, "not here")))
              : [h("li", { class: "empty" }, "Nobody yet")]),
          ),
          h("button", { class: "btn small", type: "button", "aria-pressed": String(a.mine === t), onclick: () => o.actions.join(a.mine === t ? null : t) }, a.mine === t ? `Leave ${teamName(t)}` : `Join ${teamName(t)}`),
        );
      const inTeam = new Set(Object.keys(a.teams ?? {}));
      const watching = a.view.members.filter((m) => !inTeam.has(m.uid) && a.watching(m));
      el.replaceChildren(
        h("h3", { class: "tm-title" }, o.title),
        h("p", {}, o.rules),
        h("div", { class: "tm-teams" }, ...TEAMS.map(column)),
        watching.length ? h("p", { class: "tm-watching" }, `Watching: ${watching.map((m) => a.nameOf(m.uid)).join(", ")}`) : "",
        h("button", { class: "btn primary", type: "button", disabled: !ready, onclick: () => o.actions.start() }, "Start"),
        ready ? "" : h("p", { class: "tm-hint" }, !a.mine ? "Join a team to start." : "Needs someone here on each team."),
      );
    },
  };
}

export interface OverShow {
  teams: Record<Team, string[]>;
  standing: Standing;
  winner: Team | null;
  abandoned: boolean;
  nameOf(uid: string): string;
}
/** The winner card, or "Called off" when a team was left with nobody playing. */
export function teamOver(o: { actions: { again(): void; back(): void } }) {
  const el = h("div", { class: "tm-card frame tm-over" });
  return {
    el,
    update(a: OverShow) {
      const w = a.winner;
      const names = (t: Team) => a.teams[t].map(a.nameOf).join(", ") || "nobody";
      const rows = a.standing.rounds.filter((r) => r.winner).map((r) => h("li", {}, `Round ${r.index + 1}: Red ${r.score.red} – ${r.score.blue} Blue, ${teamName(r.winner!)}`));
      el.replaceChildren(
        h("h3", { class: "tm-title" }, a.abandoned ? "Called off" : `${teamName(w!)} wins!`),
        a.abandoned
          ? h("p", {}, "A team was left with nobody playing, so there is no winner.")
          : h("div", { class: "tm-result" }, h("p", { class: `tm-winner team-${w}` }, "Winner: ", teamTag(w!), ` ${names(w!)}`), h("p", { class: "tm-loser" }, "Loser: ", teamTag(otherTeam(w!)), ` ${names(otherTeam(w!))}`)),
        rows.length ? h("ol", { class: "tm-rounds-list" }, ...rows) : "",
        h("div", { class: "row" }, h("button", { class: "btn primary", type: "button", onclick: () => o.actions.again() }, "Play again"), h("button", { class: "btn", type: "button", onclick: () => o.actions.back() }, "Back to Room")),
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
