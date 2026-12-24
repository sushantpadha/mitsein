import { describe, expect, it } from "vitest";
import { weatherOn } from "../src/calendar";
import { applyHolds } from "../src/effect-holds";
import type { MemberView, RoomView } from "../src/view-model";

const member = (uid: string): MemberView =>
  ({ uid, presence: "online", timer: { phase: "none" }, spot: { atDesk: { x: 0, y: 0 }, facing: "left" }, mug: { sips: 0, level: 0, cooled: false, drink: "coffee", marshmallow: false } }) as MemberView;
const view = (): RoomView => ({ members: [member("ana"), member("kai")], football: { x: 88, y: 120 } }) as RoomView;

describe("applyHolds", () => {
  it("leaves the view alone with no holds", () => {
    expect(applyHolds(view(), {})).toEqual(view());
  });
  it("puts a held Drink in the picked Member's Mug, with a sip left so it steams or sweats", () => {
    const v = applyHolds(view(), { uid: "ana", drink: "iced-tea" });
    expect(v.members[0].mug).toMatchObject({ drink: "iced-tea", sips: 1 });
    expect(v.members[1]).toEqual(member("kai"));
  });
  it("cools the Mug when held Offline, as the view model does", () => {
    const v = applyHolds(view(), { uid: "kai", presence: "offline" });
    expect(v.members[1].presence).toBe("offline");
    expect(v.members[1].mug.cooled).toBe(true);
  });
  it("holds the date, and with it that day's season and weather", () => {
    const real = { ...view(), roomId: "r", day: "2026-03-04", season: "summer", weather: "clear" } as RoomView;
    const v = applyHolds(real, { day: "2026-12-23" });
    expect(v).toMatchObject({ day: "2026-12-23", season: "winter", weather: weatherOn("r", "2026-12-23") });
    expect(applyHolds(real, { season: "winter", weather: "snow", light: "night" })).toMatchObject({ day: "2026-03-04", season: "winter", weather: "snow", light: "night" });
    expect(real.season).toBe("summer");
  });
  it("can start any of the four festivals, with that Season's lawn, showing what was given in its week", () => {
    const real = { ...view(), roomId: "r", day: "2026-03-04", season: "summer", weather: "clear", festivals: {} } as unknown as RoomView;
    for (const season of ["spring", "summer", "autumn", "winter"] as const) {
      const v = applyHolds(real, { festival: season });
      expect(v.season).toBe(season);
      expect(v.festival).toMatchObject({ season, held: true });
      expect(v.festival!.week >= "2026-03-02").toBe(true);
    }
    // A held date brings its own weekend, or none.
    expect(applyHolds(real, { day: "2026-03-07" }).festival).toMatchObject({ week: "2026-03-02" });
    expect(applyHolds(real, { day: "2026-03-09" }).festival).toBeUndefined();
  });
  it("holds the Football where it was kicked", () => {
    const v = applyHolds(view(), { football: { x: 40, y: 110, via: [{ x: 20, y: 115 }] } });
    expect(v.football).toEqual({ x: 40, y: 110, via: [{ x: 20, y: 115 }] });
  });
});
