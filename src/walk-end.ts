// Who hears that a Character's walk has ended, at that moment. A bubble, pot or list that opens "once I'm there" listens
// here and still keeps its slow poll, which catches a walk that was cut short and so never ended.

const listeners = new Set<(uid: string) => void>();

/** Calls `f` with the uid of each Character whose walk ends, until the returned function is called. */
export function onWalkEnd(f: (uid: string) => void): () => void {
  listeners.add(f);
  return () => void listeners.delete(f);
}

/** The scene calls this as a walk ends. The listeners run once the update that ended it is over, not inside it. */
export function walkEnded(uid: string) {
  queueMicrotask(() => {
    // One may let another go while they are told.
    for (const f of [...listeners]) if (listeners.has(f)) f(uid);
  });
}

/**
 * Calls `then` once `walking()` is false: at the next turn if it already is, else the moment `uid`'s walk ends. The slow look
 * every `slowMs` catches a walk that was cut short and so never ended, and gives up after `tries` looks.
 */
export function afterWalk(uid: string, walking: () => boolean, then: () => void, slowMs = 150, tries = 100) {
  const look = (left: number) => {
    if (!walking() || left <= 0) return void then();
    let again = false;
    const go = () => again || ((again = true), off(), clearTimeout(slow), look(left - 1));
    const off = onWalkEnd((who) => who === uid && go());
    const slow = setTimeout(go, slowMs);
  };
  setTimeout(() => look(tries));
}

/** Runs `check` every `ms` and again as soon as a walk ends; the returned function stops both. */
export function untilThere(check: () => void, ms = 100): () => void {
  const timer = setInterval(check, ms);
  const off = onWalkEnd(() => check());
  return () => (clearInterval(timer), off());
}
