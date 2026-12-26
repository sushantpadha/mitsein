// The Desk Hop launcher (#117): a finished run's results screen gives way to the next one. The game and its frame are
// stand-ins, as there is no DOM here.
import { afterEach, describe, expect, it, vi } from "vitest";
import { advance, roomWith } from "./memory-people";
import { El } from "./fake-dom";
import { useClient } from "../src/client";
import { createHopLauncher } from "../src/hop/launcher";

const games: { seed: number; over: boolean; open: boolean }[] = [];
vi.mock("../src/hop/game", () => ({
  openHopGame: (o: { run: { seed: number }; onClose(): void }) => {
    const g = { seed: o.run.seed, over: false, open: true };
    games.push(g);
    return { seed: g.seed, done: () => g.over, update() {}, close: () => void (g.open && ((g.open = false), o.onClose())) };
  },
}));
vi.mock("../src/game-frame", () => ({ openGameFrame: () => ({ body: { append() {} }, update() {}, close() {} }) }));

afterEach(() => void (vi.unstubAllGlobals(), (games.length = 0)));

/** Bob's screen, on a Desk Hop Break with Alice about, showing a run of Alice's. */
async function onARun() {
  vi.stubGlobal("document", { createElement: (tag: string) => new El(tag) });
  const { roomId, people } = await roomWith("alice", "bob");
  const [alice, bob] = people;
  alice.client.connect(roomId, "desktop");
  bob.client.connect(roomId, "desktop");
  await alice.client.startBreak(roomId, "hop");
  await bob.client.startBreak(roomId, "hop");
  useClient(bob.client);
  const onLeave = vi.fn();
  const hop = createHopLauncher({ roomId, me: bob.uid, host: () => ({}) as HTMLElement, hear: () => {}, onLeave });
  const look = () => bob.see(roomId, () => true);
  /** What has been written arrives, and the screen looks again. */
  const refresh = async () => (await new Promise((r) => setTimeout(r)), hop.update(await look()));
  await refresh();
  await alice.client.startHop(roomId, 7, 3000);
  await refresh();
  hop.play();
  expect(games).toHaveLength(1);
  return { roomId, alice, bob, hop, onLeave, look, refresh };
}

describe("Desk Hop from a results screen", () => {
  it("waits with the partner who plays again, closing the finished run without leaving", async () => {
    const { roomId, alice, bob, hop, onLeave, look, refresh } = await onARun();
    games[0].over = true;
    advance(30_000);
    alice.client.sitAtTable(roomId, "hop");
    await refresh();
    hop.play();
    expect(games[0].open).toBe(false);
    expect(hop.isOpen()).toBe(true);
    expect(onLeave).not.toHaveBeenCalled();
    // She sees Bob sit down to it, which is what starts the run.
    await alice.see(roomId, (v) => v.members.find((m) => m.uid === bob.uid)!.sittings.hop?.length === 1);
    hop.dispose();
  });

  it("joins a new run", async () => {
    const { roomId, alice, hop, refresh } = await onARun();
    games[0].over = true;
    advance(30_000);
    await alice.client.startHop(roomId, 8, 3000);
    await refresh();
    hop.play();
    expect(games.map((g) => [g.seed, g.open])).toEqual([[7, false], [8, true]]);
    hop.dispose();
  });

  // Firebase calls my own listeners inside a write, so standing up updates the Room before the call returns.
  it("joins a run that starts while I wait, when the Room updates as I stand up", async () => {
    const { alice, bob, roomId, hop, look, refresh } = await onARun();
    games[0].over = true;
    advance(30_000);
    alice.client.sitAtTable(roomId, "hop");
    const view = await look();
    useClient({
      ...bob.client,
      sitAtTable: (...a) => {
        const stand = bob.client.sitAtTable(...a);
        let heard = false;
        return () => {
          const stood = stand();
          // Only the first write changes anything, so only it is heard.
          if (!heard) (heard = true), hop.update(view);
          return stood;
        };
      },
    });
    await refresh();
    hop.play();
    await alice.client.startHop(roomId, 8, 3000);
    await refresh();
    expect(games.map((g) => [g.seed, g.open])).toEqual([[7, false], [8, true]]);
    hop.dispose();
  });

  it("leaves a run that is still going", async () => {
    const { hop } = await onARun();
    hop.play();
    expect(games).toEqual([{ seed: 7, over: false, open: true }]);
    hop.dispose();
  });
});
