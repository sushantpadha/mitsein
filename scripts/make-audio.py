#!/usr/bin/env python3
"""Writes the original lofi tracks and ambient loops in public/audio (CC0, see CREDITS).
Needs numpy and ffmpeg. Seeded, so a rerun gives the same files."""
import subprocess, sys
from pathlib import Path
import numpy as np

SR = 32000
OUT = Path(__file__).resolve().parent.parent / "public" / "audio"
rng = np.random.default_rng(22)

def midi(n): return 440.0 * 2 ** ((n - 69) / 12)

def lp(x, a):  # one-pole low-pass, a in (0,1): smaller is darker
    y = np.empty_like(x); s = 0.0
    for i, v in enumerate(x):
        s += a * (v - s); y[i] = s
    return y

def lowpass_fast(x, hz):
    from numpy.fft import rfft, irfft, rfftfreq
    f = rfft(x); fr = rfftfreq(len(x), 1 / SR)
    f *= 1 / (1 + (fr / hz) ** 4)
    return irfft(f, len(x))

def bandpass(x, lo, hi):
    from numpy.fft import rfft, irfft, rfftfreq
    f = rfft(x); fr = rfftfreq(len(x), 1 / SR)
    f *= ((fr > lo) & (fr < hi)) * 1.0
    return irfft(f, len(x))

def loopify(x, fade=int(SR * 1.5)):
    """Cross-fade the tail into the head so the file loops without a click."""
    head, tail = x[:fade].copy(), x[-fade:].copy()
    w = np.linspace(0, 1, fade)
    y = x[:-fade].copy()
    y[:fade] = head * w + tail * (1 - w)
    return y

def norm(x, peak=0.8): return x / (np.max(np.abs(x)) + 1e-9) * peak

def save(name, x, kbps=48):
    raw = (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes()
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-c:a", "libvorbis", "-b:a", f"{kbps}k", str(OUT / f"{name}.ogg")], input=raw, check=True)

# ---- lofi tracks ----
def epiano(f, dur, vel=1.0):
    t = np.arange(int(SR * dur)) / SR
    y = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 6) + 0.1 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t * 9)
    env = np.minimum(1, t / 0.01) * np.exp(-t * 2.2)
    return y * env * vel

def kick(): 
    t = np.arange(int(SR * 0.3)) / SR
    return np.sin(2 * np.pi * (45 + 90 * np.exp(-t * 30)) * t) * np.exp(-t * 11)

def hat(): 
    t = np.arange(int(SR * 0.08)) / SR
    return bandpass(rng.standard_normal(len(t)), 5000, 12000) * np.exp(-t * 60) * 0.5

def snare():
    t = np.arange(int(SR * 0.2)) / SR
    return (bandpass(rng.standard_normal(len(t)), 1200, 6000) * 0.6 + np.sin(2 * np.pi * 190 * t) * 0.3) * np.exp(-t * 20)

def bass(f, dur):
    t = np.arange(int(SR * dur)) / SR
    return np.sin(2 * np.pi * f * t) * np.minimum(1, t / 0.01) * np.exp(-t * 3)

def add(buf, snd, at):
    i = int(at * SR); n = min(len(snd), len(buf) - i)
    if n > 0: buf[i:i + n] += snd[:n]

def track(name, bpm, prog, melody_scale, swing=0.0, seed=0):
    r = np.random.default_rng(seed)
    beat = 60 / bpm; bar = 4 * beat; n = len(prog) * 2  # play the progression twice
    buf = np.zeros(int(SR * (bar * n + 2)))
    for b in range(n):
        root, chord = prog[b % len(prog)]
        t0 = b * bar
        for k, semi in enumerate(chord):  # rolled chord
            add(buf, epiano(midi(root + semi), bar * 0.95, 0.22), t0 + k * 0.03)
        add(buf, bass(midi(root - 12), beat * 1.6), t0)
        add(buf, bass(midi(root - 12), beat * 1.2), t0 + 2.5 * beat)
        add(buf, kick() * 0.9, t0); add(buf, kick() * 0.7, t0 + 2.5 * beat)
        add(buf, snare() * 0.5, t0 + beat); add(buf, snare() * 0.5, t0 + 3 * beat)
        for h in range(8):
            add(buf, hat() * (0.5 if h % 2 else 0.8) * r.uniform(0.7, 1), t0 + h * beat / 2 + (swing * beat / 2 if h % 2 else 0))
        if b % 2 == 1 or b >= len(prog):  # sparse melody
            for _ in range(3):
                step = r.integers(0, 8)
                add(buf, epiano(midi(root + 12 + r.choice(melody_scale)), beat * 1.5, 0.16), t0 + step * beat / 2)
    buf = lowpass_fast(buf, 3800)
    # vinyl hiss and a soft fade at both ends
    buf += lowpass_fast(r.standard_normal(len(buf)), 6000) * 0.004
    buf = buf[: int(SR * bar * n)]
    fade = int(SR * 2); w = np.linspace(0, 1, fade)
    buf[:fade] *= w; buf[-fade:] *= w[::-1]
    save(name, norm(buf, 0.7))

MINOR = [0, 3, 5, 7, 10]; MAJ = [0, 2, 4, 7, 9]
track("lofi-1-late-tea", 72, [(57, [0, 3, 7, 10]), (53, [0, 4, 7, 11]), (50, [0, 3, 7, 10]), (55, [0, 4, 7, 10])], MINOR, 0.25, 1)
track("lofi-2-window-seat", 68, [(60, [0, 4, 7, 11]), (57, [0, 3, 7, 10]), (62, [0, 3, 7, 10]), (55, [0, 4, 7, 10])], MAJ, 0.3, 2)
track("lofi-3-slow-lamp", 64, [(52, [0, 3, 7, 10]), (57, [0, 3, 7, 10]), (48, [0, 4, 7, 11]), (55, [0, 4, 7, 10])], MINOR, 0.2, 3)
track("lofi-4-paper-planes", 78, [(55, [0, 4, 7, 11]), (52, [0, 3, 7, 10]), (57, [0, 4, 7, 11]), (50, [0, 4, 7, 10])], MAJ, 0.28, 4)
track("lofi-5-last-train", 70, [(50, [0, 3, 7, 10]), (46, [0, 4, 7, 11]), (55, [0, 3, 7, 10]), (53, [0, 4, 7, 10])], MINOR, 0.22, 5)

# ---- ambient loops (24 s each) ----
L = SR * 24
def white(n=L): return rng.standard_normal(n)

def rain():
    x = bandpass(white(), 800, 9000) * 0.5 + bandpass(white(), 3000, 12000) * 0.3
    for _ in range(260):  # drops
        i = rng.integers(0, L - 800); d = bandpass(white(600), 2000, 10000) * np.exp(-np.arange(600) / 90)
        x[i:i + 600] += d * rng.uniform(0.3, 1.2)
    return x

def cafe():
    mur = bandpass(white(), 200, 1200)
    mod = lowpass_fast(white(), 3); mod = 0.5 + 0.5 * mod / (np.max(np.abs(mod)) + 1e-9)
    x = mur * mod
    for _ in range(14):  # cup clinks
        i = rng.integers(0, L - 4000); t = np.arange(4000) / SR; f = rng.uniform(2200, 3600)
        x[i:i + 4000] += np.sin(2 * np.pi * f * t) * np.exp(-t * 40) * rng.uniform(0.2, 0.5) * np.max(np.abs(x))
    return x

def fire():
    x = lowpass_fast(np.cumsum(white()) / 400, 400) * 0.0
    x = lowpass_fast(white(), 500) * 0.8
    for _ in range(190):  # crackles
        i = rng.integers(0, L - 900); n = rng.integers(100, 700)
        c = bandpass(white(n), 1500, 8000) * np.exp(-np.arange(n) / rng.uniform(15, 80))
        x[i:i + n] += c * rng.uniform(0.2, 1.5)
    return x

def wind():
    t = np.arange(L) / SR
    gust = 0.55 + 0.45 * np.sin(2 * np.pi * t / 12 + 1) * np.sin(2 * np.pi * t / 8)
    return bandpass(white(), 150, 900) * gust + bandpass(white(), 600, 2000) * 0.2 * gust

for name, fn in [("ambient-rain", rain), ("ambient-cafe", cafe), ("ambient-fireplace", fire), ("ambient-wind", wind)]:
    save(name, norm(loopify(fn()), 0.6), 40)
print("done")
