import { beforeAll, expect, it } from "vitest";
import { parseJams } from "../src/jam";
import { defaultSettings } from "../src/sound-policy";

let sounds: typeof import("../src/sounds").sounds;
beforeAll(async () => {
  // sounds.ts listens for a first touch when it loads; there is no window here.
  Object.assign(globalThis, { addEventListener: () => {} });
  sounds = (await import("../src/sounds")).sounds;
});

it("changing a setting in a Jam keeps the other channels on", () => {
  sounds.set(defaultSettings());
  sounds.enterJam("https://open.spotify.com/jam/1");
  sounds.set({ ...sounds.settings(), off: ["kiss"] });
  sounds.leaveJam();
  expect(sounds.settings().groups).toEqual(defaultSettings().groups);
});

it("keeps the old single Jam link when a second Jam is added", () => {
  const jams = parseJams({ 1: { url: "https://open.spotify.com/jam/2" } }, "https://open.spotify.com/jam/1");
  expect(jams.map((j) => j.slot)).toEqual([0, 1]);
});
