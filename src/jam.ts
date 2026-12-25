// Which Jam links are allowed: music and listening-together sites only. The same hosts are in
// database.rules.json (`meta/jamLink`), and test/jam.test.ts checks that the two agree.
export const JAM_HOSTS = [
  "open.spotify.com",
  "spotify.link",
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "music.apple.com",
  "soundcloud.com",
  "on.soundcloud.com",
  "tidal.com",
  "listen.tidal.com",
  "deezer.com",
  "www.deezer.com",
  "link.deezer.com",
  "music.amazon.com",
  "music.amazon.in",
  "w2g.tv",
  "www.stationhead.com",
];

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
