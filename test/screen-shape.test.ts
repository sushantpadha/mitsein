import { describe, expect, it } from "vitest";
import { shapeWhile } from "../src/screen-shape";

/** A short phone held upright, with the keyboard up: by its media queries, a phone on its side. */
const win = (width: number) => ({ innerWidth: width, matchMedia: (q: string) => ({ matches: q.includes("max-height: 500px") }) }) as unknown as Window;

describe("shapeWhile", () => {
  it("keeps the layout when typing shortens the screen", () => {
    expect(shapeWhile(win(390), true, { shape: "tall", width: 390 })).toBe("tall");
  });

  it("follows a turned screen, and any change while not typing", () => {
    expect(shapeWhile(win(700), true, { shape: "tall", width: 390 })).toBe("side");
    expect(shapeWhile(win(390), false, { shape: "tall", width: 390 })).toBe("side");
  });
});
