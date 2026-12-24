import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { parseChangelog } from "../src/changelog/parse";

test("releases come oldest first, without Unreleased", () => {
  const releases = parseChangelog("# Changelog\n\n## [Unreleased]\n\n### Added\n- not yet\n\n## [v2] - 2026-02-02\n\nSummary.\n\n### Fixed\n- one\n  - two\n\n## [v1] - 2026-01-01\n\nFirst.\n");
  expect(releases.map((r) => r.version)).toEqual(["v1", "v2"]);
  expect(releases[1]).toMatchObject({ summary: "Summary.", groups: [{ name: "Fixed", entries: [{ text: "one", sub: ["two"] }] }] });
});

test("every bullet of the real changelog is kept", () => {
  const md = readFileSync("CHANGELOG.md", "utf8");
  const released = md.slice(md.indexOf("\n## [v"));
  const kept = parseChangelog(md).flatMap((r) => r.groups.flatMap((g) => g.entries.flatMap((e) => [e.text, ...e.sub])));
  expect(kept.length).toBe(released.match(/^\s*- /gm)!.length);
});
