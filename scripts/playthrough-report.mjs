// The page `npm run play` writes. It is opened from file://, so it links only to files beside it.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const pair = (desktop, phone) => `<div class="pair">${desktop}${phone}</div>`;
const shot = (src, who) => (src ? `<figure class="${who}"><a href="${esc(src)}"><img loading="lazy" src="${esc(src)}" alt="${who}"></a></figure>` : `<figure class="${who} none">not in yet</figure>`);
const video = (src, who) => (src ? `<figure class="${who}"><video controls muted preload="auto" src="${esc(src)}"></video></figure>` : "");

/** `results` is `[{ name, title, steps: [{ name, desktop?, phone? }], videos?: { desktop?, phone? }, error? }]`. */
export function report(results) {
  const failed = results.filter((r) => r.error).length;
  return `<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Mitsein playthroughs</title>
<style>
body { font: 15px/1.5 system-ui, sans-serif; margin: 24px; background: #f6f3ee; color: #222; }
.pair { display: flex; gap: 12px; align-items: flex-start; }
figure { margin: 0; }
figure.desktop { flex: 1440 1 0; }
figure.phone { flex: 360 1 0; }
img, video { width: 100%; display: block; border: 1px solid #ccc; }
.none { color: #888; }
.error { color: #a00; white-space: pre-wrap; }
</style>
<script>
// The two recordings end together but may not start together, so the shorter one waits.
function playBoth(section) {
  const videos = [...section.querySelectorAll("video")];
  const longest = Math.max(...videos.map((v) => v.duration || 0));
  for (const v of videos) {
    v.pause();
    v.currentTime = 0;
    setTimeout(() => v.play(), (longest - (v.duration || longest)) * 1000);
  }
}
</script>
<h1>Mitsein playthroughs</h1>
<p>${results.length - failed} of ${results.length} passed</p>
<ul>${results.map((r) => `<li><a href="#${esc(r.name)}">${esc(r.title)}</a>${r.error ? " (failed)" : ""}</li>`).join("")}</ul>
${results
  .map(
    (r) => `<section id="${esc(r.name)}">
<h2>${esc(r.title)}</h2>
${r.error ? `<p class="error">${esc(r.error)}</p>` : ""}
${r.videos ? `<p><button onclick="playBoth(this.closest('section'))">Play both</button></p>${pair(video(r.videos.desktop, "desktop"), video(r.videos.phone, "phone"))}` : ""}
<ol>${r.steps.map((s) => `<li><h3>${esc(s.name)}</h3>${pair(shot(s.desktop, "desktop"), shot(s.phone, "phone"))}</li>`).join("\n")}</ol>
</section>`,
  )
  .join("\n")}
`;
}
