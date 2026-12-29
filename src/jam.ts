// Which Jam links are allowed: Spotify only (Q3 / #104). The same hosts are in
// database.rules.json (`meta/jamLink` and `meta/jams`), and test/jam.test.ts checks that the two agree.
export const JAM_HOSTS = ["open.spotify.com", "spotify.link"];
export const MAX_JAMS = 4;

export interface JamEntry {
  slot: number;
  label: string;
  url: string;
}

/** The link as it is saved and opened, or null if it isn't `https` on one of `JAM_HOSTS`. */
export function jamUrl(link: string | undefined): string | null {
  try {
    const url = new URL(link ?? "");
    if (url.protocol !== "https:" || url.username || url.password || url.port || !JAM_HOSTS.includes(url.hostname)) return null;
    return url.href.length <= 500 ? url.href : null;
  } catch {
    return null;
  }
}

/** Validated Jams in slot order (0..3). A legacy `jamLink` fills slot 0 while nothing else has. */
export function parseJams(
  raw: Record<string, { label?: string; url?: string } | null | undefined> | undefined,
  legacyLink: string | undefined,
): JamEntry[] {
  const out: JamEntry[] = [];
  if (raw) {
    for (let slot = 0; slot < MAX_JAMS; slot++) {
      const entry = raw[String(slot)];
      const url = jamUrl(entry?.url);
      if (url) out.push({ slot, label: entry?.label?.trim() || `Jam ${slot + 1}`, url });
    }
  }
  if (out[0]?.slot !== 0) {
    const url = jamUrl(legacyLink);
    if (url) out.unshift({ slot: 0, label: "Spotify Jam", url });
  }
  return out;
}
