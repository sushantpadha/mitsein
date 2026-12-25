// The Arcade's high scores: the Tower's best height and each Member's best Desk Hop run. Pure.

/** The lines the Arcade shows, from the Tower's best and the Desk Hop bests by uid. */
export function arcadeLines(members: { uid: string; name: string }[], towerBest: number, hopBest: Record<string, number> = {}): string[] {
  const hop = members
    .map((m) => ({ name: m.name, score: hopBest[m.uid] ?? 0 }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  const lines = [
    ...(towerBest > 0 ? [`Your best Tower${members.length > 1 ? " together" : ""}: ${towerBest} layers`] : []),
    ...(hop.length ? [`Desk Hop best: ${hop.map((x) => `${x.name} ${x.score}`).join(" · ")}`] : []),
  ];
  return lines.length ? lines : ["No runs yet"];
}
