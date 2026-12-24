import { ref, serverTimestamp, set, update } from "firebase/database";
import { describe, expect, it } from "vitest";
import { partyAsk, partyStart } from "../src/party-start";
import { roomWith } from "./people";

const denied = /permission/i;

describe("The tome's secret", () => {
  it("reaches the other Members, and can't be set off again at once, by anyone", async () => {
    const { roomId, people: [alice, bob] } = await roomWith("alice", "bob");
    await alice.client.tapParty(roomId, true);
    const party = (await bob.see(roomId, (v) => !!v.party?.at)).party!;
    expect(party.by).toBe(alice.uid);
    expect(partyStart(partyAsk.lofi, party.taps)).toEqual({ at: party.at, by: alice.uid });
    await expect(alice.client.tapParty(roomId, true)).rejects.toThrow(denied);
    await expect(bob.client.tapParty(roomId, true)).rejects.toThrow(denied);
    await expect(bob.client.tapParty(roomId, false)).rejects.toThrow(denied);
  });

  it("keeps a lone tap apart from the marker, so it doesn't block the next Member", async () => {
    const { roomId, people: [alice, bob] } = await roomWith("alice", "bob");
    await alice.client.tapParty(roomId, false);
    const lone = (await bob.see(roomId, (v) => !!v.party?.taps?.[alice.uid])).party!;
    expect(lone.at).toBeUndefined();
    await bob.client.tapParty(roomId, true);
    expect((await alice.see(roomId, (v) => !!v.party?.at)).party!.by).toBe(bob.uid);
  });

  it("is refused in a Focus, in someone else's name, at a made-up time and from outside the Room", async () => {
    const { roomId, people: [alice, bob] } = await roomWith("alice", "bob");
    const { people: [stranger] } = await roomWith("carol");
    const party = ref(bob.db, `rooms/${roomId}/party`);
    await alice.client.startFocus(roomId);
    await expect(alice.client.tapParty(roomId, true)).rejects.toThrow(denied);
    await expect(alice.client.tapParty(roomId, false)).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `rooms/${roomId}/party/taps/${alice.uid}`), serverTimestamp())).rejects.toThrow(denied);
    await expect(set(ref(bob.db, `rooms/${roomId}/party/taps/${bob.uid}`), 5)).rejects.toThrow(denied);
    await expect(update(party, { [`taps/${bob.uid}`]: serverTimestamp(), by: alice.uid, at: serverTimestamp() })).rejects.toThrow(denied);
    await expect(update(party, { [`taps/${bob.uid}`]: serverTimestamp(), by: bob.uid, at: 5 })).rejects.toThrow(denied);
    await expect(update(party, { [`taps/${bob.uid}`]: serverTimestamp(), by: bob.uid, at: serverTimestamp(), more: 1 })).rejects.toThrow(denied);
    // A marker without my own tap, or a tap of an old show's kind of marker alone, is no show either.
    await expect(update(party, { by: bob.uid, at: serverTimestamp() })).rejects.toThrow(denied);
    await expect(update(party, { at: serverTimestamp() })).rejects.toThrow(denied);
    await expect(stranger.client.tapParty(roomId, true)).rejects.toThrow(denied);
    await expect(stranger.client.tapParty(roomId, false)).rejects.toThrow(denied);
    await bob.client.tapParty(roomId, true);
  });
});
