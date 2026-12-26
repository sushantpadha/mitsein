import { describe, expect, it } from "vitest";
import { report } from "./playthrough-report.mjs";

const step = { name: "Alice <starts>", desktop: "a/1-desktop.png" };

describe("the playthrough page", () => {
  it("shows each step's screens side by side, escaped, and marks who is not in yet", () => {
    const page = report([{ name: "a", title: "A & B", steps: [step] }]);
    expect(page).toContain("A &amp; B");
    expect(page).toContain("Alice &lt;starts&gt;");
    expect(page).toContain('src="a/1-desktop.png"');
    expect(page).toContain("not in yet");
    expect(page).toContain("1 of 1 passed");
    expect(page).not.toContain("<video");
  });

  it("shows videos and why one failed", () => {
    const page = report([{ name: "a", title: "A", steps: [], videos: { desktop: "a/desktop.webm", phone: "a/phone.webm" }, error: "not shown: the sign" }]);
    expect(page).toContain('src="a/phone.webm"');
    expect(page).toContain("not shown: the sign");
    expect(page).toContain("0 of 1 passed");
  });
});
