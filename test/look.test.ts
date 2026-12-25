import { describe, expect, it } from "vitest";
import { firstLook, isDefault } from "../src/look";
import { defaultCharacter } from "../src/room-client";

describe("a newcomer's first look (#123)", () => {
  it("is an animal nobody else is", () => {
    expect(firstLook([]).base).toBe("cat");
    expect(firstLook([{ base: "cat" }]).base).toBe("dog");
    expect(firstLook([{ base: "dog" }, { base: "cat" }]).base).toBe("octopus");
  });
  it("is a cat in a colour of its own once all three are taken", () => {
    const c = firstLook([{ base: "cat", tint: defaultCharacter.tint }, { base: "dog", tint: "#e8e2d6" }, { base: "octopus", tint: "#5fb7e5" }]);
    expect(c.base).toBe("cat");
    expect(c.tint).toBe("#9a9a9a");
  });
  it("is only offered while the Character is the one everybody gets", () => {
    expect(isDefault({ ...defaultCharacter })).toBe(true);
    expect(isDefault({ ...defaultCharacter, head: "crown" })).toBe(false);
    expect(isDefault(undefined)).toBe(false);
  });
});
