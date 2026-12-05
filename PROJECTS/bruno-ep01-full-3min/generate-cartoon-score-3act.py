#!/usr/bin/env python3
"""
1STUDIO Original 3-Act Playful Cartoon Score & Ambient Room-Tone Generator (Full 3-Minute Edition)
Zero copyright issues, pure Python + NumPy, 48kHz stereo 16-bit WAV.
Implements AUDIO_BIBLE_EP01.md & AF-ERR-83 / ENG-ERR-86:
  - Act 1 (Cabin Comedy):      112 BPM C Major pizzicato + warm marimba + glockenspiel
  - Act 2 (Forest Chase):      136 BPM F/G Major energetic chase bounce
  - Act 3 (Climax & Finale):   142 BPM comic climax -> warm C Major sunset victory resolve + 2.5s fade-out
  - Smooth 2.0s smoothstep musical crossfades at Act 1->2 & Act 2->3 boundaries
  - Bus 2 continuous cabin room-tone -> sunlit pine forest breeze + soft distant bird chirps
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
    if i0 >= len(buf_l) or i0 < 0 or n <= 0:
        return
    i1 = min(len(buf_l), i0 + n)
    t = np.arange(i1 - i0, dtype=np.float64) / SR
    f = midi_to_hz(midi_note)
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


def add_pizz_bass(buf_l, buf_r, start_s, midi_note, dur_s, amp=0.25):
    i0 = int(start_s * SR)
    n = int(dur_s * SR)
    if i0 >= len(buf_l) or i0 < 0 or n <= 0:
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
    if i0 >= len(buf_l) or i0 < 0 or n <= 0:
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


def add_woodblock(buf_l, buf_r, start_s, high=True, amp=0.065):
    i0 = int(start_s * SR)
    n = int(0.08 * SR)
    if i0 >= len(buf_l) or i0 < 0:
        return
    i1 = min(len(buf_l), i0 + n)
    t = np.arange(i1 - i0, dtype=np.float64) / SR
    f = 1080.0 if high else 790.0
    sig = np.sin(2.0 * math.pi * f * t) * np.exp(-t * 65.0) * amp
    buf_l[i0:i1] += sig * 0.65
    buf_r[i0:i1] += sig * 0.75


def add_bird_chirp(buf_l, buf_r, start_s, base_hz=2600.0, amp=0.008, pan=0.4):
    i0 = int(start_s * SR)
    n = int(0.16 * SR)
    if i0 >= len(buf_l) or i0 < 0:
        return
    i1 = min(len(buf_l), i0 + n)
    t = np.arange(i1 - i0, dtype=np.float64) / SR
    # Gentle rising-falling woodland chirp
    freq = base_hz + 550.0 * np.sin(math.pi * t / 0.16)
    phase = 2.0 * math.pi * np.cumsum(freq) / SR
    env = np.sin(math.pi * t / 0.16) ** 2
    sig = np.sin(phase) * env * amp
    gl = math.cos((pan + 1.0) * math.pi / 4.0)
    gr = math.sin((pan + 1.0) * math.pi / 4.0)
    buf_l[i0:i1] += sig * gl
    buf_r[i0:i1] += sig * gr


def smoothstep(x):
    c = np.clip(x, 0.0, 1.0)
    return c * c * (3.0 - 2.0 * c)


def write_wav(path, left, right):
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


def generate_score_3act(total_sec, act1_end_sec, act2_end_sec, out_path):
    n = int(math.ceil(total_sec * SR))
    l1, r1 = np.zeros(n, dtype=np.float64), np.zeros(n, dtype=np.float64)
    l2, r2 = np.zeros(n, dtype=np.float64), np.zeros(n, dtype=np.float64)
    l3, r3 = np.zeros(n, dtype=np.float64), np.zeros(n, dtype=np.float64)

    # =========================================================================
    # ACT 1 (0 -> act1_end): Playful Warm Cabin Comedy (112 BPM, C Major / G7)
    # =========================================================================
    beat1 = 60.0 / 112.0
    bass1_a = [48, 55, 52, 55, 53, 57, 55, 50]  # C3 G3 E3 G3 F3 A3 G3 D3
    bass1_b = [48, 52, 55, 52, 50, 53, 55, 43]  # C3 E3 G3 E3 D3 F3 G3 G2
    mel1_a = [
        (0.0, 72), (0.5, 76), (1.0, 79), (1.5, 76),
        (2.0, 77), (2.5, 74), (3.0, 72), (3.5, 67),
        (4.0, 69), (4.5, 72), (5.0, 74), (5.5, 76),
        (6.0, 79), (6.5, 76), (7.0, 74), (7.5, 71),
    ]
    mel1_b = [
        (0.0, 76), (0.5, 79), (1.0, 84), (1.5, 79),
        (2.0, 81), (2.5, 77), (3.0, 76), (3.5, 72),
        (4.0, 74), (4.5, 77), (5.0, 79), (5.5, 76),
        (6.0, 74), (6.5, 71), (7.0, 72), (7.5, 67),
    ]
    t, bar_idx = 0.0, 0
    while t < act1_end_sec + 2.5:
        bass = bass1_a if (bar_idx % 2 == 0) else bass1_b
        mel = mel1_a if (bar_idx % 2 == 0) else mel1_b
        for bi, bn in enumerate(bass):
            bt = t + bi * beat1
            if bt < total_sec:
                add_pizz_bass(l1, r1, bt, bn, beat1 * 0.85, amp=0.23)
                add_woodblock(l1, r1, bt + beat1 * 0.5, high=(bi % 2 == 0), amp=0.045)
        for off, mn in mel:
            mt = t + off * beat1
            if mt < total_sec:
                add_marimba(l1, r1, mt, mn, beat1 * 0.65, amp=0.18, pan=-0.22 if (bar_idx % 2 == 0) else 0.22)
                if off in (0.0, 4.0, 6.0):
                    add_glock(l1, r1, mt, mn + 12, beat1 * 1.1, amp=0.06, pan=0.28)
        t += 8.0 * beat1
        bar_idx += 1

    # =========================================================================
    # ACT 2 (act1_end -> act2_end): Sunlit Forest Magic Chase (136 BPM, F -> G)
    # =========================================================================
    beat2 = 60.0 / 136.0
    bass2_a = [53, 60, 57, 60, 55, 62, 59, 55]  # F3 C4 A3 C4 G3 D4 B3 G3
    bass2_b = [53, 57, 60, 57, 50, 57, 55, 52]  # F3 A3 C4 A3 D3 A3 G3 E3
    mel2_a = [
        (0.0, 77), (0.5, 81), (1.0, 84), (1.5, 81),
        (2.0, 79), (2.5, 77), (3.0, 76), (3.5, 72),
        (4.0, 79), (4.5, 83), (5.0, 86), (5.5, 83),
        (6.0, 81), (6.5, 79), (7.0, 77), (7.5, 74),
    ]
    mel2_b = [
        (0.0, 77), (0.5, 79), (1.0, 81), (1.5, 84),
        (2.0, 86), (2.5, 84), (3.0, 81), (3.5, 77),
        (4.0, 74), (4.5, 77), (5.0, 79), (5.5, 81),
        (6.0, 83), (6.5, 79), (7.0, 76), (7.5, 79),
    ]
    t, bar_idx = max(0.0, act1_end_sec - 2.0), 0
    while t < act2_end_sec + 2.5:
        bass = bass2_a if (bar_idx % 2 == 0) else bass2_b
        mel = mel2_a if (bar_idx % 2 == 0) else mel2_b
        for bi, bn in enumerate(bass):
            bt = t + bi * beat2
            if bt < total_sec:
                add_pizz_bass(l2, r2, bt, bn, beat2 * 0.78, amp=0.25)
                add_woodblock(l2, r2, bt + beat2 * 0.5, high=(bi % 2 == 1), amp=0.06)
        for off, mn in mel:
            mt = t + off * beat2
            if mt < total_sec:
                add_marimba(l2, r2, mt, mn, beat2 * 0.52, amp=0.20, pan=0.25 if (bar_idx % 2 == 0) else -0.25)
                if off in (0.0, 2.0, 5.0):
                    add_glock(l2, r2, mt, mn + 12, beat2 * 0.85, amp=0.07, pan=-0.28)
        t += 8.0 * beat2
        bar_idx += 1

    # =========================================================================
    # ACT 3 (act2_end -> total_sec):
    #   Part A (SHOT_018..023): 142 BPM Comic Counterattack Climax
    #   Part B (SHOT_024..025, final ~14.5s): 118 BPM Warm C Major Victory Resolve + 2.5s fade-out
    # =========================================================================
    victory_start = max(act2_end_sec + 10.0, total_sec - 15.0)
    beat3 = 60.0 / 142.0
    bass3_a = [50, 57, 53, 57, 55, 59, 62, 55]  # D3 A3 F3 A3 G3 B3 D4 G3
    bass3_b = [48, 55, 52, 55, 53, 57, 55, 43]  # C3 G3 E3 G3 F3 A3 G3 G2
    mel3_a = [
        (0.0, 74), (0.5, 77), (1.0, 81), (1.5, 84),
        (2.0, 83), (2.5, 79), (3.0, 77), (3.5, 74),
        (4.0, 79), (4.5, 83), (5.0, 86), (5.5, 83),
        (6.0, 84), (6.5, 81), (7.0, 79), (7.5, 76),
    ]
    mel3_b = [
        (0.0, 72), (0.5, 76), (1.0, 79), (1.5, 84),
        (2.0, 81), (2.5, 79), (3.0, 76), (3.5, 72),
        (4.0, 77), (4.5, 81), (5.0, 79), (5.5, 76),
        (6.0, 74), (6.5, 76), (7.0, 79), (7.5, 83),
    ]
    t, bar_idx = max(0.0, act2_end_sec - 2.0), 0
    while t < victory_start:
        bass = bass3_a if (bar_idx % 2 == 0) else bass3_b
        mel = mel3_a if (bar_idx % 2 == 0) else mel3_b
        for bi, bn in enumerate(bass):
            bt = t + bi * beat3
            if bt < victory_start + 0.4:
                add_pizz_bass(l3, r3, bt, bn, beat3 * 0.75, amp=0.25)
                add_woodblock(l3, r3, bt + beat3 * 0.5, high=(bi % 2 == 0), amp=0.062)
        for off, mn in mel:
            mt = t + off * beat3
            if mt < victory_start + 0.4:
                add_marimba(l3, r3, mt, mn, beat3 * 0.50, amp=0.20, pan=-0.26 if (bar_idx % 2 == 0) else 0.26)
                if off in (0.0, 3.0, 6.0):
                    add_glock(l3, r3, mt, mn + 12, beat3 * 0.85, amp=0.075, pan=0.30)
        t += 8.0 * beat3
        bar_idx += 1

    # Act 3 Part B: Sunset C Major Celebration (118 BPM -> warm resolving button)
    beat_fin = 60.0 / 118.0
    bass_fin = [48, 52, 55, 52, 53, 57, 55, 48]  # C3 E3 G3 E3 F3 A3 G3 C3
    mel_fin = [
        (0.0, 72), (0.5, 76), (1.0, 79), (1.5, 84),
        (2.0, 81), (2.5, 84), (3.0, 79), (3.5, 76),
        (4.0, 77), (4.5, 81), (5.0, 79), (5.5, 76),
        (6.0, 74), (6.5, 76), (7.0, 79), (7.5, 84),
    ]
    t = victory_start
    bar_idx = 0
    while t < total_sec - 2.6:
        for bi, bn in enumerate(bass_fin):
            bt = t + bi * beat_fin
            if bt < total_sec - 2.4:
                add_pizz_bass(l3, r3, bt, bn, beat_fin * 0.90, amp=0.22)
        for off, mn in mel_fin:
            mt = t + off * beat_fin
            if mt < total_sec - 2.4:
                add_marimba(l3, r3, mt, mn, beat_fin * 0.72, amp=0.19, pan=0.20 if (bar_idx % 2 == 0) else -0.20)
                if off in (0.0, 2.0, 4.0, 7.5):
                    add_glock(l3, r3, mt, mn + 12, beat_fin * 1.25, amp=0.075, pan=-0.22)
        t += 8.0 * beat_fin
        bar_idx += 1

    # Cheerful Sunset C Major resolving chord button!
    fin_t = max(0.0, total_sec - 2.4)
    for note, pan in [(48, 0.0), (60, -0.25), (64, 0.25), (67, -0.35), (72, 0.35), (76, -0.15), (84, 0.15)]:
        add_marimba(l3, r3, fin_t, note, 2.2, amp=0.14, pan=pan)
        add_glock(l3, r3, fin_t + 0.06, note + 12 if note < 72 else note, 2.2, amp=0.055, pan=pan)

    # =========================================================================
    # Smooth 2.0s Crossfades at Act 1->2 & Act 2->3 Boundaries
    # =========================================================================
    ts = np.arange(n, dtype=np.float64) / SR
    xf1 = smoothstep((ts - (act1_end_sec - 1.0)) / 2.0)  # 0 -> 1 across [act1_end-1, act1_end+1]
    xf2 = smoothstep((ts - (act2_end_sec - 1.0)) / 2.0)  # 0 -> 1 across [act2_end-1, act2_end+1]

    w1 = 1.0 - xf1
    w2 = xf1 * (1.0 - xf2)
    w3 = xf2

    left = l1 * w1 + l2 * w2 + l3 * w3
    right = r1 * w1 + r2 * w2 + r3 * w3

    # Gentle 0.8s fade-in at start & 2.5s smooth exponential fade-out at end
    fi = np.clip(ts / 0.8, 0.0, 1.0)
    fo = np.clip((total_sec - ts) / 2.5, 0.0, 1.0)
    fo = fo * fo
    env_master = fi * fo
    left *= env_master
    right *= env_master

    write_wav(out_path, left, right)


def generate_ambience_3act(total_sec, act1_end_sec, out_path):
    """Bus 2: Continuous warm cabin room-tone -> sunlit pine clearing breeze + soft woodland birds."""
    rng = np.random.default_rng(20261205)
    n = int(math.ceil(total_sec * SR))
    white_l = rng.normal(0.0, 1.0, n)
    white_r = rng.normal(0.0, 1.0, n)
    kernel = np.hanning(95)
    kernel /= np.sum(kernel)
    breeze_l = np.convolve(white_l, kernel, mode='same')
    breeze_r = np.convolve(white_r, kernel, mode='same')

    ts = np.arange(n, dtype=np.float64) / SR
    mod = 0.72 + 0.28 * np.sin(2.0 * math.pi * 0.09 * ts)
    # Indoors warmer/quieter (Act 1), airier sunlit pine breeze outdoors (Act 2 & 3) via 2.0s crossfade
    out_xf = smoothstep((ts - (act1_end_sec - 1.0)) / 2.0)
    out_factor = 0.55 + 0.45 * out_xf
    fi = np.clip(ts / 0.6, 0.0, 1.0)
    fo = np.clip((total_sec - ts) / 1.8, 0.0, 1.0)

    gain = 0.025 * mod * out_factor * fi * fo
    amb_l = breeze_l * gain
    amb_r = breeze_r * gain

    # Add subtle, spaced woodland bird chirps ONLY in Act 2 & Act 3 outdoors!
    chirp_t = act1_end_sec + 3.5
    while chirp_t < total_sec - 4.0:
        pan = float(rng.uniform(-0.55, 0.55))
        base = float(rng.uniform(2300.0, 3100.0))
        add_bird_chirp(amb_l, amb_r, chirp_t, base_hz=base, amp=0.0055, pan=pan)
        add_bird_chirp(amb_l, amb_r, chirp_t + 0.22, base_hz=base * 1.12, amp=0.0045, pan=pan)
        chirp_t += float(rng.uniform(7.5, 13.0))

    write_wav(out_path, amb_l, amb_r)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--duration', type=float, required=True)
    ap.add_argument('--act1-end', type=float, required=True)
    ap.add_argument('--act2-end', type=float, required=True)
    ap.add_argument('--out-music', required=True)
    ap.add_argument('--out-ambience', required=True)
    args = ap.parse_args()
    generate_score_3act(args.duration, args.act1_end, args.act2_end, args.out_music)
    generate_ambience_3act(args.duration, args.act1_end, args.out_ambience)
    print(
        f'[score-3act] Generated continuous 3-Act score ({args.duration:.2f}s | '
        f'Act1->2 at {args.act1_end:.2f}s | Act2->3 at {args.act2_end:.2f}s)'
    )


if __name__ == '__main__':
    main()
