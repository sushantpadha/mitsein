import { describe, expect, it } from "vitest";
import { endedBy, knockedBy } from "../src/hop/brief";

describe("how a Desk Hop run ended", () => {
  it("names what got you", () => {
    expect(endedBy("chair")).toBe("A rolling chair got you.");
    expect(endedBy("roomba", "chair")).toBe("The Roomba caught up with you.");
    expect(endedBy("time", "plane")).toBe("A paper plane got you, and nobody could reach you in time.");
    expect(knockedBy(undefined)).toBe("You're down");
    expect(endedBy("left")).toBe("Run over");
  });
});
