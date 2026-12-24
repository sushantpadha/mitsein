// Reads CHANGELOG.md (Keep a Changelog) into releases, oldest first. `[Unreleased]` is left out: it isn't deployed.
export interface Entry {
  text: string;
  /** Indented bullets under this one. */
  sub: string[];
}
export interface Release {
  version: string;
  date: string;
  summary: string;
  groups: { name: string; entries: Entry[] }[];
}

export function parseChangelog(md: string): Release[] {
  const releases: Release[] = [];
  let release: Release | undefined;
  for (const line of md.split("\n")) {
    const head = /^## \[(.+?)\](?: - (.+))?$/.exec(line);
    if (head) {
      release = head[1] === "Unreleased" ? undefined : { version: head[1], date: head[2] ?? "", summary: "", groups: [] };
      if (release) releases.unshift(release);
      continue;
    }
    if (!release || !line.trim()) continue;
    const group = release.groups.at(-1);
    if (line.startsWith("### ")) release.groups.push({ name: line.slice(4), entries: [] });
    else if (line.startsWith("- ")) group?.entries.push({ text: line.slice(2), sub: [] });
    else if (/^\s+- /.test(line)) group?.entries.at(-1)?.sub.push(line.trim().slice(2));
    else if (!group) release.summary = [release.summary, line.trim()].filter(Boolean).join(" ");
  }
  return releases;
}
