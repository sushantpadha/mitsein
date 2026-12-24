import { describe, expect, it } from "vitest";
import { dayOf, weatherOn } from "../src/calendar";
import { createClock } from "../src/clock";
import { memoryServer } from "../src/memory-store";
import { roomClient } from "../src/room-client";
import { roomView } from "../src/view-model";
import { waitFor } from "./shared-people";

/** A Room's people, each on a device in their own time zone, on one in-memory server. */
function world(iso = "2026-12-27T20:00:00Z") {
  const clock = createClock();
  clock.set(Date.parse(iso));
  const server = memoryServer(clock);
  const signIn = async (name: string, zone?: string) => {
    const uid = `uid-${name}`, store = server.connect();
    const client = roomClient({ currentUser: { uid, displayName: name, email: `${name}@example.com` } }, store, () => zone);
    await client.ensureProfile();
    /** The Room once `pred` holds for it. */
    const see = (roomId: string, pred: (v: ReturnType<typeof roomView>) => boolean = () => true) =>
      waitFor(client, roomId, (s) => {
        const v = roomView(s, uid, clock.now());
        return pred(v) ? v : undefined;
      });
    return { uid, client, store, see };
  };
  return { clock, signIn };
}

describe("a Room's calendar", () => {
  it("is the creator's zone, and everyone sees the same day, season and weather", async () => {
    const { clock, signIn } = world();
    const ana = await signIn("ana", "Asia/Tokyo"), kai = await signIn("kai", "America/Lima");
    const { roomId, joinKey } = await ana.client.createRoom("r");
    await kai.client.joinRoom(joinKey);
    kai.client.connect(roomId, "phone");
    const [a, k] = [await ana.see(roomId), await kai.see(roomId)];
    expect(a).toMatchObject({ tz: "Asia/Tokyo", day: dayOf(clock.now(), "Asia/Tokyo"), season: "spring" });
    expect([k.tz, k.day, k.season, k.weather]).toEqual([a.tz, a.day, a.season, a.weather]);
  });

  it("an old Room takes its zone from the first Member to open it, and keeps it", async () => {
    const { signIn } = world();
    const ana = await signIn("ana"), kai = await signIn("kai", "America/Lima"), bo = await signIn("bo", "Asia/Tokyo");
    const { roomId, joinKey } = await ana.client.createRoom("r");
    await kai.client.joinRoom(joinKey);
    await bo.client.joinRoom(joinKey);
    expect((await ana.see(roomId)).tz).toBe("UTC");
    kai.client.connect(roomId, "phone");
    await ana.see(roomId, (v) => v.tz === "America/Lima");
    bo.client.connect(roomId, "desktop");
    expect((await bo.see(roomId)).tz).toBe("America/Lima");
  });

  it("two first openers at once agree on one zone", async () => {
    const { signIn } = world();
    const ana = await signIn("ana"), kai = await signIn("kai", "America/Lima"), bo = await signIn("bo", "Asia/Tokyo");
    const { roomId, joinKey } = await ana.client.createRoom("r");
    await kai.client.joinRoom(joinKey);
    await bo.client.joinRoom(joinKey);
    kai.client.connect(roomId, "phone");
    bo.client.connect(roomId, "desktop");
    const { tz } = await ana.see(roomId, (v) => v.tz !== "UTC");
    expect(["America/Lima", "Asia/Tokyo"]).toContain(tz);
    expect((await kai.see(roomId)).tz).toBe(tz);
    expect((await bo.see(roomId)).tz).toBe(tz);
  });

  it("still shows a Room whose stored zone this device doesn't know", async () => {
    const { signIn } = world();
    const ana = await signIn("ana", "UTC");
    const { roomId } = await ana.client.createRoom("r");
    await ana.store.set(`rooms/${roomId}/meta/tz`, "Mars/Olympus");
    expect((await ana.see(roomId)).tz).toBe("UTC");
  });

  it("can be changed by a Member, and everyone's view follows; opening the Room never undoes it", async () => {
    const { clock, signIn } = world();
    const ana = await signIn("ana", "Asia/Tokyo"), kai = await signIn("kai", "America/Lima"), bo = await signIn("bo", "Asia/Tokyo");
    const { roomId, joinKey } = await ana.client.createRoom("r");
    await kai.client.joinRoom(joinKey);
    await bo.client.joinRoom(joinKey);
    kai.client.connect(roomId, "phone");
    await kai.client.setTimeZone(roomId, "Pacific/Auckland");
    expect(await kai.client.setTimeZone(roomId, "Mars/Olympus").catch(() => "refused")).toBe("refused");
    const a = await ana.see(roomId, (v) => v.tz === "Pacific/Auckland");
    expect(a.day).toBe(dayOf(clock.now(), "Pacific/Auckland"));
    // A device in another zone, and the one that chose it, open the Room again.
    bo.client.connect(roomId, "desktop");
    ana.client.connect(roomId, "desktop");
    await new Promise((r) => setTimeout(r, 0));
    expect((await bo.see(roomId)).tz).toBe("Pacific/Auckland");
    expect(await ana.store.get(`rooms/${roomId}/meta/tz`)).toBe("Pacific/Auckland");
  });

  describe("when it changes", () => {
    /** A Room in `zone` with one watered carrot, on days it doesn't rain. */
    async function watered(zone: string) {
      const { clock, signIn } = world();
      const ana = await signIn("ana", zone);
      for (;;) {
        const { roomId } = await ana.client.createRoom("r");
        if (["2026-12-27", "2026-12-28", "2026-12-29"].some((d) => weatherOn(roomId, d) === "rain")) continue;
        await ana.client.plant(roomId, 0, "carrot");
        const id = (await ana.see(roomId)).plots[0]!.id;
        expect(await ana.client.water(roomId, 0, id)).toBe("watered");
        const water = async () => ana.client.water(roomId, 0, id);
        const seen = async (tz: string) => (await ana.client.setTimeZone(roomId, tz), (await ana.see(roomId, (v) => v.tz === tz)).plots[0]!.watered);
        return { clock, water, seen };
      }
    }

    it("a Plot watered today can be watered once more if the day moves forward, and no more on the way back", async () => {
      const { water, seen } = await watered("UTC");
      expect(await seen("Pacific/Kiritimati")).toBeUndefined();
      expect(await water()).toBe("watered");
      expect(await water()).toBe("done");
      expect(await seen("UTC")).toBe("water");
      expect(await water()).toBe("done");
      expect(await seen("Pacific/Kiritimati")).toBe("water");
      expect(await water()).toBe("done");
    });

    it("a Plot stays watered if the day moves back, until the Room's day passes the one it was watered", async () => {
      const { clock, water, seen } = await watered("Pacific/Kiritimati");
      expect(await seen("UTC")).toBe("water");
      expect(await water()).toBe("done");
      clock.set(Date.parse("2026-12-29T00:30:00Z"));
      expect(await seen("UTC")).toBeUndefined();
    });
  });

  it("a Letter on its way keeps its opening time", async () => {
    const { signIn } = world();
    const ana = await signIn("ana", "Asia/Tokyo"), kai = await signIn("kai", "America/Lima");
    const { roomId, joinKey } = await ana.client.createRoom("r");
    await kai.client.joinRoom(joinKey);
    kai.client.connect(roomId, "phone");
    expect(await ana.client.sendLetter(roomId, kai.uid, "hi")).toBe("sent");
    const [before] = (await kai.see(roomId, (v) => v.letters.length === 1)).letters;
    await ana.client.setTimeZone(roomId, "Pacific/Auckland");
    const after = await kai.see(roomId, (v) => v.tz === "Pacific/Auckland");
    expect(after.letters[0]).toMatchObject({ id: before.id, opensAt: before.opensAt, arrived: false });
  });
});
