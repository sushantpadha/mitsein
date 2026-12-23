// Who a uid is, for the Garden's lists and the Pond's sign: Members by the view, and those who have left by their
// profile, asked for once. Lazy chunks only.
import { client } from "../client";
import { fishOf } from "../content/fish";
import type { RoomView } from "../view-model";

export function namer(view: () => RoomView | null | undefined, redraw: () => void) {
  const gone = new Map<string, string>();
  return (uid: string) => {
    const m = view()?.members.find((x) => x.uid === uid);
    if (m) return m.isMe ? "you" : m.name;
    const known = gone.get(uid);
    if (known === undefined) {
      gone.set(uid, "someone");
      void client.profileName(uid).then((n) => (gone.set(uid, n), redraw()));
    }
    return known ?? "someone";
  };
}

/** What the Pond's sign says. */
export const signText = (view: RoomView, name: (uid: string) => string) =>
  view.biggest ? `Biggest catch: ${fishOf(view.biggest.kind)?.name ?? view.biggest.kind}, ${view.biggest.size} cm, by ${name(view.biggest.by)}` : "Nothing caught yet.";
