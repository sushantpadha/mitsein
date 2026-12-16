// Day and night lighting from the viewer's own clock. Pure; nothing is stored or shared.
export type LightPhase = "dawn" | "day" | "dusk" | "night";

/** The phase at `d`'s local time: dawn 05–07, day 07–18, dusk 18–21, night 21–05. */
export function lightPhase(d: Date): LightPhase {
  const h = d.getHours();
  return h >= 5 && h < 7 ? "dawn" : h >= 7 && h < 18 ? "day" : h >= 18 && h < 21 ? "dusk" : "night";
}
