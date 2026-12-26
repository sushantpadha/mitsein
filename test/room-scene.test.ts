// The Room scene's choreography, at createScene's interface on a stand-in DOM and a fake clock.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { installDom, reduceMotion, removeDom } from "./fake-scene-dom";
import { sceneRoom, START, type Who } from "./scene-room";

beforeEach(() => {
  installDom(START);
  // Working motions and paw bursts are drawn by lot: always the likeliest.
  vi.spyOn(Math, "random").mockReturnValue(0.5);
});
afterEach(() => (removeDom(), vi.restoreAllMocks()));

type Room = ReturnType<typeof sceneRoom>;
const at = (r: Room, who: Who) => [r.character(who).style.left, r.character(who).style.top].join(" ");
const is = (r: Room, who: Who, cls: string) => r.character(who).classList.contains(cls);
const level = (r: Room, who: Who) => r.all(".mug")[["ana", "bo", "cy"].indexOf(who)].style.getPropertyValue("--level");

test("a Break walks the Character to the Couch, and its end walks it back", async () => {
  const r = sceneRoom();
  const desk = at(r, "bo");
  r.onBreak("bo", "couch");
  await r.run(100);
  expect(is(r, "bo", "pose-walk")).toBe(true);
  await r.run(10_000);
  expect(is(r, "bo", "pose-couch")).toBe(true);
  r.onBreak("bo");
  await r.run(10_000);
  expect([at(r, "bo"), is(r, "bo", "pose-desk")]).toEqual([desk, true]);
});

describe("my Mug refill", () => {
  test("walks to the machine, asks which Drink, pours it there and walks home", async () => {
    const onChoose = vi.fn(), onPour = vi.fn();
    const r = sceneRoom({ handlers: { onChoose, onPour } });
    const desk = at(r, "ana");
    expect(r.scene.startRefill("ana")).toBe(true);
    await r.run(8000);
    expect([onChoose.mock.calls.length, onPour.mock.calls.length]).toEqual([1, 0]);
    expect(r.scene.occupied("ana")).toBe(true);
    r.refill("ana", "mugs", "tea");
    await r.run(1000);
    expect(onPour).toHaveBeenCalledWith("ana", "mug");
    await r.run(20_000);
    expect([at(r, "ana"), is(r, "ana", "pose-desk"), r.scene.occupied("ana")]).toEqual([desk, true, false]);
  });

  test("is cut short by a Break, without asking", async () => {
    const onChoose = vi.fn();
    const r = sceneRoom({ handlers: { onChoose } });
    r.scene.startRefill("ana");
    await r.run(1000);
    r.onBreak("ana", "couch");
    await r.run(10_000);
    expect(onChoose).not.toHaveBeenCalled();
    expect([is(r, "ana", "pose-couch"), r.scene.occupied("ana")]).toEqual([true, false]);
  });
});

test("a Fill Mug ask with no Fill sent takes the Mug back after 15 s", async () => {
  const ask = vi.fn();
  const r = sceneRoom();
  const desk = at(r, "ana");
  r.scene.startAsk("ana", "bo", ask);
  await r.run(15_000);
  expect(ask).toHaveBeenCalledOnce();
  r.scene.endAsk("ana");
  await r.run(14_000);
  expect(at(r, "ana")).not.toBe(desk);
  await r.run(15_000);
  expect([at(r, "ana"), r.scene.occupied("ana")]).toEqual([desk, false]);
});

test("a Fill shows full only once the giver puts the Mug down", async () => {
  const r = sceneRoom();
  r.room.mugs!.ana = { level: 2, refilledAt: START };
  r.update();
  r.room.mugs!.ana = { level: 8, refilledAt: Date.now() };
  r.send("bo", "ana", "fill-mug", { drink: "coffee" });
  await r.run(5000);
  expect(level(r, "ana")).toBe("0.25");
  await r.run(20_000);
  expect([level(r, "ana"), r.scene.occupied("bo")]).toEqual(["1", false]);
});

test("a Kiss walks up, ends 6.5 s after it was sent and walks the giver home", async () => {
  const onGestureEnd = vi.fn();
  const r = sceneRoom({ handlers: { onGestureEnd } });
  const desk = at(r, "bo");
  r.send("bo", "ana", "kiss");
  await r.run(3000);
  expect(is(r, "bo", "act-kiss")).toBe(true);
  await r.run(3000);
  expect([onGestureEnd.mock.calls, is(r, "bo", "blushing"), is(r, "ana", "blushing")]).toEqual([[["bo", "kiss"]], true, true]);
  await r.run(10_000);
  expect([at(r, "bo"), r.scene.occupied("bo"), is(r, "ana", "blushing")]).toEqual([desk, false, false]);
});

describe("dispose leaves no timer running", () => {
  test.each<[string, (r: Room) => Promise<void> | void]>([
    ["at rest, with working motions and paw bursts", () => {}],
    ["mid walk", (r) => r.onBreak("bo", "couch")],
    ["mid walk with reduced motion", (r) => (reduceMotion(true), r.onBreak("bo", "couch"))],
    ["at the machine on a refill", async (r) => (r.refill("bo", "mugs"), await r.run(5000))],
    ["waiting for the Fill after an ask", async (r) => (r.scene.startAsk("ana", "bo", () => {}), await r.run(15_000), r.scene.endAsk("ana"))],
    ["mid Kiss", async (r) => (r.send("bo", "ana", "kiss"), await r.run(3000))],
    ["mid Fill", async (r) => (r.send("bo", "ana", "fill-mug"), await r.run(3000))],
    ["mid serve", async (r) => (r.send("bo", "ana", "serve", { dish: "soup" }), await r.run(1000))],
    ["after a giver left mid Fill", async (r) => {
      r.send("bo", "ana", "fill-mug");
      await r.run(3000);
      delete r.room.members.bo;
      delete (r.room.desks as Record<string, string>)[1];
      r.update();
    }],
  ])("%s", async (_, get) => {
    const r = sceneRoom();
    await get(r);
    r.scene.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  test("nor does a trip cancelled after it", async () => {
    let cancel = () => {};
    const r = sceneRoom({ handlers: { onChoose: (c) => (cancel = c) } });
    r.scene.startRefill("ana");
    await r.run(8000);
    r.scene.dispose();
    cancel();
    expect(vi.getTimerCount()).toBe(0);
  });
});
