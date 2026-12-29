import { describe, expect, it } from "vitest";
import { rowState } from "../src/status-strip";

describe("a ledger row's word beside the timer", () => {
  it("says when an offline Member was last seen, even with a timer running", () => {
    expect(rowState("offline", "3h ago", "")).toBe("Last online 3h ago");
    expect(rowState("offline", "2m ago", "12:00")).toBe("Last online 2m ago");
    expect(rowState("offline", "", "")).toBe("Offline");
  });

  it("leaves a timer to speak for itself, and says Away or Here without one", () => {
    expect(rowState("online", "", "12:00")).toBe("");
    expect(rowState("away", "", "12:00")).toBe("");
    expect(rowState("away", "", "")).toBe("Away");
    expect(rowState("online", "", "")).toBe("Here");
  });
});
