import { expect, it } from "vitest";
import { mediaKeys } from "../src/media-keys";

const fake = () => {
  const handlers = new Map<string, unknown>();
  const session = { playbackState: "none", metadata: null, setActionHandler: (a: string, f: unknown) => void (f ? handlers.set(a, f) : handlers.delete(a)) };
  return { handlers, session: session as unknown as MediaSession };
};
const actions = { play: () => {}, pause: () => {}, step: () => {} };

it("holds the keys once music has played, paused or not, and lets go for a Jam", () => {
  const { handlers, session } = fake();
  const show = mediaKeys(actions, session);
  show({ title: "Late tea", playing: false });
  expect(handlers.size).toBe(0);
  show({ title: "Late tea", playing: true });
  show({ title: "Late tea", playing: false });
  expect([...handlers.keys()].sort()).toEqual(["nexttrack", "pause", "play", "previoustrack"]);
  expect(session.playbackState).toBe("paused");
  show(null);
  expect(handlers.size).toBe(0);
  expect(session.playbackState).toBe("none");
});
