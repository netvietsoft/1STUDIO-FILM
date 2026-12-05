#!/usr/bin/env python3
"""
1STUDIO 24fps Forensic Video Continuity & Drift Analyzer
Analyzes ALL frames @ 24fps from the 3-minute master video:
  1. Quantitative telemetry across every single 24fps frame (~4,412 frames):
     - Luma, RGB warmth (R-B), saturation, frame-to-frame MAD, gradient sharpness
     - Detects frozen/duplicate frames, intra-shot jump/morph spikes, color/exposure jumps,
       and transition blur/ghosting dips.
  2. Builds 5 Shot-by-Shot Forensic Contact Boards (5 shots x 5 frames/shot = 125 frames total)
     directly from the extracted 24fps frame folder!
  3. Builds 24fps Transition Boundary Strip Board (6 consecutive frames across 6 key boundaries).
  4. Builds Top-12 Intra-Shot Anomaly Proof Board from auto-detected MAD/blur spikes.
"""
import json
import math
import os
import subprocess
import numpy as np

FFMPEG = r'E:\ProgramFile\ffmpeg\bin\ffmpeg.exe'
PROJ_DIR = r'E:\1studio\PROJECTS\bruno-ep01-full-3min'
MASTER_MP4 = os.path.join(PROJ_DIR, 'output', 'BRUNO_AND_THE_PIPS_EP01_FULL_3MIN_1080p.mp4')
REPORT_JSON = os.path.join(PROJ_DIR, 'output', 'post_production_report.json')
AUDIT_DIR = os.path.join(PROJ_DIR, 'forensic_audit_24fps')
FRAMES_DIR = os.path.join(AUDIT_DIR, 'frames_24fps')
BOARDS_DIR = os.path.join(AUDIT_DIR, 'boards')
os.makedirs(BOARDS_DIR, exist_ok=True)

W, H = 160, 90
FPS = 24


def compute_shot_timeline(report):
    """Reconstruct exact master timeline start/end seconds & frame indices for all 25 shots."""
    clips = report['clipsUsed']
    # Act 1: 1..8, Act 2: 9..17, Act 3: 18..25; in-act xfade=0.25s, inter-act dissolve=0.65s
    act1_clips = [c for c in clips if 1 <= c['shotNum'] <= 8]
    act2_clips = [c for c in clips if 9 <= c['shotNum'] <= 17]
    act3_clips = [c for c in clips if 18 <= c['shotNum'] <= 25]

    def layout_act(arr, act_start):
        out = []
        t = act_start
        for i, c in enumerate(arr):
            dur = float(c['trimmedDurSec'])
            st = t if i == 0 else t - 0.25
            en = st + dur
            out.append({
                'shotNum': c['shotNum'],
                'label': f"SHOT_{c['shotNum']:03d}",
                'startSec': round(st, 3),
                'endSec': round(en, 3),
                'startFrame': max(1, int(round(st * FPS)) + 1),
                'endFrame': int(round(en * FPS)),
            })
            t = en
        return out, t

    a1, a1_end = layout_act(act1_clips, 0.0)
    a2, a2_end = layout_act(act2_clips, a1_end - 0.65)
    a3, a3_end = layout_act(act3_clips, a2_end - 0.65)
    timeline = a1 + a2 + a3

    # Build planned transition windows (frames where xfade/dissolve happens)
    transitions = []
    for i in range(1, len(timeline)):
        prev_s = timeline[i - 1]
        cur_s = timeline[i]
        is_act = (prev_s['shotNum'] in (8, 17))
        trans_start_f = cur_s['startFrame']
        trans_end_f = prev_s['endFrame']
        transitions.append({
            'from': prev_s['label'],
            'to': cur_s['label'],
            'type': 'dissolve_0.65s' if is_act else 'xfade_0.25s',
            'startFrame': trans_start_f,
            'endFrame': trans_end_f,
            'midFrame': (trans_start_f + trans_end_f) // 2,
            'midSec': round(((trans_start_f + trans_end_f) / 2.0) / FPS, 2),
        })
    return timeline, transitions


def stream_24fps_rgb():
    cmd = [
        FFMPEG, '-v', 'error', '-i', MASTER_MP4,
        '-vf', f'fps={FPS},scale={W}:{H}:flags=area',
        '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'
    ]
    raw = subprocess.check_output(cmd)
    frame_bytes = W * H * 3
    n_frames = len(raw) // frame_bytes
    arr = np.frombuffer(raw[:n_frames * frame_bytes], dtype=np.uint8).reshape((n_frames, H, W, 3))
    return arr


def build_grid_board(items, cols, rows, tile_w, tile_h, out_path):
    """Build labeled contact sheet via FFmpeg directly from extracted 24fps JPGs."""
    inputs = []
    filters = []
    for idx, (frame_num, label) in enumerate(items):
        fp = os.path.join(FRAMES_DIR, f'frame_{frame_num:05d}.jpg')
        if not os.path.exists(fp):
            raise FileNotFoundError(f'Missing frame {fp}')
        inputs.extend(['-i', fp])
        safe_lbl = label.replace(':', r'\:').replace("'", '')
        filters.append(
            f"[{idx}:v]scale={tile_w}:{tile_h}:flags=lanczos,"
            f"drawbox=x=0:y=0:w={tile_w}:h=26:color=black@0.72:t=fill,"
            f"drawtext=expansion=none:text='{safe_lbl}':fontcolor=white:fontsize=15:x=6:y=5[t{idx}]"
        )
    layout_parts = []
    for idx in range(len(items)):
        c = idx % cols
        r = idx // cols
        layout_parts.append(f"{c * tile_w}_{r * tile_h}")
    tile_in = ''.join(f'[t{i}]' for i in range(len(items)))
    filters.append(f"{tile_in}xstack=inputs={len(items)}:layout={'|'.join(layout_parts)}[out]")
    subprocess.check_call(
        [FFMPEG, '-y', '-v', 'error', *inputs, '-filter_complex', ';'.join(filters), '-map', '[out]', '-q:v', '2', out_path]
    )


def main():
    with open(REPORT_JSON, 'r', encoding='utf-8') as f:
        report = json.load(f)

    timeline, transitions = compute_shot_timeline(report)
    print(f'[forensic] Decoding all 24fps frames ({W}x{H} RGB) for telemetry...')
    frames = stream_24fps_rgb()
    n_frames = frames.shape[0]
    print(f'[forensic] Decoded {n_frames} frames @ 24fps ({n_frames / FPS:.2f}s)')

    # Verify extracted JPG count
    jpg_files = sorted(f for f in os.listdir(FRAMES_DIR) if f.startswith('frame_') and f.endswith('.jpg'))
    print(f'[forensic] Extracted JPG frames on disk: {len(jpg_files)}')

    luma_mean = np.zeros(n_frames, dtype=np.float32)
    warmth = np.zeros(n_frames, dtype=np.float32)
    sat_mean = np.zeros(n_frames, dtype=np.float32)
    mad = np.zeros(n_frames, dtype=np.float32)
    sharpness = np.zeros(n_frames, dtype=np.float32)

    prev_f = None
    for i in range(n_frames):
        cur = frames[i].astype(np.float32)
        r, g, b = cur[:, :, 0], cur[:, :, 1], cur[:, :, 2]
        luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
        luma_mean[i] = luma.mean()
        warmth[i] = r.mean() - b.mean()
        cmax = np.maximum(np.maximum(r, g), b)
        cmin = np.minimum(np.minimum(r, g), b)
        sat_mean[i] = np.where(cmax > 1.0, (cmax - cmin) / np.maximum(cmax, 1.0), 0.0).mean()
        gx = np.abs(luma[:, 1:] - luma[:, :-1]).mean()
        gy = np.abs(luma[1:, :] - luma[:-1, :]).mean()
        sharpness[i] = 0.5 * (gx + gy)
        if prev_f is not None:
            mad[i] = np.abs(cur - prev_f).mean()
        prev_f = cur

    # Mark transition frames & intro/outro fades
    is_transition = np.zeros(n_frames, dtype=bool)
    for tr in transitions:
        s_idx = max(0, tr['startFrame'] - 3)
        e_idx = min(n_frames, tr['endFrame'] + 3)
        is_transition[s_idx:e_idx] = True
    is_fade_edge = np.zeros(n_frames, dtype=bool)
    is_fade_edge[:15] = True
    is_fade_edge[max(0, n_frames - 32):] = True

    # Shot-level statistics & intra-shot anomaly hunting
    shot_stats = []
    intra_anomalies = []
    frozen_runs = []

    for s in timeline:
        # Exclude 8 frames on each boundary so we measure pure interior shot stability
        i0 = min(n_frames - 1, max(0, s['startFrame'] + 7))
        i1 = min(n_frames, max(i0 + 1, s['endFrame'] - 7))
        sl_luma = luma_mean[i0:i1]
        sl_warm = warmth[i0:i1]
        sl_sat = sat_mean[i0:i1]
        sl_mad = mad[i0:i1]
        sl_sharp = sharpness[i0:i1]

        med_mad = float(np.median(sl_mad))
        max_mad_rel = int(np.argmax(sl_mad))
        max_mad_val = float(sl_mad[max_mad_rel])
        max_mad_frame = i0 + max_mad_rel + 1

        min_sharp_rel = int(np.argmin(sl_sharp))
        min_sharp_val = float(sl_sharp[min_sharp_rel])
        min_sharp_frame = i0 + min_sharp_rel + 1
        med_sharp = float(np.median(sl_sharp))

        # Flag intra-shot spike if MAD > max(12.0, med_mad * 2.8)
        if max_mad_val > max(10.0, med_mad * 2.8):
            intra_anomalies.append({
                'shot': s['label'],
                'type': 'INTRA_SHOT_MAD_SPIKE',
                'frame': max_mad_frame,
                'sec': round(max_mad_frame / FPS, 2),
                'mad': round(max_mad_val, 2),
                'shotMedianMad': round(med_mad, 2),
                'ratio': round(max_mad_val / max(0.01, med_mad), 2),
            })

        # Flag intra-shot blur dip if sharpness < med_sharp * 0.72
        if min_sharp_val < med_sharp * 0.72:
            intra_anomalies.append({
                'shot': s['label'],
                'type': 'INTRA_SHOT_BLUR_DIP',
                'frame': min_sharp_frame,
                'sec': round(min_sharp_frame / FPS, 2),
                'sharpness': round(min_sharp_val, 2),
                'shotMedianSharpness': round(med_sharp, 2),
                'ratio': round(min_sharp_val / max(0.01, med_sharp), 2),
            })

        # Check frozen/stalled frames (MAD < 0.35) inside shot
        low_mask = sl_mad < 0.35
        run_len = 0
        run_start = None
        for k, is_low in enumerate(low_mask):
            if is_low:
                if run_len == 0:
                    run_start = i0 + k + 1
                run_len += 1
            else:
                if run_len >= 4:
                    frozen_runs.append({'shot': s['label'], 'startFrame': run_start, 'frames': run_len, 'sec': round(run_start / FPS, 2)})
                run_len = 0
        if run_len >= 4:
            frozen_runs.append({'shot': s['label'], 'startFrame': run_start, 'frames': run_len, 'sec': round(run_start / FPS, 2)})

        shot_stats.append({
            'shot': s['label'],
            'shotNum': s['shotNum'],
            'act': 1 if s['shotNum'] <= 8 else (2 if s['shotNum'] <= 17 else 3),
            'startFrame': s['startFrame'],
            'endFrame': s['endFrame'],
            'startSec': s['startSec'],
            'endSec': s['endSec'],
            'lumaMean': round(float(sl_luma.mean()), 2),
            'lumaStd': round(float(sl_luma.std()), 2),
            'warmthMean': round(float(sl_warm.mean()), 2),
            'warmthDrift': round(float(sl_warm[-1] - sl_warm[0]), 2),
            'satMean': round(float(sl_sat.mean()), 3),
            'madMedian': round(med_mad, 2),
            'madMax': round(max_mad_val, 2),
            'madMaxFrame': max_mad_frame,
            'sharpMean': round(float(sl_sharp.mean()), 2),
            'sharpMin': round(min_sharp_val, 2),
            'sharpMinFrame': min_sharp_frame,
        })

    # Transition boundary metrics (ghosting/sharpness drop + color/luma jump across cut)
    transition_stats = []
    for idx, tr in enumerate(transitions):
        s_prev = shot_stats[idx]
        s_next = shot_stats[idx + 1]
        mid_i = min(n_frames - 1, max(0, tr['midFrame'] - 1))
        pre_i = max(0, tr['startFrame'] - 5)
        post_i = min(n_frames - 1, tr['endFrame'] + 5)
        pre_sharp = float(sharpness[pre_i])
        post_sharp = float(sharpness[post_i])
        mid_sharp = float(sharpness[mid_i])
        ref_sharp = 0.5 * (pre_sharp + post_sharp)
        sharp_drop_pct = round((1.0 - mid_sharp / max(0.01, ref_sharp)) * 100.0, 1)
        luma_jump = round(s_next['lumaMean'] - s_prev['lumaMean'], 2)
        warmth_jump = round(s_next['warmthMean'] - s_prev['warmthMean'], 2)
        transition_stats.append({
            **tr,
            'lumaJump': luma_jump,
            'warmthJump': warmth_jump,
            'midSharpDropPct': sharp_drop_pct,
        })

    # 1) Build 5 Shot-by-Shot Forensic Boards (5 shots x 5 frames/shot = 125 frames across ALL 25 shots!)
    shot_boards = []
    for b_idx in range(5):
        s_slice = timeline[b_idx * 5:(b_idx + 1) * 5]
        items = []
        for s in s_slice:
            # 5 evenly distributed frames strictly inside each shot (avoiding boundary blends):
            # offsets: +0.6s, +2.0s, +3.7s, +5.3s, +6.8s from shot start
            interior_start = s['startFrame'] + 12
            interior_end = min(len(jpg_files), s['endFrame'] - 12)
            sample_frames = np.linspace(interior_start, interior_end, 5).round().astype(int)
            for k, fn in enumerate(sample_frames):
                fn = int(np.clip(fn, 1, len(jpg_files)))
                pos_tag = ['START', 'Q1', 'MID', 'Q3', 'END'][k]
                items.append((fn, f"{s['label']} {pos_tag} f{fn:04d} ({fn/FPS:.1f}s)"))
        out_p = os.path.join(BOARDS_DIR, f"FORENSIC_SHOTS_{b_idx*5+1:03d}_{b_idx*5+5:03d}.jpg")
        build_grid_board(items, cols=5, rows=5, tile_w=384, tile_h=216, out_path=out_p)
        shot_boards.append(out_p)
        print(f'[board] Wrote {os.path.basename(out_p)}')

    # 2) Build 24fps Transition Boundary Board (6 key boundaries x 6 consecutive frames = 36 frames)
    pick_trans = [0, 3, 7, 12, 16, 21]  # 001->002, 004->005, 008->009 (Act1->2), 013->014, 017->018 (Act2->3), 022->023
    tr_items = []
    for ti in pick_trans:
        tr = transitions[ti]
        mf = tr['midFrame']
        # For dissolve (16 frames), step by 3 frames; for xfade (6 frames), consecutive 1-frame step!
        step = 3 if 'dissolve' in tr['type'] else 1
        offsets = [-2 * step, -1 * step, 0, 1 * step, 2 * step, 3 * step]
        for off in offsets:
            fn = int(np.clip(mf + off, 1, len(jpg_files)))
            tr_items.append((fn, f"{tr['from'][-3:]}->{tr['to'][-3:]} f{fn:04d} ({off:+d}f)"))
    tr_board = os.path.join(BOARDS_DIR, 'FORENSIC_TRANSITIONS_24FPS.jpg')
    build_grid_board(tr_items, cols=6, rows=6, tile_w=320, tile_h=180, out_path=tr_board)
    print(f'[board] Wrote {os.path.basename(tr_board)}')

    # 3) Build Top-12 Intra-Shot Anomaly Board (sorted by biggest unexpected MAD spike / blur dip)
    # Pick top 12 highest madMax frames across distinct shots so we always visually verify peak motion/morph moments!
    ranked_spikes = sorted(shot_stats, key=lambda x: x['madMax'] / max(0.5, x['madMedian']), reverse=True)[:12]
    anom_items = []
    for st in ranked_spikes:
        fn = int(np.clip(st['madMaxFrame'], 1, len(jpg_files)))
        ratio = st['madMax'] / max(0.5, st['madMedian'])
        anom_items.append((fn, f"{st['shot']} f{fn:04d} MAD={st['madMax']:.1f} ({ratio:.1f}x)"))
    anom_board = os.path.join(BOARDS_DIR, 'FORENSIC_TOP12_MOTION_SPIKES.jpg')
    build_grid_board(anom_items, cols=4, rows=3, tile_w=480, tile_h=270, out_path=anom_board)
    print(f'[board] Wrote {os.path.basename(anom_board)}')

    # Summary stats
    act_summary = {}
    for act in (1, 2, 3):
        sub = [s for s in shot_stats if s['act'] == act]
        act_summary[f'act{act}'] = {
            'shots': len(sub),
            'lumaMean': round(float(np.mean([s['lumaMean'] for s in sub])), 2),
            'lumaRange': [round(min(s['lumaMean'] for s in sub), 2), round(max(s['lumaMean'] for s in sub), 2)],
            'warmthMean': round(float(np.mean([s['warmthMean'] for s in sub])), 2),
            'warmthRange': [round(min(s['warmthMean'] for s in sub), 2), round(max(s['warmthMean'] for s in sub), 2)],
            'satMean': round(float(np.mean([s['satMean'] for s in sub])), 3),
        }

    avg_xfade_drop = round(float(np.mean([t['midSharpDropPct'] for t in transition_stats if 'xfade' in t['type']])), 1)
    avg_dissolve_drop = round(float(np.mean([t['midSharpDropPct'] for t in transition_stats if 'dissolve' in t['type']])), 1)

    telemetry = {
        'masterFile': MASTER_MP4,
        'fps': FPS,
        'totalFramesDecoded': n_frames,
        'totalJpgsExtracted': len(jpg_files),
        'durationSec': round(n_frames / FPS, 2),
        'actSummary': act_summary,
        'transitionGhostingSummary': {
            'avgInSceneXfadeSharpnessDropPct': avg_xfade_drop,
            'avgActDissolveSharpnessDropPct': avg_dissolve_drop,
            'biggestLumaJumps': sorted(transition_stats, key=lambda t: abs(t['lumaJump']), reverse=True)[:5],
            'biggestWarmthJumps': sorted(transition_stats, key=lambda t: abs(t['warmthJump']), reverse=True)[:5],
        },
        'frozenRunsCount': len(frozen_runs),
        'frozenRuns': frozen_runs,
        'intraShotAnomaliesCount': len(intra_anomalies),
        'intraShotAnomalies': intra_anomalies,
        'shotStats': shot_stats,
        'transitions': transition_stats,
        'boards': {
            'shotBoards': shot_boards,
            'transitionsBoard': tr_board,
            'anomaliesBoard': anom_board,
        },
    }
    out_json = os.path.join(AUDIT_DIR, 'forensic_24fps_telemetry.json')
    with open(out_json, 'w', encoding='utf-8') as f:
        json.dump(telemetry, f, indent=2, ensure_ascii=False)
    print(f'[forensic] Saved telemetry -> {out_json}')
    print(json.dumps({
        'totalFrames': n_frames,
        'frozenRuns': len(frozen_runs),
        'intraAnomalies': len(intra_anomalies),
        'avgXfadeSharpDropPct': avg_xfade_drop,
        'avgDissolveSharpDropPct': avg_dissolve_drop,
        'actSummary': act_summary,
    }, indent=2))


if __name__ == '__main__':
    main()
