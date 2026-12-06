#!/usr/bin/env python3
"""
1STUDIO-FILM V3.2 Deterministic Keyframe Extractor & Visual Telemetry Sampler
Task: V32-01

Pure Python 3 stdlib (+ optional NumPy acceleration) + local FFmpeg/FFprobe.
ZERO hardcoded paths (uses CLI flags, env FFMPEG_PATH/FFPROBE_PATH, or PATH).

Selects deterministic keyframes from any video:
  - Always includes start (frame 0), mid (total//2), end (total-1)
  - Uniform fps sampling across the video duration
  - Top MAD (Mean Absolute Difference) peak frames (scene transitions / jump-cut spikes)
Extracts the exact selected frames to disk via FFmpeg, computes real frame_sha256,
luminance/sharpness/color-cluster/MAD statistics, and emits a deterministic JSON manifest.
"""
import argparse
import hashlib
import json
import math
import os
import shutil
import subprocess
import sys
from datetime import datetime, timezone

try:
    import numpy as np
    HAS_NUMPY = True
except ImportError:
    np = None
    HAS_NUMPY = False

EXTRACTOR_VERSION = "film-core-frame-extractor/3.2.0"

EXIT_CODES = {
    "PASS": 0,
    "ERROR": 1,
    "FAIL": 2,
    "REVIEW": 3,
    "BLOCKED": 4,
}


def resolve_bin(cli_val, env_key, fallback_name):
    if cli_val:
        return cli_val
    if os.environ.get(env_key):
        return os.environ[env_key]
    found = shutil.which(fallback_name)
    return found if found else fallback_name


def sha256_file(path_str):
    h = hashlib.sha256()
    with open(path_str, "rb") as f:
        while True:
            chunk = f.read(65536)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


def parse_rational(raw):
    if not raw or not isinstance(raw, str):
        return 24.0
    s = raw.strip()
    if "/" in s:
        parts = s.split("/", 1)
        try:
            n = float(parts[0])
            d = float(parts[1])
            if n > 0 and d > 0:
                return n / d
        except ValueError:
            return 24.0
    try:
        v = float(s)
        return v if v > 0 else 24.0
    except ValueError:
        return 24.0


def probe_video(ffprobe_bin, video_path, timeout_sec=30):
    try:
        res = subprocess.run(
            [ffprobe_bin, "-v", "error", "-print_format", "json", "-show_format", "-show_streams", video_path],
            capture_output=True,
            text=True,
            timeout=timeout_sec,
            check=False,
        )
    except FileNotFoundError:
        return {"ok": False, "verdict": "BLOCKED", "code": "TOOL_MISSING", "reason": f"ffprobe not found: {ffprobe_bin}"}
    except subprocess.TimeoutExpired:
        return {"ok": False, "verdict": "BLOCKED", "code": "PROBE_TIMEOUT", "reason": "ffprobe timed out"}

    if res.returncode != 0:
        return {
            "ok": False,
            "verdict": "FAIL",
            "code": "INVALID_MEDIA",
            "reason": f"ffprobe exited {res.returncode}: {(res.stderr or '').strip()[:400]}",
        }
    try:
        data = json.loads(res.stdout or "{}")
    except json.JSONDecodeError as exc:
        return {"ok": False, "verdict": "FAIL", "code": "INVALID_MEDIA", "reason": f"ffprobe invalid JSON: {exc}"}

    streams = data.get("streams") or []
    v = next((s for s in streams if s.get("codec_type") == "video"), None)
    if not v:
        return {"ok": False, "verdict": "FAIL", "code": "NO_VIDEO_STREAM", "reason": "No video stream in input"}

    fps = parse_rational(v.get("r_frame_rate") or v.get("avg_frame_rate"))
    dur = float((data.get("format") or {}).get("duration") or v.get("duration") or 0.0)
    nb_frames = int(v["nb_frames"]) if str(v.get("nb_frames", "")).isdigit() else None
    return {
        "ok": True,
        "probe": {
            "width": int(v.get("width") or 0),
            "height": int(v.get("height") or 0),
            "fps": round(fps, 6),
            "r_frame_rate": v.get("r_frame_rate"),
            "duration_sec": round(dur, 6),
            "nb_frames": nb_frames,
            "pix_fmt": v.get("pix_fmt"),
        },
    }


def classify_color_cluster(r, g, b, luma):
    if luma < 22.0:
        return "dark"
    if luma > 230.0 and max(abs(r - g), abs(g - b), abs(r - b)) < 20.0:
        return "bright_neutral"
    mx = max(r, g, b)
    mn = min(r, g, b)
    if mx - mn < 18.0:
        return "neutral"
    if r >= g and r >= b:
        return "warm_yellow" if g > 0.72 * r and b < 0.55 * r else "red_warm"
    if g >= r and g >= b:
        return "green_cyan" if b > 0.72 * g else "green"
    return "blue_cool" if r < 0.65 * b else "magenta_purple"


def analyze_video_stream(ffmpeg_bin, video_path, sample_w=160, sample_h=90, timeout_sec=120):
    cmd = [
        ffmpeg_bin, "-v", "error", "-i", video_path,
        "-vf", f"scale={sample_w}:{sample_h}:flags=area",
        "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1",
    ]
    try:
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    except FileNotFoundError:
        return {"ok": False, "verdict": "BLOCKED", "code": "TOOL_MISSING", "reason": f"ffmpeg not found: {ffmpeg_bin}"}

    frame_bytes = sample_w * sample_h * 3
    frame_stats = []
    prev_arr = None
    prev_bytes = None
    idx = 0

    try:
        while True:
            buf = proc.stdout.read(frame_bytes)
            if len(buf) < frame_bytes:
                break
            if HAS_NUMPY:
                arr = np.frombuffer(buf, dtype=np.uint8).reshape((sample_h, sample_w, 3)).astype(np.float32)
                r_mean = float(arr[:, :, 0].mean())
                g_mean = float(arr[:, :, 1].mean())
                b_mean = float(arr[:, :, 2].mean())
                luma = 0.2126 * arr[:, :, 0] + 0.7152 * arr[:, :, 1] + 0.0722 * arr[:, :, 2]
                mean_luma = float(luma.mean())
                std_luma = float(luma.std())
                gx = np.abs(luma[:, 1:] - luma[:, :-1]).mean()
                gy = np.abs(luma[1:, :] - luma[:-1, :]).mean()
                sharpness = float((gx + gy) * 0.5)
                if prev_arr is not None:
                    mad = float(np.abs(arr - prev_arr).mean())
                else:
                    mad = 0.0
                prev_arr = arr
            else:
                # Pure Python stdlib fallback (CI portable when NumPy is absent)
                n_pix = sample_w * sample_h
                r_sum = 0
                g_sum = 0
                b_sum = 0
                luma_vals = [0.0] * n_pix
                p = 0
                for pi in range(n_pix):
                    rv = buf[p]
                    gv = buf[p + 1]
                    bv = buf[p + 2]
                    p += 3
                    r_sum += rv
                    g_sum += gv
                    b_sum += bv
                    luma_vals[pi] = 0.2126 * rv + 0.7152 * gv + 0.0722 * bv
                r_mean = r_sum / n_pix
                g_mean = g_sum / n_pix
                b_mean = b_sum / n_pix
                mean_luma = sum(luma_vals) / n_pix
                var_luma = sum((v - mean_luma) ** 2 for v in luma_vals) / n_pix
                std_luma = math.sqrt(var_luma)
                # Sample horizontal/vertical gradients on stride 2 for speed
                g_acc = 0.0
                g_cnt = 0
                for row in range(0, sample_h - 1, 2):
                    base = row * sample_w
                    for col in range(0, sample_w - 1, 2):
                        c0 = luma_vals[base + col]
                        g_acc += abs(luma_vals[base + col + 1] - c0) + abs(luma_vals[base + sample_w + col] - c0)
                        g_cnt += 2
                sharpness = g_acc / max(1, g_cnt)
                if prev_bytes is not None:
                    # Stride-3 subsampled MAD over all pixels (deterministic)
                    diff_sum = 0
                    step = 3
                    cnt = 0
                    for bi in range(0, frame_bytes, step):
                        diff_sum += abs(buf[bi] - prev_bytes[bi])
                        cnt += 1
                    mad = diff_sum / max(1, cnt)
                else:
                    mad = 0.0
                prev_bytes = buf

            frame_stats.append({
                "frame_index": idx,
                "mean_luma": round(mean_luma, 3),
                "std_luma": round(std_luma, 3),
                "sharpness": round(sharpness, 3),
                "mad_from_prev": round(mad, 3),
                "rgb_mean": [round(r_mean, 2), round(g_mean, 2), round(b_mean, 2)],
                "color_cluster": classify_color_cluster(r_mean, g_mean, b_mean, mean_luma),
            })
            idx += 1
        _, stderr_bytes = proc.communicate(timeout=timeout_sec)
    except subprocess.TimeoutExpired:
        proc.kill()
        return {"ok": False, "verdict": "BLOCKED", "code": "DECODE_TIMEOUT", "reason": "Video telemetry stream timed out"}

    if proc.returncode != 0 or not frame_stats:
        err = (stderr_bytes or b"").decode("utf-8", errors="replace").strip()
        return {
            "ok": False,
            "verdict": "FAIL",
            "code": "VIDEO_DECODE_FAILED",
            "reason": err[:400] or f"ffmpeg decode failed (exit {proc.returncode}, frames={len(frame_stats)})",
        }
    return {"ok": True, "stats": frame_stats}


def select_keyframe_indices(frame_stats, src_fps, sample_fps, mad_peaks_count, max_frames):
    total = len(frame_stats)
    if total == 0:
        return {}, []

    reasons_by_idx = {}

    def add_idx(i, reason):
        clamped = max(0, min(total - 1, int(i)))
        reasons_by_idx.setdefault(clamped, [])
        if reason not in reasons_by_idx[clamped]:
            reasons_by_idx[clamped].append(reason)

    # 1. Always start, mid, end
    add_idx(0, "start")
    if total > 2:
        add_idx(total // 2, "mid")
    if total > 1:
        add_idx(total - 1, "end")

    # 2. Top MAD peaks (scene cuts / high motion peaks)
    mad_candidates = [
        (s["mad_from_prev"], s["frame_index"])
        for s in frame_stats
        if s["frame_index"] > 0 and s["mad_from_prev"] > 0.0
    ]
    mad_candidates.sort(key=lambda x: (-x[0], x[1]))
    picked_peaks = []
    min_peak_sep = max(2, int(round(src_fps * 0.25)))
    for mad_val, fi in mad_candidates:
        if len(picked_peaks) >= max(0, mad_peaks_count):
            break
        if all(abs(fi - p) >= min_peak_sep for p in picked_peaks):
            picked_peaks.append(fi)
            add_idx(fi, "mad_peak")

    # 3. Uniform fps sampling
    if sample_fps > 0 and src_fps > 0:
        step = max(1, int(round(src_fps / sample_fps)))
        cur = 0
        while cur < total:
            add_idx(cur, "uniform")
            cur += step

    # Cap deterministically at max_frames while preserving start/mid/end/mad_peak priority
    if max_frames > 0 and len(reasons_by_idx) > max_frames:
        priority_set = {0, total // 2, total - 1, *picked_peaks}
        kept = sorted(i for i in reasons_by_idx if i in priority_set)
        uniform_others = sorted(i for i in reasons_by_idx if i not in priority_set)
        remaining = max(0, max_frames - len(kept))
        if remaining > 0 and uniform_others:
            stride = len(uniform_others) / float(remaining)
            for k in range(remaining):
                kept.append(uniform_others[min(len(uniform_others) - 1, int(k * stride))])
        kept_set = set(sorted(kept)[:max_frames])
        reasons_by_idx = {i: reasons_by_idx[i] for i in sorted(kept_set)}

    return reasons_by_idx, sorted(picked_peaks)


def extract_selected_frames(ffmpeg_bin, video_path, out_dir, indices, img_format="png", timeout_sec=120):
    os.makedirs(out_dir, exist_ok=True)
    if not indices:
        return {"ok": True, "paths": {}}

    ext = "jpg" if img_format.lower() in ("jpg", "jpeg") else "png"
    select_expr = "+".join(f"eq(n\\,{i})" for i in indices)
    tmp_pattern = os.path.join(out_dir, f"_raw_seq_%06d.{ext}")
    cmd = [
        ffmpeg_bin, "-y", "-v", "error",
        "-i", video_path,
        "-vf", f"select='{select_expr}'",
        "-fps_mode", "passthrough",
        "-frame_pts", "0",
    ]
    if ext == "jpg":
        cmd.extend(["-q:v", "2"])
    cmd.append(tmp_pattern)

    res = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout_sec, check=False)
    if res.returncode != 0:
        return {
            "ok": False,
            "code": "FRAME_EXTRACT_FAILED",
            "reason": f"ffmpeg frame extract exited {res.returncode}: {(res.stderr or '').strip()[:400]}",
        }

    # Rename sequentially extracted files to deterministic frame_<frame_index>.<ext>
    extracted_paths = {}
    for seq_idx, frame_idx in enumerate(indices, start=1):
        src_path = os.path.join(out_dir, f"_raw_seq_{seq_idx:06d}.{ext}")
        dst_name = f"frame_{frame_idx:06d}.{ext}"
        dst_path = os.path.join(out_dir, dst_name)
        if not os.path.exists(src_path):
            return {
                "ok": False,
                "code": "FRAME_EXTRACT_INCOMPLETE",
                "reason": f"Expected extracted frame {src_path} for index {frame_idx} missing",
            }
        if os.path.exists(dst_path):
            os.unlink(dst_path)
        os.replace(src_path, dst_path)
        extracted_paths[frame_idx] = dst_path

    return {"ok": True, "paths": extracted_paths}


def main():
    parser = argparse.ArgumentParser(description="1STUDIO-FILM V3.2 Deterministic Keyframe Extractor")
    parser.add_argument("--video", required=True, help="Path to input video MP4/MOV")
    parser.add_argument("--out-dir", required=True, help="Directory to save extracted keyframe images")
    parser.add_argument("--fps", type=float, default=1.0, help="Uniform sampling rate in fps (default: 1.0)")
    parser.add_argument("--max-frames", type=int, default=24, help="Maximum keyframes to extract (default: 24)")
    parser.add_argument("--mad-peaks", type=int, default=3, help="Number of top MAD peak frames to include (default: 3)")
    parser.add_argument("--shot-id", default=None, help="Optional shot_id metadata")
    parser.add_argument("--take-id", default=None, help="Optional take_id metadata")
    parser.add_argument("--format", default="png", choices=["png", "jpg", "jpeg"], help="Output frame image format")
    parser.add_argument("--ffmpeg", default=None, help="Path to ffmpeg binary")
    parser.add_argument("--ffprobe", default=None, help="Path to ffprobe binary")
    parser.add_argument("--out", default=None, help="Optional JSON manifest output file path")
    args = parser.parse_args()

    ffmpeg_bin = resolve_bin(args.ffmpeg, "FFMPEG_PATH", "ffmpeg")
    ffprobe_bin = resolve_bin(args.ffprobe, "FFPROBE_PATH", "ffprobe")
    video_path = os.path.abspath(args.video)
    out_dir = os.path.abspath(args.out_dir)

    def emit(payload):
        if args.out:
            os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
            with open(args.out, "w", encoding="utf-8") as f:
                json.dump(payload, f, indent=2, ensure_ascii=False)
        print(json.dumps(payload, indent=2, ensure_ascii=False))
        sys.exit(payload.get("exit_code", EXIT_CODES["ERROR"]))

    if not os.path.exists(video_path):
        emit({
            "schema_version": "1.0.0",
            "extractor_version": EXTRACTOR_VERSION,
            "verdict": "BLOCKED",
            "exit_code": EXIT_CODES["BLOCKED"],
            "code": "VIDEO_NOT_FOUND",
            "reason": f"Video file not found: {video_path}",
        })

    pr = probe_video(ffprobe_bin, video_path)
    if not pr.get("ok"):
        verdict = pr.get("verdict", "BLOCKED")
        emit({
            "schema_version": "1.0.0",
            "extractor_version": EXTRACTOR_VERSION,
            "verdict": verdict,
            "exit_code": EXIT_CODES.get(verdict, EXIT_CODES["BLOCKED"]),
            "code": pr.get("code", "PROBE_FAILED"),
            "reason": pr.get("reason"),
        })

    probe = pr["probe"]
    video_sha256 = sha256_file(video_path)

    analysis = analyze_video_stream(ffmpeg_bin, video_path)
    if not analysis.get("ok"):
        verdict = analysis.get("verdict", "FAIL")
        emit({
            "schema_version": "1.0.0",
            "extractor_version": EXTRACTOR_VERSION,
            "verdict": verdict,
            "exit_code": EXIT_CODES.get(verdict, EXIT_CODES["FAIL"]),
            "code": analysis.get("code", "DECODE_FAILED"),
            "reason": analysis.get("reason"),
        })

    stats = analysis["stats"]
    total_frames = len(stats)
    src_fps = probe["fps"] if probe["fps"] > 0 else 24.0
    reasons_by_idx, mad_peak_indices = select_keyframe_indices(
        stats, src_fps, args.fps, args.mad_peaks, args.max_frames
    )
    selected_indices = sorted(reasons_by_idx.keys())

    ext_res = extract_selected_frames(ffmpeg_bin, video_path, out_dir, selected_indices, args.format)
    if not ext_res.get("ok"):
        emit({
            "schema_version": "1.0.0",
            "extractor_version": EXTRACTOR_VERSION,
            "verdict": "FAIL",
            "exit_code": EXIT_CODES["FAIL"],
            "code": ext_res.get("code", "FRAME_EXTRACT_FAILED"),
            "reason": ext_res.get("reason"),
        })

    frames_out = []
    for fi in selected_indices:
        fp = ext_res["paths"][fi]
        st = stats[fi]
        tc_sec = round(fi / src_fps, 6)
        frames_out.append({
            "frame_index": fi,
            "timecode_sec": tc_sec,
            "reasons": reasons_by_idx[fi],
            "file_path": fp,
            "filename": os.path.basename(fp),
            "frame_sha256": sha256_file(fp),
            "byte_size": os.path.getsize(fp),
            "metrics": {
                "mean_luma": st["mean_luma"],
                "std_luma": st["std_luma"],
                "sharpness": st["sharpness"],
                "mad_from_prev": st["mad_from_prev"],
                "rgb_mean": st["rgb_mean"],
                "color_cluster": st["color_cluster"],
            },
        })

    all_mads = [s["mad_from_prev"] for s in stats]
    all_lumas = [s["mean_luma"] for s in stats]
    max_mad = max(all_mads) if all_mads else 0.0
    mean_luma_all = sum(all_lumas) / max(1, len(all_lumas))
    dark_frames = [s["frame_index"] for s in stats if s["mean_luma"] < 8.0]
    jump_cut_peaks = [
        {"frame_index": s["frame_index"], "mad_from_prev": s["mad_from_prev"], "timecode_sec": round(s["frame_index"] / src_fps, 6)}
        for s in stats
        if s["mad_from_prev"] >= 26.0
    ]

    emit({
        "schema_version": "1.0.0",
        "extractor_version": EXTRACTOR_VERSION,
        "verdict": "PASS",
        "exit_code": EXIT_CODES["PASS"],
        "code": "FRAMES_EXTRACTED",
        "backend_math": "numpy" if HAS_NUMPY else "python_stdlib",
        "video_path": video_path,
        "video_sha256": video_sha256,
        "shot_id": args.shot_id,
        "take_id": args.take_id,
        "out_dir": out_dir,
        "probe": {
            **probe,
            "total_frames_decoded": total_frames,
        },
        "summary": {
            "total_frames_decoded": total_frames,
            "extracted_count": len(frames_out),
            "mean_luma": round(mean_luma_all, 3),
            "max_mad": round(max_mad, 3),
            "mad_peak_indices": mad_peak_indices,
            "dark_frame_count": len(dark_frames),
            "jump_cut_peak_count": len(jump_cut_peaks),
            "jump_cut_peaks": jump_cut_peaks[:10],
        },
        "frames": frames_out,
        "extracted_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z",
    })


if __name__ == "__main__":
    main()
