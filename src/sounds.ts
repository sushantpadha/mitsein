// WebAudio synth for every Room sound, plus the per-device settings.
// Nothing here decides *whether* a sound plays: that is sound-policy.ts.
import { ambiencePlayer } from "./ambience";
import type { Env } from "./ambience-schedule";
import { ambientVariation } from "./ambient-events";
import { now } from "./clock";
import { defaultSettings, groupVolume, groups, musicPlays, musicState, soundIds, soundPolicy, type SoundEvent, type SoundGroup, type SoundId, type SoundSettings } from "./sound-policy";

const KEY = "mitsein:sounds";

interface Tone {
  /** Start and end frequency in Hz (glides when they differ). */
  f: [number, number?];
  /** Seconds after the sound starts, and how long it lasts. */
  at: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
}
interface Noise {
  at: number;
  dur: number;
  /** Band-pass centre in Hz, optionally gliding. */
  f: [number, number?];
  gain?: number;
}
interface Recipe {
  tones?: Tone[];
  noise?: Noise[];
}

const note = (f: number, at: number, dur = 0.12, type: OscillatorType = "sine", gain = 0.5): Tone => ({ f: [f], at, dur, type, gain });
/** A tune: [frequency, beats] in turn (0 is a rest), at `beat` seconds. */
const tune = (list: [number, number][], beat: number, type: OscillatorType, gain: number, from = 0): Tone[] => {
  let at = from;
  return list.flatMap(([f, n]) => ((at += n * beat), f ? [note(f, at - n * beat, n * beat * 0.9, type, gain)] : []));
};
const often = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
/** When each of the Rooftop's fireworks bursts, seconds into its show: the same times as party.ts draws them. */
export const SHELL_TIMES = [4, 5.6, 6.4, 7.8, 9, 9.5, 10.8, 11.4, 12.6, 13.4, 13.8, 15, 15.8, 17.4, 17.7, 18, 18.3, 18.6, 18.9, 19.2, 19.5, 19.8, 21.4];
export const recipes: Record<SoundId, Recipe> = {
  sip: { tones: [{ f: [420, 260], at: 0, dur: 0.12, gain: 0.5 }, { f: [360, 220], at: 0.14, dur: 0.1, gain: 0.35 }] },
  eat: { noise: [{ at: 0, dur: 0.05, f: [1300, 700], gain: 1 }, { at: 0.13, dur: 0.06, f: [900, 500], gain: 0.7 }, { at: 0.27, dur: 0.06, f: [800, 450], gain: 0.55 }], tones: [{ f: [210, 130], at: 0, dur: 0.05, gain: 0.6 }] },
  pour: { noise: [{ at: 0, dur: 0.6, f: [1800, 900], gain: 1.25 }], tones: [{ f: [300, 600], at: 0.05, dur: 0.5, gain: 0.31 }] },
  fill: { noise: [{ at: 0, dur: 0.55, f: [900, 2200], gain: 1.25 }], tones: [{ f: [500, 1100], at: 0.05, dur: 0.5, gain: 0.36 }] },
  actionSent: { tones: [note(660, 0, 0.08), note(880, 0.07, 0.12)] },
  actionReceived: { tones: [note(784, 0, 0.12, "triangle"), note(1047, 0.1, 0.2, "triangle")] },
  reaction: { tones: [note(880, 0, 0.1, "square", 0.2), note(1175, 0.08, 0.1, "square", 0.2), note(1568, 0.16, 0.18, "square", 0.2)] },
  kiss: { tones: [{ f: [1400, 2200], at: 0, dur: 0.08, gain: 0.4 }, note(1800, 0.09, 0.05, "sine", 0.3)] },
  hug: { tones: [note(262, 0, 0.5, "sine", 0.35), note(330, 0.05, 0.5, "sine", 0.3), note(392, 0.1, 0.5, "sine", 0.25)] },
  kissEnd: { tones: [{ f: [1500, 2400], at: 0, dur: 0.07, gain: 0.35 }, { f: [1900, 2600], at: 0.08, dur: 0.06, gain: 0.3 }, note(2200, 0.15, 0.1, "sine", 0.2)] },
  hugEnd: { tones: [note(523, 0, 0.14, "triangle", 0.35), note(659, 0.1, 0.14, "triangle", 0.3), note(784, 0.2, 0.14, "triangle", 0.3), note(1047, 0.3, 0.3, "triangle", 0.3)] },
  kick: { tones: [{ f: [180, 60], at: 0, dur: 0.15, gain: 0.8 }], noise: [{ at: 0, dur: 0.05, f: [1200], gain: 0.4 }] },
  whistle: { tones: [{ f: [2700, 2500], at: 0, dur: 0.22, type: "square", gain: 0.12 }, { f: [2800, 2600], at: 0.3, dur: 0.3, type: "square", gain: 0.12 }], noise: [{ at: 0, dur: 0.5, f: [3500], gain: 0.08 }] },
  goal: { tones: [note(523, 0, 0.1, "triangle", 0.4), note(659, 0.09, 0.1, "triangle", 0.4), note(784, 0.18, 0.1, "triangle", 0.4), note(1047, 0.27, 0.35, "triangle", 0.45)], noise: [{ at: 0, dur: 0.6, f: [1800, 900], gain: 0.15 }] },
  cheer: { tones: [note(523, 0, 0.12, "triangle", 0.35), note(659, 0.12, 0.12, "triangle", 0.35), note(784, 0.24, 0.12, "triangle", 0.35), note(1047, 0.36, 0.12, "triangle", 0.35), note(784, 0.48, 0.1, "triangle", 0.3), note(1047, 0.58, 0.45, "triangle", 0.4)], noise: [{ at: 0, dur: 1, f: [1500, 2200], gain: 0.12 }] },
  // Pool: a tap and a short click; a duller knock off the cushion; a hollow drop and a rattle for a pot.
  cue: { tones: [{ f: [900, 500], at: 0, dur: 0.05, type: "square", gain: 0.18 }], noise: [{ at: 0, dur: 0.04, f: [3000, 1500], gain: 0.5 }] },
  click: { tones: [{ f: [2400, 1500], at: 0, dur: 0.035, type: "triangle", gain: 0.35 }], noise: [{ at: 0, dur: 0.02, f: [4000], gain: 0.3 }] },
  cushion: { tones: [{ f: [210, 120], at: 0, dur: 0.07, gain: 0.45 }], noise: [{ at: 0, dur: 0.04, f: [700, 400], gain: 0.3 }] },
  pot: { tones: [{ f: [330, 110], at: 0, dur: 0.2, gain: 0.55 }, note(880, 0.16, 0.05, "triangle", 0.15)], noise: [{ at: 0.02, dur: 0.14, f: [1200, 500], gain: 0.25 }] },
  // A book leaf: a soft papery rustle, two short bursts of filtered noise with no tone, well under the quietest effect.
  pageTurn: { noise: [{ at: 0, dur: 0.07, f: [3200, 1800], gain: 0.3 }, { at: 0.06, dur: 0.11, f: [2200, 1200], gain: 0.2 }] },
  block: { tones: [note(520, 0, 0.05, "square", 0.25), note(390, 0.06, 0.06, "square", 0.2)], noise: [{ at: 0, dur: 0.03, f: [2500], gain: 0.3 }] },
  crash: {
    tones: [{ f: [220, 70], at: 0, dur: 0.4, gain: 0.5 }, note(330, 0.1, 0.05, "square", 0.2), note(280, 0.2, 0.05, "square", 0.2), note(410, 0.28, 0.05, "square", 0.18), note(250, 0.38, 0.06, "square", 0.15)],
    noise: [{ at: 0, dur: 0.5, f: [1400, 400], gain: 0.6 }],
  },
  focusStart: { tones: [note(523, 0, 0.12, "triangle"), note(659, 0.12, 0.12, "triangle"), note(784, 0.24, 0.25, "triangle")] },
  focusEnd: { tones: [note(784, 0, 0.18, "triangle"), note(659, 0.18, 0.18, "triangle"), note(523, 0.36, 0.4, "triangle")] },
  breakStart: { tones: [note(659, 0, 0.15, "sine"), note(988, 0.15, 0.35, "sine")] },
  breakEnd: { tones: [note(988, 0, 0.15, "sine"), note(659, 0.15, 0.35, "sine")] },
  chat: { tones: [note(1200, 0, 0.05, "sine", 0.4), note(1500, 0.06, 0.07, "sine", 0.3)] },
  join: { tones: [note(440, 0, 0.1, "triangle"), note(587, 0.1, 0.1, "triangle"), note(740, 0.2, 0.2, "triangle")] },
  leave: { tones: [note(740, 0, 0.1, "triangle"), note(587, 0.1, 0.1, "triangle"), note(440, 0.2, 0.25, "triangle")] },
  // Low and short: it repeats for as long as I walk.
  footsteps: { tones: [{ f: [170, 90], at: 0, dur: 0.05, gain: 0.22 }], noise: [{ at: 0, dur: 0.035, f: [650], gain: 0.19 }] },
  hop: { tones: [{ f: [320, 560], at: 0, dur: 0.07, type: "square", gain: 0.18 }] },
  bonk: { tones: [{ f: [220, 70], at: 0, dur: 0.18, type: "triangle", gain: 0.6 }], noise: [{ at: 0, dur: 0.06, f: [700], gain: 0.3 }] },
  pickup: { tones: [note(988, 0, 0.06, "square", 0.18), note(1319, 0.06, 0.12, "square", 0.18)] },
  // The splash that lands the line is its own sound, so the cast is only the swish.
  cast: { noise: [{ at: 0, dur: 0.25, f: [2600, 1200], gain: 0.8 }] },
  bite: { tones: [{ f: [300, 180], at: 0, dur: 0.09, gain: 0.7 }, note(988, 0.12, 0.1, "triangle", 0.5)], noise: [{ at: 0, dur: 0.12, f: [1400], gain: 0.4 }] },
  reel: { tones: [note(740, 0, 0.06, "triangle", 0.55), note(988, 0.06, 0.1, "triangle", 0.55)], noise: [{ at: 0, dur: 0.12, f: [1600, 2400], gain: 0.25 }] },
  slip: { tones: [{ f: [420, 240], at: 0, dur: 0.14, type: "triangle", gain: 0.55 }] },
  // The notes wait for the splash to pass.
  catch: { tones: [note(659, 0.12, 0.1, "triangle", 0.55), note(880, 0.22, 0.1, "triangle", 0.55), note(1319, 0.32, 0.25, "triangle", 0.5)] },
  splash: { noise: [{ at: 0, dur: 0.18, f: [900, 2800], gain: 0.85 }, { at: 0.1, dur: 0.14, f: [2400, 1500], gain: 0.4 }], tones: [{ f: [500, 1100], at: 0, dur: 0.1, gain: 0.3 }] },
  plant: { tones: [{ f: [200, 110], at: 0, dur: 0.1, gain: 0.55 }, { f: [260, 150], at: 0.13, dur: 0.08, gain: 0.35 }], noise: [{ at: 0, dur: 0.16, f: [600, 350], gain: 0.3 }] },
  water: { noise: [{ at: 0, dur: 0.45, f: [3200, 2200], gain: 0.2 }], tones: [{ f: [700, 1100], at: 0.08, dur: 0.06, gain: 0.2 }, { f: [850, 1300], at: 0.22, dur: 0.06, gain: 0.2 }, { f: [650, 1000], at: 0.36, dur: 0.07, gain: 0.18 }] },
  harvest: { noise: [{ at: 0, dur: 0.14, f: [1100, 2600], gain: 0.3 }], tones: [note(523, 0.1, 0.08, "triangle", 0.35), note(784, 0.18, 0.16, "triangle", 0.35)] },
  drop: { tones: [{ f: [520, 160], at: 0, dur: 0.12, gain: 0.5 }, { f: [300, 600], at: 0.13, dur: 0.06, gain: 0.2 }], noise: [{ at: 0.02, dur: 0.12, f: [900], gain: 0.2 }] },
  stir: { noise: [{ at: 0, dur: 0.3, f: [500, 1100], gain: 0.25 }, { at: 0.32, dur: 0.3, f: [1100, 500], gain: 0.25 }], tones: [{ f: [240, 320], at: 0.1, dur: 0.07, gain: 0.15 }, { f: [280, 380], at: 0.45, dur: 0.07, gain: 0.15 }] },
  ready: { tones: [note(1047, 0, 0.1, "triangle", 0.3), note(1319, 0.12, 0.1, "triangle", 0.3), note(1568, 0.24, 0.35, "sine", 0.35)] },
  hen: { tones: [{ f: [620, 480], at: 0, dur: 0.05, type: "triangle", gain: 0.22 }, { f: [640, 500], at: 0.09, dur: 0.05, type: "triangle", gain: 0.22 }, { f: [600, 470], at: 0.2, dur: 0.07, type: "triangle", gain: 0.2 }] },
  cow: { tones: [{ f: [160, 190], at: 0, dur: 0.12, type: "triangle", gain: 0.35 }, { f: [190, 150], at: 0.12, dur: 0.16, type: "triangle", gain: 0.3 }, { f: [320, 380], at: 0, dur: 0.12, gain: 0.1 }, { f: [380, 300], at: 0.12, dur: 0.16, gain: 0.1 }] },
  sheep: { tones: [{ f: [420, 480], at: 0, dur: 0.08, type: "triangle", gain: 0.2 }, { f: [480, 400], at: 0.08, dur: 0.08, type: "triangle", gain: 0.2 }, { f: [400, 470], at: 0.16, dur: 0.08, type: "triangle", gain: 0.2 }, { f: [470, 380], at: 0.24, dur: 0.1, type: "triangle", gain: 0.18 }], noise: [{ at: 0, dur: 0.34, f: [1000], gain: 0.05 }] },
  ball: { tones: [{ f: [320, 190], at: 0, dur: 0.07, gain: 0.3 }, { f: [380, 240], at: 0.14, dur: 0.05, gain: 0.2 }] },
  // Quick pecks, slow chewing, nibbling.
  henEat: { tones: [0, 0.07, 0.17, 0.24, 0.5, 0.57, 0.67, 0.9, 0.97, 1.07].map((at) => ({ f: [1100, 700], at, dur: 0.025, type: "triangle", gain: 0.34 })), noise: [0, 0.07, 0.17, 0.24, 0.5, 0.57, 0.67, 0.9, 0.97, 1.07].map((at) => ({ at, dur: 0.02, f: [2600], gain: 0.2 })) },
  cowEat: { noise: [0, 0.32, 0.64, 0.96, 1.28].map((at) => ({ at, dur: 0.16, f: [700, 380], gain: 0.55 })), tones: [0, 0.32, 0.64, 0.96, 1.28].map((at) => ({ f: [130, 95], at, dur: 0.12, gain: 0.25 })) },
  sheepEat: { noise: [0, 0.11, 0.22, 0.33, 0.44, 0.66, 0.77, 0.88, 0.99, 1.1, 1.21].map((at) => ({ at, dur: 0.045, f: [1500, 900], gain: 0.52 })), tones: [0, 0.11, 0.22, 0.33, 0.44, 0.66, 0.77, 0.88, 0.99, 1.1, 1.21].map((at) => ({ f: [460, 300], at, dur: 0.035, type: "triangle", gain: 0.23 })) },
  egg: { tones: [note(880, 0.02, 0.08, "triangle", 0.25), note(1175, 0.1, 0.14, "sine", 0.25)], noise: [{ at: 0, dur: 0.04, f: [2000], gain: 0.12 }] },
  milk: { tones: [{ f: [500, 350], at: 0, dur: 0.06, gain: 0.2 }, { f: [520, 360], at: 0.1, dur: 0.06, gain: 0.2 }, note(784, 0.2, 0.15, "triangle", 0.25)], noise: [0, 0.1].map((at) => ({ at, dur: 0.05, f: [1800, 1200] as [number, number], gain: 0.12 })) },
  wool: { noise: [0, 0.08].map((at) => ({ at, dur: 0.05, f: [3000, 4500] as [number, number], gain: 0.22 })), tones: [note(659, 0.18, 0.14, "triangle", 0.2)] },
  // Only the preview button: the calls themselves are the species' own.
  farmCalls: { tones: [{ f: [560, 440], at: 0, dur: 0.06, type: "triangle", gain: 0.2 }, { f: [200, 170], at: 0.12, dur: 0.2, type: "triangle", gain: 0.25 }] },
  find: { tones: [note(784, 0, 0.09, "triangle", 0.3), note(1175, 0.09, 0.09, "triangle", 0.3), note(1568, 0.18, 0.09, "triangle", 0.3), note(2093, 0.27, 0.3, "sine", 0.25)] },
  revive: { tones: [note(392, 0, 0.1, "triangle"), note(523, 0.09, 0.1, "triangle"), note(659, 0.18, 0.1, "triangle"), note(784, 0.27, 0.25, "triangle")] },
  // The tome's secret, as long as each show (22 to 28 s). Each keeps its first bars as they were and goes on in the same style.
  // A mellow four-chord loop with a soft beat; then a bridge while the beams sweep, and a second verse with a tune over it.
  partyLofi: {
    tones: often(4, (i) => [[220, 262, 330, 392], [294, 349, 440, 523], [196, 247, 294, 349], [262, 330, 392, 494]][i].map((f) => note(f, 1.2 + i * 2.4, 2.2, "triangle", 0.1))).flat()
      .concat(often(16, (i): Tone => ({ f: [110, 50], at: 1.2 + i * 0.6, dur: 0.12, gain: 0.3 })))
      .concat(
        // The bridge (10.8 to 15.6), the second verse (to 22.8) and its last chord ringing out.
        often(2, (i) => [[175, 220, 262, 330], [165, 208, 247, 294]][i].map((f) => note(f, 10.8 + i * 2.4, 2.4, "triangle", 0.1))).flat(),
        often(3, (i) => [[294, 349, 440, 523], [196, 247, 294, 349], [262, 330, 392, 494]][i].map((f) => note(f, 15.6 + i * 2.4, i === 2 ? 3.6 : 2.4, "triangle", 0.1))).flat(),
        often(20, (i): Tone => ({ f: [110, 50], at: 10.8 + i * 0.6, dur: 0.12, gain: 0.3 })),
        tune([[659, 1], [587, 0.5], [523, 0.5], [587, 1], [0, 1], [523, 1], [494, 1], [440, 2]], 0.6, "sine", 0.13, 10.8),
        tune([[880, 1], [784, 0.5], [659, 0.5], [784, 1], [659, 1], [587, 1], [523, 1], [587, 1], [659, 2], [523, 2]], 0.6, "sine", 0.13, 15.6),
        [note(1047, 22.8, 1.0, "sine", 0.1)],
      ),
    noise: [...often(16, (i): Noise => ({ at: 1.5 + i * 0.6, dur: 0.05, f: [5000], gain: 0.12 })), ...often(20, (i): Noise => ({ at: 11.1 + i * 0.6, dur: 0.05, f: [5000], gain: 0.12 }))],
  },
  // The fire drill's two-tone alarm, then a satisfied little tune. After it, a march as they come back, a sting when he notices,
  // a nervous climb while he looks along them and shouts, a wail for the last line, the door, and a jingle.
  partyOffice: {
    tones: [
      ...often(8, (i) => note(i % 2 ? 620 : 830, 1.6 + i * 0.5, 0.42, "square", 0.09)),
      ...tune([[392, 1], [330, 1], [262, 2]], 0.3, "triangle", 0.25, 8),
      ...often(10, (i) => note([196, 196, 233, 196, 175][i % 5], 10.4 + i * 0.5, 0.3, "square", 0.07)),
      ...often(4, (i) => ({ f: [330, 520] as [number, number], at: 11.8 + i, dur: 0.2, type: "triangle" as const, gain: 0.14 })),
      note(196, 11.9, 0.3, "sawtooth", 0.18),
      note(147, 12.25, 0.6, "sawtooth", 0.18),
      ...often(16, (i) => note(i % 2 ? 554 : 523, 12.7 + i * 0.22, 0.2, "triangle", 0.1)),
      ...often(14, (i) => note(220 + i * 22, 16.4 + i * 0.45, 0.4, "square", 0.07)),
      { f: [880, 330], at: 23.7, dur: 1.2, type: "sawtooth", gain: 0.2 },
      ...tune([[392, 1], [330, 1], [262, 2]], 0.3, "triangle", 0.25, 26.2),
    ],
    noise: [{ at: 25.55, dur: 0.18, f: [250, 120], gain: 0.9 }],
  },
  // Jingle Bells; then "Dashing through the snow", and the chorus again with a harmony, ending on its last line.
  partyChristmas: {
    tones: [
      ...tune([[659, 1], [659, 1], [659, 2], [659, 1], [659, 1], [659, 2], [659, 1], [784, 1], [523, 1.5], [587, 0.5], [659, 4], [698, 1], [698, 1], [698, 1.5], [698, 0.5], [698, 1], [659, 1], [659, 1], [659, 0.5], [659, 0.5], [784, 1], [784, 1], [698, 1], [587, 1], [523, 4]], 0.28, "triangle", 0.3, 0.6),
      ...tune([[392, 1], [330, 0.5], [294, 0.5], [262, 0.5], [392, 1.5], [392, 0.5], [392, 0.5], [330, 0.5], [294, 0.5], [262, 1], [220, 1], [220, 1], [349, 0.5], [330, 0.5], [294, 0.5], [247, 1.5], [392, 0.5], [392, 0.5], [392, 0.5], [349, 0.5], [294, 0.5], [330, 0.5], [262, 1]], 0.28, "sine", 0.3, 9.9),
      ...tune([[659, 1], [659, 1], [659, 2], [659, 1], [659, 1], [659, 2], [659, 1], [784, 1], [523, 1.5], [587, 0.5], [659, 4], [784, 1], [784, 1], [698, 1], [587, 1], [523, 4]], 0.28, "triangle", 0.3, 14.6).slice(0, 11),
      ...tune([[659, 1], [659, 1], [659, 2], [659, 1], [659, 1], [659, 2], [659, 1], [784, 1], [523, 1.5], [587, 0.5], [659, 4]], 0.28, "sine", 0.16, 14.6).map((n) => ({ ...n, f: [Math.round(n.f[0] * 1.26)] as [number] })),
      ...tune([[784, 1], [784, 1], [698, 1], [587, 1], [523, 4]], 0.28, "triangle", 0.3, 19.1),
    ],
    noise: often(36, (i) => ({ at: 0.6 + i * 0.56, dur: 0.05, f: [7000], gain: 0.15 })),
  },
  // The wave in, a steel drum's few bars, then the same in a new key, a bridge while the sea draws back and the big wave comes, and a last verse; the wave out and a slow ending.
  partyBeach: {
    tones: [
      ...tune([[523, 1], [659, 1], [784, 1], [659, 0.5], [880, 1.5], [784, 1], [0, 1], [698, 1], [587, 1], [659, 1], [523, 0.5], [784, 1.5], [523, 2]], 0.3, "triangle", 0.28, 3),
      ...tune([[698, 1], [880, 1], [1047, 1], [880, 0.5], [1175, 1.5], [1047, 1], [0, 1], [932, 1], [784, 1], [880, 1], [698, 0.5], [1047, 1.5], [698, 2]], 0.3, "triangle", 0.26, 7.5),
      ...tune([[440, 2], [523, 1], [587, 1], [659, 2], [587, 1], [523, 1], [494, 2], [440, 2]], 0.3, "sine", 0.24, 12.2),
      ...tune([[523, 1], [659, 1], [784, 1], [659, 0.5], [880, 1.5], [784, 1], [0, 1], [698, 1], [587, 1], [659, 1], [523, 0.5], [784, 1.5], [523, 2]], 0.3, "triangle", 0.28, 16.2),
      ...tune([[523, 2], [392, 2], [330, 2], [262, 4]], 0.3, "sine", 0.2, 20.6),
    ],
    noise: [{ at: 0.3, dur: 2.8, f: [500, 1800], gain: 0.5 }, { at: 12.4, dur: 2.2, f: [1500, 400], gain: 0.4 }, { at: 14.4, dur: 3.2, f: [400, 2200], gain: 0.55 }, { at: 20, dur: 2.5, f: [1500, 400], gain: 0.4 }, ...often(18, (i): Noise => ({ at: 3.3 + i * 0.9, dur: 0.04, f: [6500], gain: 0.07 }))],
  },
  // A slow tune over soft chords; each firework (`SHELL_TIMES`) whistles up for a second, then booms and crackles.
  partyRooftop: {
    tones: [
      ...often(8, (i) => [[262, 330, 392], [220, 262, 330], [175, 220, 262], [196, 247, 294]][i % 4].map((f) => note(f, 1 + i * 2.6, 2.5, "triangle", 0.09))).flat(),
      ...tune([[659, 1], [784, 1], [523, 2], [659, 1], [587, 1], [523, 2], [440, 1], [523, 1], [698, 2], [659, 1], [587, 1], [494, 2]], 0.65, "sine", 0.15, 1),
      ...tune([[659, 1], [784, 1], [1047, 2], [988, 1], [784, 1], [659, 2], [698, 1], [880, 1], [1047, 2], [988, 1], [880, 1], [784, 2]], 0.65, "sine", 0.15, 11.4),
      ...often(SHELL_TIMES.length, (i): Tone => ({ f: [500, 1500], at: SHELL_TIMES[i] - 1, dur: 0.9, gain: 0.06 })),
      // Softer in the finale, where they come on top of one another; the last is the deepest.
      ...often(SHELL_TIMES.length, (i): Tone => ({ f: [120, 40], at: SHELL_TIMES[i], dur: 0.4, gain: SHELL_TIMES[i] < 17 ? 0.45 : 0.28 })),
      { f: [90, 28], at: 21.4, dur: 1.6, gain: 0.5 },
      ...[262, 330, 392, 523].map((f) => note(f, 21.8, 3.6, "triangle", 0.1)),
    ],
    noise: [
      ...often(SHELL_TIMES.length, (i): Noise[] => [{ at: SHELL_TIMES[i], dur: 0.5, f: [900, 200], gain: 0.4 }, ...often(4, (j): Noise => ({ at: SHELL_TIMES[i] + 0.45 + j * 0.13, dur: 0.04, f: [5200], gain: 0.1 }))]).flat(),
      // The gold willow crackles as it falls.
      { at: 21.4, dur: 1.4, f: [700, 120], gain: 0.5 },
      ...often(22, (i): Noise => ({ at: 22 + i * 0.12, dur: 0.04, f: [i % 2 ? 5200 : 6400], gain: 0.13 - i * 0.004 })),
    ],
  },
};

function load(): SoundSettings {
  const d = defaultSettings();
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!s || typeof s !== "object") return d;
    const rawGV = s.groupVolumes && typeof s.groupVolumes === "object" ? s.groupVolumes : {};
    const groupVolumes = Object.fromEntries(
      groups.filter((g) => typeof rawGV[g] === "number").map((g) => [g, Math.max(0, Math.min(1, rawGV[g]))]),
    ) as Partial<Record<SoundGroup, number>>;
    return {
      volume: typeof s.volume === "number" ? Math.max(0, Math.min(1, s.volume)) : d.volume,
      groups: { ...d.groups, ...Object.fromEntries(groups.filter((g) => typeof s.groups?.[g] === "boolean").map((g) => [g, s.groups[g]])) },
      ...(Object.keys(groupVolumes).length ? { groupVolumes } : {}),
      off: Array.isArray(s.off) ? s.off.filter((x: unknown) => soundIds.includes(x as SoundId)) : [],
    };
  } catch {
    return d;
  }
}

let settings = load();
const listeners = new Set<() => void>();
let ctx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;

function context(): AudioContext | null {
  if (ctx) return ctx;
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext ?? (window as any).webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC() as AudioContext;
  } catch {
    return null;
  }
  return ctx;
}

/** Start (or resume) audio. Browsers only allow this from a user gesture. */
function unlock() {
  const c = context();
  if (c && c.state !== "running") void c.resume().catch(() => {});
  syncAmbience();
}
// Sign-in is a gesture, but a reload with a saved session has none: take the first touch or key.
for (const e of ["pointerdown", "keydown", "touchend"]) addEventListener(e, unlock, { passive: true });

function render(c: AudioContext, r: Recipe, volume: number, pan: number, pitch = 1) {
  const out = c.createGain();
  out.gain.value = volume;
  let tail: AudioNode = out;
  if (c.createStereoPanner) {
    const p = c.createStereoPanner();
    p.pan.value = pan;
    out.connect(p);
    tail = p;
  }
  tail.connect(c.destination);
  const t0 = c.currentTime + 0.01;
  const env = (g: GainNode, at: number, dur: number, peak: number) => {
    g.gain.setValueAtTime(0.0001, t0 + at);
    g.gain.exponentialRampToValueAtTime(peak, t0 + at + Math.min(0.01, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
  };
  for (const t of r.tones ?? []) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = t.type ?? "sine";
    o.frequency.setValueAtTime(t.f[0] * pitch, t0 + t.at);
    if (t.f[1]) o.frequency.exponentialRampToValueAtTime(t.f[1] * pitch, t0 + t.at + t.dur);
    env(g, t.at, t.dur, t.gain ?? 0.5);
    o.connect(g).connect(out);
    o.start(t0 + t.at);
    o.stop(t0 + t.at + t.dur + 0.02);
  }
  for (const n of r.noise ?? []) {
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 2;
    f.frequency.setValueAtTime(n.f[0], t0 + n.at);
    if (n.f[1]) f.frequency.exponentialRampToValueAtTime(n.f[1], t0 + n.at + n.dur);
    const g = c.createGain();
    env(g, n.at, n.dur, n.gain ?? 0.5);
    src.connect(f).connect(g).connect(out);
    src.start(t0 + n.at);
    src.stop(t0 + n.at + n.dur + 0.02);
  }
  return tail;
}

/** The tome's show under way. All its notes are set at the start, so stopping it is cutting its output off. */
let showOut: AudioNode | undefined;
const endShow = () => (showOut?.disconnect(), (showOut = undefined));

function playNow(sound: SoundId, volume: number, pan: number, pitch?: number) {
  const c = context();
  if (!c) return;
  if (c.state !== "running") void c.resume().catch(() => {});
  try {
    return render(c, recipes[sound], volume, pan, pitch);
  } catch {}
}

// Music: a plain audio element, made on first use, so nothing loads until a Focus starts.
// It is local, unsynced and keeps playing in a background tab.
import { tracks } from "./radio";
export { tracks };
const file = (name: string) => `${import.meta.env.BASE_URL}audio/${name}.ogg`;
let track = 0;
let focusing = false;
/** The Radio track I hear and when it was picked, or null off a Radio Break. */
let radio: { track: number; at?: number } | null = null;
/** The play/pause button: null until it is pressed, when the music looks after itself (see bedPlays). */
let wanted: boolean | null = null;
let musicEl: HTMLAudioElement | null = null;
/** How the music's track is getting on (see musicState). */
const music = { sounding: false, failed: false, blocked: false };
function heard(next: Partial<typeof music>) {
  const keys = Object.keys(next) as (keyof typeof music)[];
  if (keys.every((k) => music[k] === next[k])) return;
  Object.assign(music, next);
  listeners.forEach((l) => l());
}
/** Drops a track that failed to load, so that the next bed() asks for it again. */
function forgetFailure() {
  if (!music.failed) return;
  music.failed = false;
  musicEl!.removeAttribute("src");
  musicEl!.load();
}
function newMusic() {
  const el = new Audio();
  el.preload = "none";
  el.addEventListener("ended", () => sounds.nextTrack());
  // A new source drops the old one's queued events; the checks here catch any that are late anyway.
  el.addEventListener("play", () => heard({ blocked: false }));
  el.addEventListener("playing", () => !el.paused && el.readyState >= 3 && heard({ sounding: true, failed: false, blocked: false }));
  const dry = () => el.readyState < 3 && heard({ sounding: false });
  el.addEventListener("waiting", dry);
  el.addEventListener("stalled", dry);
  el.addEventListener("pause", () => el.paused && heard({ sounding: false }));
  el.addEventListener("error", () => el.error && heard({ sounding: false, failed: true }));
  return el;
}
/** Skips to where the others on my Radio Break are, starting or after a pause. */
function joinRadio() {
  if (musicEl && radio?.at && isFinite(musicEl.duration)) musicEl.currentTime = ((now() - radio.at) / 1000) % musicEl.duration;
}

let inRitual = false;

function ritualAudio(elapsed: number) {
  const c = context();
  if (!c) return () => {};
  const start = performance.now() - elapsed;
  const sources: AudioBufferSourceNode[] = [];
  const musicGain = c.createGain(), effectGain = c.createGain();
  const adjust = () => {
    musicGain.gain.value = settings.groups.music && wanted !== false ? groupVolume(settings, "music") * .72 : 0;
    effectGain.gain.value = settings.groups.effects ? groupVolume(settings, "effects") : 0;
  };
  adjust();
  listeners.add(adjust);
  musicGain.connect(c.destination);
  effectGain.connect(c.destination);
  inRitual = true;
  bed();
  syncAmbience();
  const abort = new AbortController();
  async function playClip(name: string, gain: GainNode) {
    if (!ctx) return;
    const response = await fetch(file(name), { signal: abort.signal });
    const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
    if (ctx.state === "suspended") await ctx.resume();
    const offset = (performance.now() - start) / 1000;
    if (abort.signal.aborted || offset >= buffer.duration) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    sources.push(source);
    source.start(0, offset);
  }
  for (const [name, gain] of [["incursion", musicGain], ["incursion-fx", effectGain]] as const) {
    void playClip(name, gain).catch(e => {
      if (!abort.signal.aborted) console.warn("Incursion audio unavailable", e);
    });
  }
  return () => {
    if (abort.signal.aborted) return;
    abort.abort();
    listeners.delete(adjust);
    sources.forEach(source => source.stop());
    musicGain.disconnect();
    effectGain.disconnect();
    inRitual = false;
    bed();
    syncAmbience();
  };
}

function bed() {
  if (inRitual) {
    musicEl?.pause();
    return;
  }
  if (musicPlays(settings, focusing, !!radio, wanted)) {
    musicEl ??= newMusic();
    const src = new URL(file(tracks[radio ? radio.track : track]), location.href).href;
    // The Radio loops its pick and joins it where the others are; my Focus music moves on.
    musicEl.loop = !!radio;
    if (musicEl.src !== src) {
      musicEl.src = src;
      music.sounding = music.failed = false;
      musicEl.addEventListener("loadedmetadata", joinRadio, { once: true });
    }
    musicEl.volume = groupVolume(settings, "music");
    // Refused before a gesture: the next tick retries. A failed load waits for a press.
    if (musicEl.paused && !music.failed) {
      joinRadio();
      void musicEl.play().catch((e) => {
        if (musicEl!.src !== src) return;
        if (e?.name === "NotAllowedError") heard({ blocked: true });
        else if (e?.name === "NotSupportedError") heard({ failed: true });
      });
    }
  } else {
    music.sounding = false;
    musicEl?.pause();
  }
}

/** The sound button was pressed off: no ambience, and no effects but my timer's. A Break starting turns it back on. */
let quiet = false;
let resting = false;
/** The scene whose ambience sounds: a Room theme, "garden" or "farm"; and the conditions there. */
let place: string | undefined;
let conditions: Env = { time: "day", weather: "clear", cooking: false, forenoon: false };

const ambienceOn = () => !quiet && !inRitual && settings.groups.ambience && groupVolume(settings, "ambience") > 0;

const player = ambiencePlayer({ context, url: file, volume: () => groupVolume(settings, "ambience") });
// The effects stop in a hidden tab; the beds play on.
addEventListener("visibilitychange", () => syncAmbience());

/** The fade in and out of one visit's sound, in seconds. */
const CLIP_FADE_IN = 0.2;
const CLIP_FADE_OUT = 0.5;

function syncAmbience() {
  if (!ambienceOn()) player.mute();
  else player.play(place, conditions);
}

/** One visit's sound (a pigeon, a plane), under the Ambience switch and the sound button. Returns how to cut it short. */
function ambientClip(name: string) {
  const c = context();
  if (!c || c.state !== "running" || !ambienceOn() || document.hidden) return;
  // Each visit is a little different: level, pitch and side.
  const { volume, rate, pan } = ambientVariation(Math.random);
  const level = () => groupVolume(settings, "ambience") * volume;
  const abort = new AbortController();
  const gain = c.createGain();
  gain.gain.value = 0;
  let tail: AudioNode = gain;
  if (c.createStereoPanner) {
    const p = c.createStereoPanner();
    p.pan.value = pan;
    gain.connect(p);
    tail = p;
  }
  tail.connect(c.destination);
  let source: AudioBufferSourceNode | undefined;
  let over = false;
  const release = () => {
    listeners.delete(adjust);
    document.removeEventListener("visibilitychange", stop);
    tail.disconnect();
    gain.disconnect();
  };
  // Fades the clip out over `fade` seconds and stops it. Before it has started, it just goes.
  const end = (fade: number) => {
    if (over) return;
    over = true;
    abort.abort();
    if (!source) return release();
    const t = c.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + fade);
    source.stop(t + fade);
  };
  const stop = () => end(CLIP_FADE_OUT);
  // The Ambience switch mutes at once.
  const adjust = () => {
    if (!ambienceOn()) end(0);
    else gain.gain.setTargetAtTime(level(), c.currentTime, 0.05);
  };
  listeners.add(adjust);
  document.addEventListener("visibilitychange", stop);
  void fetch(file(name), { signal: abort.signal })
    .then(r => r.arrayBuffer()).then(bytes => c.decodeAudioData(bytes))
    .then(buffer => {
      if (over) return;
      source = c.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      source.connect(gain);
      source.onended = release;
      gain.gain.setValueAtTime(0, c.currentTime);
      gain.gain.linearRampToValueAtTime(level(), c.currentTime + CLIP_FADE_IN);
      source.start();
    }).catch(e => {
      if (!over) console.warn("Ambience unavailable", e);
      end(0);
    });
  return stop;
}

let activeJamUrl: string | null = null;
let savedBeforeJam: { settings: SoundSettings; quiet: boolean } | null = null;

export const sounds = {
  ritualAudio,
  ambientClip,
  /** The tome's show is over early: a Focus began, or its Room is no longer on screen. */
  endShow,
  /** Tell the audio which scene I see and its conditions; called every tick. */
  ambience(next?: string, env: Env = conditions) {
    if (next === place && JSON.stringify(env) === JSON.stringify(conditions)) return;
    place = next;
    conditions = env;
    syncAmbience();
  },
  unlock,
  /** Whether the sound button shows on: ambience, or outside a Focus effects, can be heard. */
  soundOn: () => !quiet && ((settings.groups.ambience && groupVolume(settings, "ambience") > 0) || (!focusing && settings.groups.effects && groupVolume(settings, "effects") > 0)),
  /** The sound button. Turning on also turns up whatever kept it silent. */
  toggleSound() {
    const on = !sounds.soundOn();
    quiet = !on;
    if (quiet) endShow();
    if (on && !sounds.soundOn()) {
      const def = defaultSettings().volume;
      return sounds.set({
        ...settings,
        volume: settings.volume || def,
        groupVolumes: {
          ...settings.groupVolumes,
          ambience: groupVolume(settings, "ambience") || def,
          effects: groupVolume(settings, "effects") || def,
        },
        groups: { ...settings.groups, ambience: true, effects: settings.groups.effects || !focusing },
      });
    }
    syncAmbience();
    listeners.forEach((l) => l());
  },
  activeJam: () => activeJamUrl,
  /** Subscribe to a Spotify Jam: save current audio settings once and mute all game audio. */
  enterJam(url: string) {
    if (!savedBeforeJam) savedBeforeJam = { settings: { ...settings, groups: { ...settings.groups }, ...(settings.groupVolumes ? { groupVolumes: { ...settings.groupVolumes } } : {}) }, quiet };
    activeJamUrl = url;
    quiet = true;
    endShow();
    settings = { ...settings, groups: { effects: false, music: false, ambience: false } };
    syncAmbience();
    bed();
    listeners.forEach((l) => l());
  },
  /** Leave the current Spotify Jam and restore the audio settings saved before entering. */
  leaveJam() {
    if (!activeJamUrl) return;
    activeJamUrl = null;
    if (savedBeforeJam) {
      settings = savedBeforeJam.settings;
      quiet = savedBeforeJam.quiet;
      savedBeforeJam = null;
    }
    syncAmbience();
    bed();
    listeners.forEach((l) => l());
  },
  /** Tell the audio whether I am on a Break; called every tick. */
  rest(on: boolean) {
    const started = on && !resting;
    resting = on;
    if (!started || !quiet) return;
    quiet = false;
    syncAmbience();
    listeners.forEach((l) => l());
  },
  /** Tell the audio whether I am in a Focus; called every tick. */
  focus(on: boolean) {
    // Each Focus start or end lets the music look after itself again, whatever was pressed before.
    if (on !== focusing) wanted = null;
    focusing = on;
    bed();
  },
  /** Tell the audio what my Radio plays (see radioFor); called every tick. */
  radio(next: { track: number; at?: number } | null) {
    radio = next;
    bed();
  },
  nextTrack() {
    track = (track + 1) % tracks.length;
    bed();
    listeners.forEach((l) => l());
  },
  trackName: () => tracks[track],
  /** The music track that plays, or would: the Radio's on a Radio Break, else my own. */
  track: () => radio?.track ?? track,
  playing: () => musicPlays(settings, focusing, !!radio, wanted),
  state: () => musicState(sounds.playing(), music),
  /** The play button. Turns up whatever kept the music silent. Works at any time, for this device only. */
  play(next = track) {
    wanted = true;
    // Turning the volume up from nothing for the music mustn't bring the other sounds with it.
    if (settings.volume <= 0) quiet = true;
    track = next;
    music.blocked = false;
    forgetFailure();
    if (!settings.groups.music || groupVolume(settings, "music") <= 0) {
      const def = defaultSettings().volume;
      return sounds.set({
        ...settings,
        volume: settings.volume || def,
        groupVolumes: { ...settings.groupVolumes, music: groupVolume(settings, "music") || def },
        groups: { ...settings.groups, music: true },
      });
    }
    bed();
    listeners.forEach((l) => l());
  },
  /** The pause button: the music stays off until play. */
  pause() {
    wanted = false;
    bed();
    listeners.forEach((l) => l());
  },
  /** The Room has closed: everything stops, and the next one starts afresh. */
  stop() {
    endShow();
    player.mute();
    sounds.ambience();
    if (activeJamUrl) {
      activeJamUrl = null;
      if (savedBeforeJam) {
        settings = savedBeforeJam.settings;
        savedBeforeJam = null;
      }
    }
    wanted = radio = null;
    focusing = quiet = resting = false;
    music.blocked = false;
    forgetFailure();
    bed();
  },
  settings: () => settings,
  /** Change settings and keep them on this device. */
  set(next: SoundSettings) {
    if (activeJamUrl && savedBeforeJam) {
      savedBeforeJam.settings = next;
      settings = { ...next, groups: { effects: false, music: false, ambience: false } };
    } else {
      settings = next;
    }
    syncAmbience();
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
    listeners.forEach((l) => l());
    bed();
  },
  onChange(fn: () => void) {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  },
  /** An event in the Room: the policy decides whether it is heard. */
  event(e: SoundEvent) {
    const p = soundPolicy(e, settings, quiet);
    if (!p.play) return;
    const out = playNow(e.as ?? e.sound, p.volume, p.pan, e.pitch);
    if (e.sound.startsWith("party")) (endShow(), (showOut = out));
  },
  /** The preview button: plays at the effects volume whatever the toggles say. */
  preview(sound: SoundId) {
    playNow(sound, Math.max(0.05, groupVolume(settings, "effects")), 0);
  },
};
