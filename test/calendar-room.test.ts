import { describe, expect, it } from "vitest";
import { dayOf } from "../src/calendar";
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
});
