#!/usr/bin/env python3
"""
1STUDIO Original 3-Act Playful Cartoon Score & Ambient Room-Tone Generator
Zero copyright issues, pure Python + NumPy, 48kHz stereo 16-bit WAV.
Implements AF-ERR-83 / ENG-ERR-86:
  - Continuous Bus 3 Music Score across all 8s clip splices (NO hard music cuts!)
  - Smooth musical transition & fade between Act 1 (Cabin) and Act 2/3 (Forest Clearing)
  - Continuous Bus 2 Room-Tone / Forest Breeze Ambience bridging every edit point
"""
import argparse
import math
import os
import wave
import numpy as np

SR = 48000


def midi_to_hz(m):
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def add_marimba(buf_l, buf_r, start_s, midi_note, dur_s, amp=0.22, pan=0.0):
    i0 = int(start_s * SR)
    n = int(dur_s * SR)
    if i0 >= len(buf_l) or n <= 0:
        return
    i1 = min(len(buf_l), i0 + n)
    t = np.arange(i1 - i0, dtype=np.float64) / SR
    f = midi_to_hz(midi_note)
    # Warm wooden marimba: fundamental + soft 4th harmonic (classic xylophone/marimba bar)
    env = (1.0 - np.exp(-t * 280.0)) * np.exp(-t * 7.5)
    sig = (
        0.78 * np.sin(2.0 * math.pi * f * t)
        + 0.16 * np.sin(2.0 * math.pi * (f * 3.98) * t) * np.exp(-t * 18.0)
        + 0.06 * np.sin(2.0 * math.pi * (f * 2.0) * t) * np.exp(-t * 12.0)
    ) * env * amp
    gl = math.cos((pan + 1.0) * math.pi / 4.0)
    gr = math.sin((pan + 1.0) * math.pi / 4.0)
    buf_l[i0:i1] += sig * gl
    buf_r[i0:i1] += sig * gr


def add_pizz_bass(buf_l, buf_r, start_s, midi_note, dur_s, amp=0.26):
    i0 = int(start_s * SR)
    n = int(dur_s * SR)
    if i0 >= len(buf_l) or n <= 0:
        return
    i1 = min(len(buf_l), i0 + n)
    t = np.arange(i1 - i0, dtype=np.float64) / SR
    f = midi_to_hz(midi_note)
    env = (1.0 - np.exp(-t * 160.0)) * np.exp(-t * 5.2)
    sig = (
        0.82 * np.sin(2.0 * math.pi * f * t)
        + 0.18 * np.sin(2.0 * math.pi * (f * 2.0) * t) * np.exp(-t * 9.0)
    ) * env * amp
    buf_l[i0:i1] += sig * 0.72
    buf_r[i0:i1] += sig * 0.72


def add_glock(buf_l, buf_r, start_s, midi_note, dur_s, amp=0.09, pan=0.25):
    i0 = int(start_s * SR)
    n = int(dur_s * SR)
    if i0 >= len(buf_l) or n <= 0:
        return
    i1 = min(len(buf_l), i0 + n)
    t = np.arange(i1 - i0, dtype=np.float64) / SR
    f = midi_to_hz(midi_note)
    env = (1.0 - np.exp(-t * 400.0)) * np.exp(-t * 4.5)
    sig = (
        0.85 * np.sin(2.0 * math.pi * f * t)
        + 0.15 * np.sin(2.0 * math.pi * (f * 2.76) * t) * np.exp(-t * 14.0)
    ) * env * amp
    gl = math.cos((pan + 1.0) * math.pi / 4.0)
    gr = math.sin((pan + 1.0) * math.pi / 4.0)
    buf_l[i0:i1] += sig * gl
    buf_r[i0:i1] += sig * gr


def add_woodblock(buf_l, buf_r, start_s, high=True, amp=0.07):
    i0 = int(start_s * SR)
    n = int(0.08 * SR)
    if i0 >= len(buf_l):
        return
    i1 = min(len(buf_l), i0 + n)
    t = np.arange(i1 - i0, dtype=np.float64) / SR
    f = 1080.0 if high else 790.0
    sig = np.sin(2.0 * math.pi * f * t) * np.exp(-t * 65.0) * amp
    buf_l[i0:i1] += sig * 0.65
    buf_r[i0:i1] += sig * 0.75


def write_wav(path, left, right):
    # Soft limiter for clean headroom
    peak = max(float(np.max(np.abs(left))), float(np.max(np.abs(right))), 1e-6)
    if peak > 0.85:
        scale = 0.85 / peak
        left = left * scale
        right = right * scale
    interleaved = np.empty(len(left) * 2, dtype=np.int16)
    interleaved[0::2] = np.clip(left * 32767.0, -32767, 32767).astype(np.int16)
    interleaved[1::2] = np.clip(right * 32767.0, -32767, 32767).astype(np.int16)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with wave.open(path, 'wb') as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(interleaved.tobytes())


def generate_score(total_sec, act1_end_sec, out_path):
    n = int(math.ceil(total_sec * SR))
    l1 = np.zeros(n, dtype=np.float64)
    r1 = np.zeros(n, dtype=np.float64)
    l2 = np.zeros(n, dtype=np.float64)
    r2 = np.zeros(n, dtype=np.float64)

    # --- ACT 1: Sneaky Playful Cabin Comedy (112 BPM, C major / G7 bounce) ---
    beat1 = 60.0 / 112.0
    bass_pat1 = [48, 55, 52, 55, 53, 57, 55, 50]  # C3 G3 E3 G3 F3 A3 G3 D3
    mel_pat1 = [
        (0.0, 72), (0.5, 76), (1.0, 79), (1.5, 76),
        (2.0, 77), (2.5, 74), (3.0, 72), (3.5, 67),
        (4.0, 69), (4.5, 72), (5.0, 74), (5.5, 76),
        (6.0, 79), (6.5, 76), (7.0, 74), (7.5, 71),
    ]
    bar_idx = 0
    t = 0.0
    while t < act1_end_sec + 3.0:
        for bi, bn in enumerate(bass_pat1):
            bt = t + bi * beat1
            if bt < total_sec:
                add_pizz_bass(l1, r1, bt, bn, beat1 * 0.85, amp=0.24)
                add_woodblock(l1, r1, bt + beat1 * 0.5, high=(bi % 2 == 0), amp=0.045)
        for off, mn in mel_pat1:
            mt = t + off * beat1
            if mt < total_sec:
                add_marimba(l1, r1, mt, mn, beat1 * 0.65, amp=0.19, pan=-0.2 if (bar_idx % 2 == 0) else 0.2)
                if off in (0.0, 4.0, 6.0):
                    add_glock(l1, r1, mt, mn + 12, beat1 * 1.1, amp=0.065, pan=0.3)
        t += 8.0 * beat1
        bar_idx += 1

    # --- ACT 2 & 3: Upbeat Sunlit Forest Chase & Slapstick Victory (136 BPM) ---
    beat2 = 60.0 / 136.0
    bass_pat2 = [50, 57, 53, 57, 55, 59, 57, 52]  # D3 A3 F3 A3 G3 B3 A3 E3 -> lively bounce
    mel_pat2 = [
        (0.0, 74), (0.5, 77), (1.0, 81), (1.5, 79),
        (2.0, 77), (2.5, 76), (3.0, 74), (3.5, 72),
        (4.0, 76), (4.5, 79), (5.0, 83), (5.5, 81),
        (6.0, 79), (6.5, 76), (7.0, 77), (7.5, 74),
    ]
    t = max(0.0, act1_end_sec - 2.0)
    bar_idx = 0
    while t < total_sec - 2.2:
        for bi, bn in enumerate(bass_pat2):
            bt = t + bi * beat2
            if bt < total_sec - 1.8:
                add_pizz_bass(l2, r2, bt, bn, beat2 * 0.78, amp=0.25)
                add_woodblock(l2, r2, bt + beat2 * 0.5, high=(bi % 2 == 1), amp=0.06)
        for off, mn in mel_pat2:
            mt = t + off * beat2
            if mt < total_sec - 1.8:
                add_marimba(l2, r2, mt, mn, beat2 * 0.55, amp=0.20, pan=0.25 if (bar_idx % 2 == 0) else -0.25)
                if off in (0.0, 2.0, 5.0):
                    add_glock(l2, r2, mt, mn + 12, beat2 * 0.9, amp=0.075, pan=-0.3)
        t += 8.0 * beat2
        bar_idx += 1

    # Cheerful cartoon final resolving chord (C major sparkle button!)
    fin_t = max(0.0, total_sec - 2.0)
    for note, pan in [(48, 0.0), (60, -0.2), (64, 0.2), (67, -0.3), (72, 0.3), (84, 0.0)]:
        add_marimba(l2, r2, fin_t, note, 1.8, amp=0.14, pan=pan)
        add_glock(l2, r2, fin_t + 0.05, note + 12 if note < 72 else note, 1.8, amp=0.05, pan=pan)

    # Smooth 2.0s musical crossfade between Act 1 (Cabin) and Act 2/3 (Forest Clearing)
    ts = np.arange(n, dtype=np.float64) / SR
    xf_start = max(0.0, act1_end_sec - 1.2)
    xf_end = min(total_sec, act1_end_sec + 1.2)
    w2 = np.clip((ts - xf_start) / max(0.01, xf_end - xf_start), 0.0, 1.0)
    # Smoothstep curve for silk-smooth musical handover
    w2 = w2 * w2 * (3.0 - 2.0 * w2)
    w1 = 1.0 - w2

    left = l1 * w1 + l2 * w2
    right = r1 * w1 + r2 * w2

    # Gentle 0.8s fade-in at start and 2.2s smooth fade-out at end (zero abrupt edges!)
    fi = np.clip(ts / 0.8, 0.0, 1.0)
    fo = np.clip((total_sec - ts) / 2.2, 0.0, 1.0)
    fo = fo * fo  # exponential-like smooth tail
    env_master = fi * fo
    left *= env_master
    right *= env_master

    write_wav(out_path, left, right)


def generate_ambience(total_sec, act1_end_sec, out_path):
    """Subtle continuous warm room-tone -> forest breeze bed to bridge all 8s clip joins."""
    rng = np.random.default_rng(12345)
    n = int(math.ceil(total_sec * SR))
    # Pink-ish gentle breeze via cumulative low-pass moving average on white noise
    white_l = rng.normal(0.0, 1.0, n)
    white_r = rng.normal(0.0, 1.0, n)
    kernel = np.hanning(95)
    kernel /= np.sum(kernel)
    breeze_l = np.convolve(white_l, kernel, mode='same')
    breeze_r = np.convolve(white_r, kernel, mode='same')

    ts = np.arange(n, dtype=np.float64) / SR
    # Very gentle slow swell (forest wind breathing)
    mod = 0.7 + 0.3 * np.sin(2.0 * math.pi * 0.11 * ts)
    # Slightly warmer/quieter indoors (Act 1), gently airier outdoors (Act 2/3)
    out_factor = 0.55 + 0.45 * np.clip((ts - (act1_end_sec - 1.0)) / 2.0, 0.0, 1.0)
    fi = np.clip(ts / 0.6, 0.0, 1.0)
    fo = np.clip((total_sec - ts) / 1.5, 0.0, 1.0)

    gain = 0.025 * mod * out_factor * fi * fo
    write_wav(out_path, breeze_l * gain, breeze_r * gain)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--duration', type=float, required=True)
    ap.add_argument('--act1-end', type=float, required=True)
    ap.add_argument('--out-music', required=True)
    ap.add_argument('--out-ambience', required=True)
    args = ap.parse_args()
    generate_score(args.duration, args.act1_end, args.out_music)
    generate_ambience(args.duration, args.act1_end, args.out_ambience)
    print(f'[score] Generated continuous music ({args.duration:.2f}s, Act1->Act2 crossfade at {args.act1_end:.2f}s)')


if __name__ == '__main__':
    main()
