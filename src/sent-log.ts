// The bell's list: the last 20 Actions, Physical Actions and Reactions sent to me since this Room opened, newest first, and
// the unread dot. Held in memory only: no writes, gone on reload. Pure.

/** How many it keeps. */
export const SENT_CAP = 20;

export interface SentItem {
  /** The event's id. */
  id: string;
  at: number;
  from: string;
  fromName: string;
  type: "action" | "physical" | "reaction";
  kind: string;
  /** Of a Fill Mug. */
  drink?: string;
  /** Of a serve. */
  dish?: string;
}

export function sentLog() {
  let items: SentItem[] = [];
  let unread = 0;
  let open = false;
  return {
    /**
     * Notes an arrival. Returns whether a screen reader may be told about it: never during a Focus, which only gets the
     * dot. Nothing here pops up either way.
     */
    add(item: SentItem, o: { focus: boolean }) {
      if (items.some((x) => x.id === item.id)) return false;
      items = [item, ...items].slice(0, SENT_CAP);
      if (!open) unread = Math.min(unread + 1, SENT_CAP);
      return !o.focus;
    },
    list: (): readonly SentItem[] => items,
    unread: () => unread,
    /** The panel is up: everything in it is read, and what arrives meanwhile is too. */
    show() {
      open = true;
      unread = 0;
    },
    hide() {
      open = false;
    },
  };
}
export type SentLog = ReturnType<typeof sentLog>;
