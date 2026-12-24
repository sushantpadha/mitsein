import { expect, it } from "vitest";
import { guideText } from "../src/content/guide";

it("docs/guide.md says what the in-app guide says", async () => {
  await expect(guideText()).toMatchFileSnapshot("../docs/guide.md");
});
