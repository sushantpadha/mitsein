import { describe, expect, it, vi } from "vitest";
import { afterWalk, onWalkEnd, untilThere, walkEnded } from "../src/walk-end";

describe("walk ends", () => {
  it("tell every listener which Character stopped, and stop once it lets go", async () => {
    const seen: string[] = [];
    const off = onWalkEnd((uid) => seen.push(`a:${uid}`));
    onWalkEnd((uid) => seen.push(`b:${uid}`));
    walkEnded("alice");
    await Promise.resolve();
    off();
    walkEnded("bob");
    await Promise.resolve();
    expect(seen).toEqual(["a:alice", "b:alice", "b:bob"]);
  });

  it("let a listener let go while it is being told", async () => {
    const seen: string[] = [];
    const off = onWalkEnd(() => (seen.push("once"), off()));
    onWalkEnd(() => seen.push("always"));
    walkEnded("alice");
    walkEnded("alice");
    await Promise.resolve();
    expect(seen).toEqual(["once", "always", "always"]);
  });

  it("don't reach a listener that an earlier one let go", async () => {
    const seen: string[] = [];
    let off = () => {};
    const first = onWalkEnd(() => off());
    off = onWalkEnd(() => seen.push("late"));
    walkEnded("alice");
    await Promise.resolve();
    first();
    expect(seen).toEqual([]);
  });
});

describe("waiting for a walk to end", () => {
  const timers = () => (vi.useFakeTimers(), () => vi.useRealTimers());

  it("goes on the moment the walk ends, not at the next look", async () => {
    const done = timers();
    let walking = true;
    const seen: string[] = [];
    afterWalk("alice", () => walking, () => seen.push("then"));
    vi.advanceTimersByTime(1);
    expect(seen).toEqual([]);
    walking = false;
    walkEnded("bob");
    await Promise.resolve();
    expect(seen).toEqual([]);
    walkEnded("alice");
    await Promise.resolve();
    expect(seen).toEqual(["then"]);
    vi.advanceTimersByTime(1000);
    expect(seen).toEqual(["then"]);
    done();
  });

  it("goes on at the slow look when the walk was cut short and never ended", () => {
    const done = timers();
    let walking = true;
    const seen: string[] = [];
    afterWalk("alice", () => walking, () => seen.push("then"), 150);
    vi.advanceTimersByTime(100);
    walking = false;
    vi.advanceTimersByTime(100);
    expect(seen).toEqual(["then"]);
    done();
  });

  it("goes on at the next turn when nobody is walking, and gives up waiting after the tries", () => {
    const done = timers();
    const seen: string[] = [];
    afterWalk("alice", () => false, () => seen.push("idle"));
    afterWalk("bob", () => true, () => seen.push("stuck"), 150, 3);
    vi.advanceTimersByTime(1);
    expect(seen).toEqual(["idle"]);
    vi.advanceTimersByTime(500);
    expect(seen).toEqual(["idle", "stuck"]);
    done();
  });

  it("lets the bubble and the pot look in step: untilThere checks at every walk end and stops when told", async () => {
    const done = timers();
    let looks = 0;
    const stop = untilThere(() => looks++, 100);
    vi.advanceTimersByTime(250);
    expect(looks).toBe(2);
    walkEnded("alice");
    await Promise.resolve();
    expect(looks).toBe(3);
    stop();
    walkEnded("alice");
    await Promise.resolve();
    vi.advanceTimersByTime(500);
    expect(looks).toBe(3);
    done();
  });
});
