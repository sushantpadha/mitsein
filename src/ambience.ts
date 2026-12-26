// Plays a scene's ambience (#111): looping beds and now-and-then effects, on WebAudio. ambience-schedule.ts decides when.
import { bedLevels, nextEffect, played, type Due, type Env, type Layer } from "./ambience-schedule";
import { TUNING } from "./content/ambience";

const TICK_MS = 500;
/** How long a failed bed waits before it is fetched again, in seconds of the scene. */
const RETRY = 30;

interface Options {
  context(): AudioContext | null;
  url(file: string): string;
  /** The Ambience volume. */
  volume(): number;
  random?: () => number;
}

export function ambiencePlayer({ context, url, volume, random = Math.random }: Options) {
  interface Run {
    name: string;
    env: Env;
    c: AudioContext;
    out: GainNode;
    /** Every source that may still be sounding. */
    nodes: Set<{ src: AudioBufferSourceNode; gain: GainNode; effect: boolean }>;
    beds: Map<Layer, { gain?: GainNode; retry: number }>;
    buffers: Map<string, Promise<AudioBuffer>>;
    /** Seconds this scene has sounded, and the context's time at the last tick. */
    t: number;
    last: number;
    free: number;
    due: Due;
    timer: ReturnType<typeof setInterval>;
  }
  let run: Run | undefined;
  /** Ended scenes still fading out, for mute to cut. */
  const fading = new Set<Run>();
  const hidden = () => typeof document !== "undefined" && document.hidden;

  function buffer(r: Run, file: string) {
    let b = r.buffers.get(file);
    if (!b) {
      b = fetch(url(file)).then((res) => res.arrayBuffer()).then((bytes) => r.c.decodeAudioData(bytes));
      r.buffers.set(file, b);
      b.catch((e) => {
        r.buffers.delete(file);
        console.warn("Ambience unavailable", e);
      });
    }
    return b;
  }

  function source(r: Run, b: AudioBuffer, effect: boolean, to: AudioNode) {
    const src = r.c.createBufferSource(), gain = r.c.createGain();
    src.buffer = b;
    src.connect(gain).connect(to);
    const node = { src, gain, effect };
    r.nodes.add(node);
    src.onended = () => {
      r.nodes.delete(node);
      if (!r.nodes.size) fading.delete(r);
    };
    return node;
  }

  function loop(r: Run, layer: Layer) {
    const bed = { retry: Infinity } as { gain?: GainNode; retry: number };
    r.beds.set(layer, bed);
    buffer(r, layer.file).then((b) => {
      if (run !== r) return;
      const { src, gain } = source(r, b, false, r.out);
      src.loop = true;
      gain.gain.value = 0;
      src.start();
      bed.gain = gain;
    }, () => (bed.retry = r.t + RETRY));
  }

  /** Plays it once and returns its length in seconds. */
  async function play(r: Run, effect: { file: string; volume: number; fade?: number }) {
    const b = await buffer(r, effect.file);
    if (run !== r || hidden()) return 0;
    const { level, rate, pan } = TUNING.variation;
    const between = ([lo, hi]: number[]) => lo + (hi - lo) * random();
    let to: AudioNode = r.out;
    if (r.c.createStereoPanner) {
      const side = r.c.createStereoPanner();
      side.pan.value = between([-pan, pan]);
      side.connect(r.out);
      to = side;
    }
    const { src, gain } = source(r, b, true, to);
    src.playbackRate.value = between(rate);
    const peak = effect.volume * between(level), t = r.c.currentTime;
    if (effect.fade) {
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(peak, t + effect.fade);
      gain.gain.setValueAtTime(peak, t + b.duration - effect.fade);
      gain.gain.linearRampToValueAtTime(0, t + b.duration);
    } else gain.gain.value = peak;
    src.start();
    return b.duration;
  }

  function tick(r: Run) {
    const now = r.c.currentTime;
    // Refused before a gesture: the scene's time starts once audio runs.
    if (r.c.state !== "running") return void (r.last = now);
    r.t += now - r.last;
    r.last = now;
    const scene = TUNING.scenes[r.name];
    for (const { layer, level } of bedLevels(scene, r.env, r.t)) {
      const bed = r.beds.get(layer);
      if (level > 0 && (!bed || r.t >= bed.retry)) loop(r, layer);
      bed?.gain?.gain.setTargetAtTime(level, now, 1.5);
    }
    // The effects stop in a hidden tab; the beds play on.
    if (hidden()) return;
    const n = nextEffect(scene, r.env, r.due, r.t, r.free, random);
    r.due = n.due;
    if (!n.effect || r.t < n.at!) return;
    r.due = played(r.due, n.effect, r.env, r.t, random);
    r.free = Infinity;
    const free = (seconds: number) => (r.free = r.t + seconds + scene.minGap);
    play(r, n.effect).then(free, () => free(0));
  }

  /** Ends the scene. With `fade`, over a second; without, at once. */
  function end(fade: boolean) {
    const r = run;
    if (!r) return;
    run = undefined;
    clearInterval(r.timer);
    for (const { src, gain } of r.nodes) {
      if (fade) gain.gain.setTargetAtTime(0, r.c.currentTime, 0.2);
      src.stop(r.c.currentTime + (fade ? 1 : 0));
    }
    if (!fade) r.out.disconnect();
    else if (r.nodes.size) fading.add(r);
  }

  return {
    /** Sounds the scene `name` under `env`; a name with no ambience fades to quiet. Call again when either, or the volume, changes. */
    play(name: string | undefined, env: Env) {
      if (run && run.name !== name) end(true);
      if (!name || !TUNING.scenes[name]) return;
      if (!run) {
        const c = context();
        if (!c) return;
        const out = c.createGain();
        out.connect(c.destination);
        const r: Run = { name, env, c, out, nodes: new Set(), beds: new Map(), buffers: new Map(), t: 0, last: c.currentTime, free: 0, due: {}, timer: setInterval(() => tick(r), TICK_MS) };
        run = r;
        run.out.gain.value = volume();
        return tick(run);
      }
      run.out.gain.value = volume();
      // New conditions start each effect's wait afresh.
      const changed = JSON.stringify(env) !== JSON.stringify(run.env);
      run.env = env;
      if (changed) run.due = {};
      if (hidden()) {
        run.due = {};
        for (const { src, gain, effect } of run.nodes) {
          if (!effect) continue;
          gain.gain.setTargetAtTime(0, run.c.currentTime, 0.1);
          src.stop(run.c.currentTime + 0.5);
        }
      }
      if (changed) tick(run);
    },
    /** Silence at once: the Ambience switch, the sound button, the ritual and a closed Room. */
    mute() {
      end(false);
      for (const r of fading) r.out.disconnect();
      fading.clear();
    },
  };
}
