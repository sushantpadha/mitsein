import { describe, expect, it } from "vitest";
import { cleanWorkingOn, signText, WORKING_ON_MAX } from "../src/working-on";

describe("cleanWorkingOn", () => {
  it("trims and collapses spaces and line breaks", () => {
    expect(cleanWorkingOn("  thesis \n chapter   2 ")).toBe("thesis chapter 2");
  });
  it("clears on blank input", () => {
    expect(cleanWorkingOn("   ")).toBeNull();
  });
  it("caps the length without splitting an emoji", () => {
    expect(cleanWorkingOn("a".repeat(60))).toHaveLength(WORKING_ON_MAX);
    expect([...cleanWorkingOn("🌱".repeat(50))!]).toHaveLength(WORKING_ON_MAX);
  });
});

describe("signText", () => {
  it("keeps a short line and cuts a long one with an ellipsis", () => {
    expect(signText("thesis")).toBe("thesis");
    expect(signText("writing the related work section", 12)).toBe("writing the…");
  });
});
