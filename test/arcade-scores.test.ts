import { describe, expect, it } from "vitest";
import { arcadeLines } from "../src/arcade-scores";

const members = [
  { uid: "a", name: "Alice" },
  { uid: "b", name: "Bob" },
  { uid: "c", name: "Cat" },
];

describe("arcadeLines", () => {
  it("shows the Tower best and Desk Hop bests, highest first", () => {
    expect(arcadeLines(members, 23, { a: 900, b: 1200 })).toEqual(["Your best Tower together: 23 layers", "Desk Hop best: Bob 1200 · Alice 900"]);
  });
  it("says together only with someone to share it", () => {
    expect(arcadeLines(members.slice(0, 1), 23)).toEqual(["Your best Tower: 23 layers"]);
  });
  it("drops Members who left and zero scores", () => {
    expect(arcadeLines(members, 0, { gone: 5000, a: 0, c: 40 })).toEqual(["Desk Hop best: Cat 40"]);
  });
  it("says so when there are no runs", () => {
    expect(arcadeLines(members, 0)).toEqual(["No runs yet"]);
  });
});
