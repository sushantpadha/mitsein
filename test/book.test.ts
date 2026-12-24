import { describe, expect, it } from "vitest";
import { countLabel, lead, turnedTo } from "../src/book";

describe("a book open flat", () => {
  it("pairs pages from the first, and a page's spread starts on its even one", () => {
    expect([0, 1, 2, 3, 13].map((i) => lead(i, true))).toEqual([0, 0, 2, 2, 12]);
    expect([0, 1, 2].map((i) => lead(i, false))).toEqual([0, 1, 2]);
  });
  it("turns a whole spread, and stops at the first and last", () => {
    expect(turnedTo(0, 14, true, 1)).toBe(2);
    expect(turnedTo(3, 14, true, 1)).toBe(4);
    expect(turnedTo(3, 14, true, -1)).toBe(0);
    expect(turnedTo(12, 14, true, 1)).toBe(12);
    expect(turnedTo(0, 14, true, -1)).toBe(0);
    expect(turnedTo(5, 14, true, Infinity)).toBe(12);
    expect(turnedTo(5, 14, true, -Infinity)).toBe(0);
    // An odd count: the last page is alone on the left.
    expect(turnedTo(0, 13, true, Infinity)).toBe(12);
    expect(turnedTo(2, 13, false, 1)).toBe(3);
    expect(turnedTo(12, 13, false, 1)).toBe(12);
  });
  it("says which pages are showing", () => {
    expect(countLabel(2, 14, true)).toBe("Pages 3 and 4 of 14");
    expect(countLabel(3, 14, true)).toBe("Pages 3 and 4 of 14");
    expect(countLabel(12, 13, true)).toBe("Page 13 of 13");
    expect(countLabel(0, 1, true)).toBe("Page 1 of 1");
    expect(countLabel(1, 14, false)).toBe("Page 2 of 14");
  });
  it("keeps the reader's page when the width changes", () => {
    // Narrow on page 5 (index 4), then flat: the spread holding it; then narrow again: the left page of it.
    expect(lead(4, true)).toBe(4);
    expect(lead(5, true)).toBe(4);
  });
});
