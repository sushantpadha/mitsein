// Every change to my timer and my Focus log, and what comes of one: the Focus logged, the Room's total, the hours
// focused together and what a joined timer shares. The Room client spreads `actions` into itself.
import { increment, serverTimestamp, type Expect, type Store } from "./store";
import { breakStart, deriveTimer, endedWithHost, OPEN_MAX, timerChangedAt, timersNow, type BreakActivity, type RawTimer } from "./timers";
import { endingFocus, focusMinutes, focusSpans, grownDays, LOG_KEEP, type DayFigure, type FocusLog, type Span } from "./together";

/** Paths from the root, written all at once. */
export type Changes = Record<string, unknown>;
type Write = { changes: Changes; expect?: Expect };
/** My running Break, as it is (or is about to be) stored. */
export type BreakTimer = RawTimer & { phase: "break"; endsAt: number };

/** `spotEntry`: what a Break Activity with a spot of its own writes beside it, by paths in the Room. */
export function myTimer(store: Store, uid: () => string, spotEntry: (roomId: string, activity?: BreakActivity) => Promise<Changes | undefined>) {
  const now = () => store.now();
  const path = (roomId: string, who = uid()) => `rooms/${roomId}/timers/${who}`;
  /** A write of my timer, with `also`: paths in the Room that must land with it. */
  const write = (roomId: string, timer: object, also: Changes = {}): Write => ({
    changes: { [path(roomId)]: timer, ...Object.fromEntries(Object.entries(also).map(([k, v]) => [`rooms/${roomId}/${k}`, v])) },
  });

  /** By roomId: settles once the last change has sent its write. */
  const turns = new Map<string, Promise<unknown>>();
  /**
   * Makes the changes one at a time, in the order they were asked for, so none writes over a later one. Each holds the
   * next back only until its write is sent: reads see it from then, answered by the server or not.
   */
  const inTurn = async (roomId: string, plan: () => Promise<Write | void>): Promise<void> => {
    const turn = (turns.get(roomId) ?? Promise.resolve()).then(async () => {
      const w = await plan();
      // In an object, or the turn would wait for the server's answer.
      return { sent: w && store.update(w.changes, w.expect) };
    });
    turns.set(roomId, turn.catch(() => {}));
    await (await turn).sent;
  };

  const storedTimer = async (roomId: string, who = uid()): Promise<RawTimer | undefined> => (await store.get(path(roomId, who))) ?? undefined;
  /** A Focus with no end that was joined is over when the host's is (`endedWithHost`). The same object if nothing has. */
  const asItStands = async (roomId: string, raw: RawTimer) => {
    const host = raw.open && raw.joinedFocusOf;
    if (!host) return raw;
    const [theirs, log] = await Promise.all([storedTimer(roomId, host), store.get(`rooms/${roomId}/focusLog/${host}`)]);
    return endedWithHost(raw, theirs, log ?? undefined);
  };
  const timerOf = async (roomId: string, who?: string) => {
    const raw = await storedTimer(roomId, who);
    return raw && asItStands(roomId, raw);
  };

  /**
   * Keeps what I focused together with each other Member, per day, from the days both Focus logs still hold.
   * Only a figure that grew is written, so running it again, or on two devices, changes nothing.
   * Rejects if a figure didn't save.
   */
  const saveTogether = async (roomId: string) => {
    const at = `rooms/${roomId}`;
    const [members, logs, timers, kept] = await Promise.all(["members", "focusLog", "timers", "together"].map((part) => store.get(`${at}/${part}`)));
    const stand = timersNow(timers ?? {}, logs ?? {});
    const spans = Object.fromEntries(Object.keys(members ?? {}).map((u) => [u, focusSpans(logs?.[u], stand[u], now())]));
    const grown = grownDays(kept ?? undefined, spans, uid(), now());
    const saved = await Promise.allSettled(grown.map(({ a, b, d, m }) => store.transaction(`${at}/together/${a}/${b}/d${d}`, (old: DayFigure | null) => ((old?.m ?? 0) < m ? { d, m } : undefined))));
    const failed = saved.find((r) => r.status === "rejected");
    if (failed) throw failed.reason;
  };
  /** By roomId: the last Focus I logged whose hours together didn't save. */
  const owed = new Map<string, string>();

  /**
   * Logs a Focus of mine and adds it to the Room's total in one write, so it is never logged but not counted. The entry
   * is keyed by its start and written once, so two devices ending one Focus count it once.
   */
  const logSpan = async (roomId: string, span: Span) => {
    const entry = `rooms/${roomId}/focusLog/${uid()}/f${span.s}`;
    if ((await store.get(entry)) !== null) return;
    const minutes = focusMinutes(span);
    try {
      await store.update({ [entry]: span, ...(minutes ? { [`rooms/${roomId}/focusTotal`]: increment(minutes) } : {}) }, { [entry]: null });
    } catch (e) {
      // Another device's entry landed first, and counted it.
      if ((await store.get(entry)) === null) throw e;
      return;
    }
    // Not awaited: the timer write shouldn't wait for it. A failure is left for upkeep.ts to try again.
    void saveTogether(roomId).catch(() => owed.set(roomId, `f${span.s}`));
  };

  /** Logs the Focus the next write ends, if any, and returns the timer as it was. Before every write of a new timer. `at` is when it ends, else now. */
  const logEnding = async (roomId: string, at?: number) => {
    const raw = await timerOf(roomId);
    const span = endingFocus(raw, at ?? now());
    if (span) await logSpan(roomId, span);
    return deriveTimer(raw, 0);
  };

  /**
   * My running Break. A Focus that rolled into one is still stored as a Focus, which the rules don't count, so
   * `rolled` says it must be written out as a Break.
   */
  const myBreak = async (roomId: string): Promise<{ timer: BreakTimer; rolled: boolean }> => {
    const raw = await timerOf(roomId);
    const t = deriveTimer(raw, now());
    if (!raw || t.phase !== "break") throw new Error("not on a Break");
    if (raw.phase === "break") return { timer: raw as BreakTimer, rolled: false };
    await logEnding(roomId);
    // It changed when the Focus ran out, not now, so a Place sent since still counts.
    return { timer: { phase: "break", startedAt: raw.endsAt, changedAt: raw.endsAt, endsAt: t.endsAt!, focusMin: t.focusMin, breakMin: t.breakMin }, rolled: true };
  };

  /** The host a timer was joined from, while they're still a Member: the rules refuse one who has left. */
  const stillHere = async (roomId: string, t: Pick<RawTimer, "joinedBreakOf" | "joinedFocusOf">) => {
    const host = t.joinedBreakOf ?? t.joinedFocusOf;
    if (!host || (await store.get(`rooms/${roomId}/members/${host}`)) === null) return {};
    return t.joinedBreakOf ? { joinedBreakOf: host } : { joinedFocusOf: host };
  };

  const actions = {
    saveTogether,

    /** The Focus I logged whose hours together still need saving, if saving them failed. */
    togetherOwed: (roomId: string) => owed.get(roomId),

    /**
     * Logs my Focus once it has run out, or its host has ended it, so that the Room's crops and animals grow then and
     * not at my next timer change. A Focus that ran out stays on the Timer. One that ended before the log's keep is left
     * to that change: its entry may have been tidied away, and writing it again would count it twice.
     */
    logFocus: (roomId: string) =>
      inTurn(roomId, async () => {
        const stored = await storedTimer(roomId);
        const t = stored && (await asItStands(roomId, stored));
        if (t?.phase !== "focus" || t.endsAt! > now() || t.endsAt! <= now() - LOG_KEEP) return;
        const { focusMin, breakMin } = await logEnding(roomId);
        // One the host ended is still stored as running: write the stop, as of when theirs was.
        if (t !== stored) return write(roomId, { phase: "none", focusMin, breakMin, changedAt: t.endsAt });
      }),

    /** Starts my own Focus, of my own Length or with no end. */
    startFocus: (roomId: string, noEnd = false) =>
      inTurn(roomId, async () => {
        const { focusMin, breakMin } = await logEnding(roomId);
        const t = now();
        return write(roomId, { phase: "focus", startedAt: t, endsAt: t + (noEnd ? OPEN_MAX : focusMin * 60_000), ...(noEnd ? { open: true } : {}), focusMin, breakMin, changedAt: serverTimestamp() });
      }),

    /** Starts my own Break now, which invites the Room. Also ends a running Focus, and then lasts as long as that round's Break. */
    startBreak: (roomId: string, activity?: BreakActivity) =>
      inTurn(roomId, async () => {
        const { focusMin, breakMin, endsAt, roundBreak } = await logEnding(roomId);
        const t = now();
        const timer = { phase: "break", startedAt: t, endsAt: t + ((endsAt! > t && roundBreak) || breakMin) * 60_000, focusMin, breakMin, changedAt: serverTimestamp(), ...(activity ? { activity } : {}) };
        return write(roomId, timer, await spotEntry(roomId, activity));
      }),

    /** Joins another Member's Break, sharing its end time, at `activity` if given. */
    joinBreak: (roomId: string, host: string, activity?: BreakActivity) =>
      inTurn(roomId, async () => {
        const t = now();
        const hostTimer = deriveTimer(await timerOf(roomId, host), t);
        if (hostTimer.phase !== "break" || hostTimer.joinedBreakOf) throw new Error("no open Break to join");
        const { focusMin, breakMin } = await logEnding(roomId);
        return write(roomId, { phase: "break", startedAt: t, endsAt: hostTimer.endsAt, focusMin, breakMin, joinedBreakOf: host, changedAt: serverTimestamp(), ...(activity ? { activity } : {}) });
      }),

    /** Joins another Member's Focus, sharing its end time and the length of the Break after it. Joining a joined Focus joins its host. */
    joinFocus: (roomId: string, host: string) =>
      inTurn(roomId, async () => {
        const t = now();
        const hostTimer = deriveTimer(await timerOf(roomId, host), t);
        if (hostTimer.phase !== "focus") throw new Error("no Focus to join");
        const { focusMin, breakMin } = await logEnding(roomId);
        // The rules only accept a host who is still a Member.
        const root = hostTimer.joinedFocusOf && (await store.get(`rooms/${roomId}/members/${hostTimer.joinedFocusOf}`)) !== null ? hostTimer.joinedFocusOf : host;
        const open = hostTimer.openMs !== undefined;
        // The rules cap a Focus with no end at OPEN_MAX from its start, and my clock may be a little behind the host's.
        const startedAt = open ? Math.max(t, hostTimer.endsAt! - OPEN_MAX) : t;
        // Kept even where it matches my own, so that changing my Lengths leaves the Break we share alone.
        const roundBreak = hostTimer.roundBreak ?? hostTimer.breakMin;
        return write(roomId, { phase: "focus", startedAt, endsAt: hostTimer.endsAt, focusMin, breakMin, ...(open ? { open } : {}), roundBreak, joinedFocusOf: root, changedAt: serverTimestamp() });
      }),

    stopTimer: (roomId: string) =>
      inTurn(roomId, async () => {
        const { focusMin, breakMin } = await logEnding(roomId);
        return write(roomId, { phase: "none", focusMin, breakMin, changedAt: serverTimestamp() });
      }),

    /**
     * Changes my Focus and Break lengths. A running timer keeps its end time:
     * the current phase is written out as derived, so a Focus that already
     * rolled into a Break doesn't move that Break's end (others may have joined it).
     */
    setTimerLengths: (roomId: string, focusMin: number, breakMin: number) =>
      inTurn(roomId, async () => {
        // A running Focus restarts from now, so what ran so far is logged. One moment ends that entry and starts the next,
        // or a slow connection would leave a gap and the two would count as two Focuses.
        const at = now();
        await logEnding(roomId, at);
        const raw = await timerOf(roomId);
        const t = deriveTimer(raw, at);
        const host = await stillHere(roomId, t);
        // The same Break goes on, so its Activity does too.
        const activity = t.phase === "break" && raw?.phase === "break" && raw.activity ? { activity: raw.activity } : {};
        const startedAt = (t.phase === "break" && breakStart(raw)) || at;
        const round = t.phase === "focus" ? { ...(raw?.open ? { open: true } : {}), ...(raw?.roundBreak ? { roundBreak: raw.roundBreak } : {}) } : {};
        const running = t.phase === "none" ? {} : { startedAt, endsAt: t.endsAt, ...round, ...host, ...activity };
        // New lengths are not a start or a stop, so they send nobody home.
        const changedAt = timerChangedAt(raw, at);
        return write(roomId, { phase: t.phase, ...running, focusMin, breakMin, ...(changedAt ? { changedAt } : {}) });
      }),

    /** Sets my Break Activity. Only while I'm on a Break. */
    setBreakActivity: (roomId: string, activity: BreakActivity) =>
      inTurn(roomId, async () => {
        const { timer } = await myBreak(roomId);
        return write(roomId, { ...timer, activity }, await spotEntry(roomId, activity));
      }),

    /**
     * "Add 5 minutes" (or `minutes`), to my timer alone: a running Break ends that much later, and one that has run out starts
     * again for it, at `activity`. Either way it is the same Break (`breakStart`). Does nothing on a Focus.
     */
    addBreakTime: (roomId: string, activity: BreakActivity, minutes = 5) =>
      inTurn(roomId, async () => {
        const t = now(), more = minutes * 60_000;
        const raw = await timerOf(roomId);
        const phase = deriveTimer(raw, t).phase;
        if (phase === "focus") return;
        if (phase === "break") {
          const { joinedBreakOf, ...own } = (await myBreak(roomId)).timer;
          return write(roomId, { ...own, ...(await stillHere(roomId, { joinedBreakOf })), endsAt: own.endsAt + more, activity });
        }
        const { focusMin, breakMin } = await logEnding(roomId);
        return write(roomId, { phase: "break", startedAt: breakStart(raw) ?? t, endsAt: t + more, focusMin, breakMin, activity, changedAt: serverTimestamp() });
      }),
  };

  return {
    actions,

    /** A write made on my Break, such as a kick of the Football: `plan`'s changes, with my timer where it has to be written. Rejects off a Break. */
    onBreak: (roomId: string, plan: (timer: BreakTimer, rolled: boolean) => Write) =>
      inTurn(roomId, async () => {
        const { timer, rolled } = await myBreak(roomId);
        const { changes, expect } = plan(timer, rolled);
        return { changes: { ...(rolled ? { [path(roomId)]: timer } : {}), ...changes }, expect };
      }),

    /** Writes `changes`, which send my Character across the floor: not during a Focus, and on a Break I stand up in the same write. */
    walk: (roomId: string, changes: Changes) =>
      inTurn(roomId, async () => {
        const phase = deriveTimer(await timerOf(roomId), now()).phase;
        if (phase === "focus") return;
        if (phase === "none") return { changes };
        const { timer, rolled } = await myBreak(roomId);
        return { changes: { ...changes, ...(rolled ? { [path(roomId)]: { ...timer, activity: "stand" } } : { [`${path(roomId)}/activity`]: "stand" }) } };
      }),

    /** Deletes my Focus log entries older than the log keeps, once the hours together in them are saved. Rejects, deleting none, if they aren't. */
    async trimLog(roomId: string) {
      await saveTogether(roomId);
      const at = `rooms/${roomId}/focusLog/${uid()}`;
      const log: FocusLog | null = await store.get(at);
      // The Focus still on my Timer keeps its entry, or my next timer change would count it again.
      const timer = await storedTimer(roomId);
      const current = timer?.phase === "focus" ? `f${timer.startedAt}` : undefined;
      await Promise.allSettled(Object.entries(log ?? {}).flatMap(([k, x]) => (k !== current && x.e < now() - LOG_KEEP ? [store.set(`${at}/${k}`, null)] : [])));
    },
  };
}
