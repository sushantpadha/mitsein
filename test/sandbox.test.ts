import { describe, expect, it } from "vitest";
import { openScene, scenes, type Scene } from "../src/sandbox/scenes";
import { roomView } from "../src/view-model";
import { waitFor } from "./shared-people";

const scene = (name: string): Scene => scenes.find((s) => s.name === name)!;
type Stage = Awaited<ReturnType<typeof openScene>>;
/** The Room as `who` sees it now. */
const see = (stage: Stage, who: keyof Stage["people"]) =>
  waitFor(stage.people[who].client, stage.roomId, (s) => roomView(s, stage.people[who].uid, stage.clock.now()));

describe("sandbox scenes", () => {
  it("all build, with everyone in them a Member", async () => {
    for (const s of scenes) {
      const stage = await openScene(s);
      expect((await see(stage, s.people[0])).members.map((m) => m.name.toLowerCase()), s.name).toEqual(s.people);
    }
    expect(new Set(scenes.map((s) => s.name)).size).toBe(scenes.length);
  });

  it("shows what one person does to the other", async () => {
    const stage = await openScene(scene("working"));
    const { alice, bob } = stage.people;
    await alice.client.sendAction(stage.roomId, bob.uid, "heart");
    expect((await see(stage, "bob")).inbox).toMatchObject([{ from: alice.uid, kind: "heart" }]);
  });

  it("keeps people Online as the clock moves on, but not one who is Offline", async () => {
    const stage = await openScene(scene("offline"));
    stage.clock.advance(24 * 60 * 60_000);
    await stage.keepOnline();
    expect((await see(stage, "alice")).members.map((m) => m.presence)).toEqual(["online", "offline"]);
  });

  it("has people standing where they walked to", async () => {
    const about = await see(await openScene(scene("standing-about")), "alice");
    expect(about.members.map((m) => m.where.placed)).toEqual([true, true]);
    expect(about.members[0].where.at).not.toEqual(about.members[1].where.at);
    const stage = await openScene(scene("walking-mix"));
    expect((await see(stage, "alice")).members.map((m) => [m.timer.phase, m.where.pose, m.where.placed])).toEqual([["focus", "desk", false], ["break", "stand", true], ["none", "stand", true]]);
    // Moving the sandbox's clock on isn't going Away.
    stage.clock.advance(10 * 60_000);
    await stage.keepOnline();
    expect((await see(stage, "cara")).members[2].where.placed).toBe(true);
  });

  it("shows the weather each weather scene is named for", async () => {
    const want = { rain: ["lofi", "spring", "rain"], snow: ["christmas", "winter", "snow"], wind: ["office", "autumn", "wind"], cloudy: ["beach", "summer", "cloudy"], frost: ["beach", "winter", "snow"] };
    for (const [name, [theme, season, weather]] of Object.entries(want)) {
      const view = await see(await openScene(scene(`weather-${name}`)), "alice");
      expect([view.theme, view.season, view.weather], name).toEqual([theme, season, weather]);
      expect(view.members.map((m) => m.presence), name).toEqual(["online", "online"]);
    }
  });

  it("fills the Inbox", async () => {
    const view = await see(await openScene(scene("full-inbox")), "alice");
    expect(view.inbox.length).toBeGreaterThan(5);
    expect(view.physical).toHaveLength(3);
  });
});
