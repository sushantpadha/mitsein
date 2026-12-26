// The approved ambience tuning (#111). Times are seconds, volumes are gains on the file as it is, under the Ambience volume.
// bed: layers that play together. `when` picks by the conditions; `under` lowers a layer while something else is heard.
// alternate: layers that take turns, crossfading over `fade` after holding for `hold`.
// effects: `every` is the range the gap between two plays of that effect is drawn from; `gapIf` scales it.
// minGap: quiet between the end of any effect and the start of the next one in that scene.
// `file` names public/audio/<file>.ogg. The scenes are the Room themes, the Garden and the Farm.
import type { Effect, Layer, Scene, Times, Variation, Weathers } from "../ambience-schedule";

const DRY: Weathers[] = ["clear", "wind"], SNOW_TOO: Weathers[] = [...DRY, "snow"], LIGHT: Times[] = ["morning", "day"];
const bed = (name: string, volume = 1, more: Partial<Layer> = {}): Layer => ({ name, file: name, volume, ...more });
/** `every` is given in minutes and kept in seconds. */
const fx = (name: string, volume: number, lo: number, hi: number, more: Partial<Effect> = {}): Effect => ({ name, file: name, volume, every: [lo * 60, hi * 60], ...more });
export const TUNING: { variation: Variation; scenes: Record<string, Scene> } = {
  variation: { level: [0.85, 1], rate: [0.97, 1.03], pan: 0.25 },
  scenes: {
    office: { minGap: 30, bed: [bed("office-bed-B")], effects: [
      fx("office-page-B", 0.37, 3, 5),
      fx("office-typing-C", 0.28, 3.5, 6.5),
      fx("office-pen-A", 0.32, 6, 10),
      fx("office-stapler-C", 0.3, 8, 14),
      fx("office-clock-C", 0.45, 9, 15),
      fx("office-printer-B", 0.3, 20, 34),
      fx("office-phone-A", 0.32, 25, 45) ] },
    christmas: { minGap: 35, bed: [bed("xmas-bed-B")], effects: [
      fx("xmas-snow-A", 0.3, 4, 8),
      fx("xmas-bells-A", 0.3, 5, 9),
      fx("xmas-musicbox-A", 0.35, 18, 32) ] },
    court: { minGap: 30, bed: [bed("court-bed-B")], effects: [
      fx("court-drip-A", 0.28, 1.5, 3),
      fx("court-rune-A", 0.35, 6, 10),
      fx("court-chain-C", 0.22, 18, 30),
      fx("court-stone-B", 0.28, 25, 40) ] },
    lofi: { minGap: 45, alternate: { hold: 150, fade: 25, layers: [bed("lofi-bed-rain-C"), bed("lofi-bed-city-B")] }, effects: [
      fx("lofi-bed-vinyl-B", 0.75, 3, 6, { fade: 3 }) ] },
    eclipse: { minGap: 40, bed: [bed("eclipse-bed-B")], effects: [
      fx("eclipse-gear-B", 0.28, 3, 6),
      fx("eclipse-bowl-A", 0.32, 5, 9),
      fx("eclipse-chime-A", 0.3, 6, 10),
      fx("eclipse-creak-C", 0.25, 14, 24) ] },
    beach: { minGap: 15, bed: [bed("beach-bed-C")], effects: [
      fx("beach-wave", 0.32, 0.8, 1.6),
      fx("beach-gull-A", 0.4, 2.5, 4.5, { when: { time: LIGHT, weather: SNOW_TOO } }),
      fx("beach-chime-A", 0.25, 6, 10, { gapIf: { weather: { wind: 0.4 } } }) ] },
    garden: { minGap: 12,
      bed: [
        bed("garden-day-A", 1, { when: { time: LIGHT }, under: { weather: { rain: 0.3, wind: 0.6 } } }),
        bed("garden-night-A", 1, { when: { time: ["night"] }, under: { weather: { rain: 0.3, wind: 0.6 } } }),
        bed("garden-rain-B", 1, { when: { weather: ["rain"] } }),
        bed("garden-wind-A", 0.9, { when: { weather: ["wind"] } }),
        bed("garden-pond-B", 0.5, { when: { weather: ["clear"] } }),
        bed("garden-fire-B", 0.8, { when: { cooking: [true] } }) ],
      effects: [
        fx("garden-bird-B", 0.4, 0.9, 1.9, { when: { time: LIGHT, weather: DRY }, gapIf: { time: { morning: 0.7 } } }),
        fx("garden-frog-A", 0.55, 1, 2.5, { when: { time: ["night", "day"], weather: ["clear", "wind", "rain"] }, gapIf: { time: { day: 6 }, weather: { rain: 0.7 } } }),
        fx("garden-bee-B", 0.28, 4, 7, { when: { time: LIGHT, weather: ["clear"] } }),
        fx("garden-plop-A", 0.4, 4, 8, { when: { weather: DRY } }) ] },
    farm: { minGap: 12,
      bed: [
        bed("farm-bed-B", 1, { when: { time: LIGHT }, under: { weather: { rain: 0.3 } } }),
        bed("garden-night-A", 1, { when: { time: ["night"] }, under: { weather: { rain: 0.3 } } }),
        bed("garden-rain-B", 1, { when: { weather: ["rain"] } }) ],
      effects: [
        fx("farm-hen-A", 0.45, 1, 2.2, { when: { time: LIGHT } }),
        fx("farm-sheep-B", 0.3, 3, 5.5, { gapIf: { time: { night: 4 } } }),
        fx("farm-cow-A", 0.3, 3.5, 6, { gapIf: { time: { night: 3 } } }),
        fx("farm-rooster-B", 0.22, 5, 9, { when: { forenoon: [true] } }),
        fx("farm-creak-B", 0.45, 12, 22) ] },
  },
};
