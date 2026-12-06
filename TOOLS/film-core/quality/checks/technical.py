#!/usr/bin/env python3
"""
1STUDIO-FILM V3.1 Unified Technical & Forensic Video/Audio Detector
Tasks: U11, F10, QA-03, QA-04, QA-05, QA-13, QA-14

Pure Python 3.13 stdlib (+ optional NumPy fast path if installed cleanly).
ZERO hardcoded paths (uses CLI flags, env vars FFMPEG_PATH/FFPROBE_PATH, or PATH).
ZERO hardcoded baseline numbers (NO hardcoded v1InternalJumpCuts=4!).

Enforces identical resize (320x180), identical MAD thresholds, and identical boundary
margin from the versioned policy JSON for BOTH baseline and candidate masters.
Refuses false "% improvement" claims when detector_version or policy_hash differ (QA-13).
"""
import argparse
import hashlib
import json
import math
import os
import re
import shutil
import statistics
import subprocess
import sys
from datetime import datetime, timezone

try:
    import numpy as np
    HAS_NUMPY = True
except ImportError:
    np = None
    HAS_NUMPY = False

DETECTOR_NAME = "film-core-technical-py"
DETECTOR_VERSION = "film-core-technical-py/3.1.0"

EXIT_CODES = {
    "PASS": 0,
    "ERROR": 1,
    "FAIL": 2,
    "REVIEW": 3,
    "BLOCKED": 4,
}

VERDICT_PRIORITY = {
    "PASS": 0,
    "REVIEW": 1,
    "BLOCKED": 2,
    "FAIL": 3,
}


def aggregate_verdicts(verdicts):
    if not verdicts:
        return "BLOCKED"
    best = "PASS"
    for v in verdicts:
        cur = v if v in VERDICT_PRIORITY else "BLOCKED"
        if VERDICT_PRIORITY[cur] > VERDICT_PRIORITY[best]:
            best = cur
    return best


def _normalize_for_canonical(obj):
    if isinstance(obj, bool) or obj is None:
        return obj
    if isinstance(obj, float):
        if math.isfinite(obj) and obj.is_integer():
            return int(obj)
        return obj
    if isinstance(obj, list):
        return [_normalize_for_canonical(x) for x in obj]
    if isinstance(obj, dict):
        return {str(k): _normalize_for_canonical(v) for k, v in obj.items()}
    return obj


def canonical_json(obj):
    return json.dumps(_normalize_for_canonical(obj), sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def sha256_canonical(obj):
    return hashlib.sha256(canonical_json(obj).encode("utf-8")).hexdigest()


def sha256_file(path_str):
    h = hashlib.sha256()
    with open(path_str, "rb") as f:
        while True:
            chunk = f.read(65536)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


def resolve_bin(cli_val, env_key, fallback_name):
    if cli_val:
        return cli_val
    if os.environ.get(env_key):
        return os.environ[env_key]
    found = shutil.which(fallback_name)
    if found:
        return found
    return fallback_name


def parse_rational(raw):
    if not raw or not isinstance(raw, str):
        return None
    s = raw.strip()
    if "/" in s:
        parts = s.split("/", 1)
        try:
            n = int(parts[0])
            d = int(parts[1])
            if n > 0 and d > 0:
                return {"num": n, "den": d, "float": n / d, "raw": s}
        except ValueError:
            return None
    try:
        val = float(s)
        if val > 0:
            return {"num": int(round(val * 1000)), "den": 1000, "float": val, "raw": s}
    except ValueError:
        return None
    return None


def probe_media(ffprobe_bin, master_path, timeout_sec=30):
    try:
        res = subprocess.run(
            [ffprobe_bin, "-v", "error", "-print_format", "json", "-show_format", "-show_streams", master_path],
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
    a = next((s for s in streams if s.get("codec_type") == "audio"), None)
    if not v:
        return {"ok": False, "verdict": "FAIL", "code": "INVALID_MEDIA", "reason": "No video stream found"}

    dur = float((data.get("format") or {}).get("duration") or v.get("duration") or 0.0)
    return {
        "ok": True,
        "verdict": "PASS",
        "probe": {
            "duration_sec": round(dur, 6),
            "width": int(v.get("width") or 0),
            "height": int(v.get("height") or 0),
            "r_frame_rate": v.get("r_frame_rate"),
            "avg_frame_rate": v.get("avg_frame_rate"),
            "fps_rational": parse_rational(v.get("r_frame_rate")),
            "avg_fps_rational": parse_rational(v.get("avg_frame_rate")),
            "nb_frames": int(v["nb_frames"]) if str(v.get("nb_frames", "")).isdigit() else None,
            "pix_fmt": v.get("pix_fmt"),
            "color_space": v.get("color_space"),
            "color_primaries": v.get("color_primaries"),
            "color_transfer": v.get("color_transfer"),
            "has_audio": a is not None,
            "audio_codec": a.get("codec_name") if a else None,
            "audio_sample_rate": int(a["sample_rate"]) if a and str(a.get("sample_rate", "")).isdigit() else None,
            "audio_channels": int(a["channels"]) if a and str(a.get("channels", "")).isdigit() else None,
            "audio_channel_layout": a.get("channel_layout") if a else None,
        },
    }


def check_full_decode(ffmpeg_bin, master_path, timeout_sec=180):
    try:
        res = subprocess.run(
            [ffmpeg_bin, "-hide_banner", "-v", "error", "-xerror", "-i", master_path, "-f", "null", "-"],
            capture_output=True,
            text=True,
            timeout=timeout_sec,
            check=False,
        )
    except FileNotFoundError:
        return {"verdict": "BLOCKED", "code": "TOOL_MISSING", "reason": f"ffmpeg not found: {ffmpeg_bin}"}
    except subprocess.TimeoutExpired:
        return {"verdict": "BLOCKED", "code": "DECODE_TIMEOUT", "reason": "Full stream decode timed out"}

    err = (res.stderr or "").strip()
    if res.returncode != 0 or err:
        return {
            "verdict": "FAIL",
            "code": "FULL_DECODE_FAILED",
            "exit_code": res.returncode,
            "reason": err[:500] or f"ffmpeg decode exited {res.returncode}",
        }
    return {"verdict": "PASS", "code": "FULL_DECODE_OK", "exit_code": 0, "reason": None}


def measure_loudness(ffmpeg_bin, master_path, audio_policy, timeout_sec=120):
    target_i = float(audio_policy.get("loudness_target_lufs", -14.0))
    mix_tp = float(audio_policy.get("mix_target_true_peak_dbtp", -1.5))
    try:
        res = subprocess.run(
            [
                ffmpeg_bin, "-hide_banner", "-i", master_path,
                "-af", f"loudnorm=I={target_i}:TP={mix_tp}:LRA=11:print_format=json",
                "-f", "null", "-",
            ],
            capture_output=True,
            text=True,
            timeout=timeout_sec,
            check=False,
        )
    except FileNotFoundError:
        return {"verdict": "BLOCKED", "code": "TOOL_MISSING", "reason": f"ffmpeg not found: {ffmpeg_bin}"}
    except subprocess.TimeoutExpired:
        return {"verdict": "BLOCKED", "code": "LOUDNESS_TIMEOUT", "reason": "loudnorm measurement timed out"}

    match = re.search(r'\{[\s\S]*?"input_i"[\s\S]*?\}', res.stderr or "")
    if not match:
        return {
            "verdict": "BLOCKED",
            "code": "LOUDNESS_UNMEASURABLE",
            "reason": "Could not parse loudnorm JSON telemetry from ffmpeg stderr",
        }
    try:
        data = json.loads(match.group(0))
    except json.JSONDecodeError as exc:
        return {"verdict": "BLOCKED", "code": "LOUDNESS_PARSE_ERROR", "reason": str(exc)}

    def safe_float(val):
        try:
            f = float(val)
            return f if math.isfinite(f) else None
        except (TypeError, ValueError):
            return None

    integrated = safe_float(data.get("input_i"))
    true_peak = safe_float(data.get("input_tp"))
    lra = safe_float(data.get("input_lra"))

    min_lufs = float(audio_policy.get("loudness_min_lufs", -15.0))
    max_lufs = float(audio_policy.get("loudness_max_lufs", -13.0))
    max_tp = float(audio_policy.get("true_peak_max_dbtp", -1.0))

    reasons = []
    if integrated is None:
        reasons.append("LOUDNESS_INTEGRATED_INFINITE_OR_SILENT")
    elif integrated < min_lufs or integrated > max_lufs:
        reasons.append("LOUDNESS_OUT_OF_RANGE")
    if true_peak is None:
        reasons.append("TRUE_PEAK_UNMEASURABLE")
    elif true_peak > max_tp:
        reasons.append("TRUE_PEAK_EXCEEDED")

    verdict = "PASS" if not reasons else "FAIL"
    return {
        "verdict": verdict,
        "reason_codes": reasons,
        "measured": {
            "integrated_lufs": integrated,
            "true_peak_dbtp": true_peak,
            "lra": lra,
        },
        "expected": {
            "min_lufs": min_lufs,
            "max_lufs": max_lufs,
            "max_true_peak_dbtp": max_tp,
        },
    }


def _stream_frames_numpy(ffmpeg_bin, master_path, w, h):
    cmd = [
        ffmpeg_bin, "-v", "error", "-i", master_path,
        "-vf", f"scale={w}:{h}:flags=area",
        "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1",
    ]
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    frame_bytes = w * h * 3
    lumas, warms, edges, mads = [], [], [], []
    prev = None
    while True:
        buf = proc.stdout.read(frame_bytes)
        if len(buf) < frame_bytes:
            break
        arr = np.frombuffer(buf, dtype=np.uint8).reshape(h, w, 3).astype(np.float32)
        r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
        y = 0.2126 * r + 0.7152 * g + 0.0722 * b
        lumas.append(float(y.mean()))
        warms.append(float(r.mean() - b.mean()))
        gx = float(np.abs(np.diff(y, axis=1)).mean())
        gy = float(np.abs(np.diff(y, axis=0)).mean())
        edges.append(gx + gy)
        if prev is not None:
            mads.append(float(np.mean(np.abs(arr - prev))))
        else:
            mads.append(0.0)
        prev = arr
    stderr_out = proc.stderr.read().decode("utf-8", errors="replace")
    rc = proc.wait()
    return rc, stderr_out, lumas, warms, edges, mads


def _stream_frames_stdlib(ffmpeg_bin, master_path, w, h):
    cmd = [
        ffmpeg_bin, "-v", "error", "-i", master_path,
        "-vf", f"scale={w}:{h}:flags=area",
        "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1",
    ]
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    frame_bytes = w * h * 3
    n_pix = w * h
    lumas, warms, edges, mads = [], [], [], []
    prev = None
    while True:
        buf = proc.stdout.read(frame_bytes)
        if len(buf) < frame_bytes:
            break
        r_sum = 0.0
        g_sum = 0.0
        b_sum = 0.0
        y_vals = [0.0] * n_pix
        for p in range(n_pix):
            i3 = p * 3
            rv = buf[i3]
            gv = buf[i3 + 1]
            bv = buf[i3 + 2]
            r_sum += rv
            g_sum += gv
            b_sum += bv
            y_vals[p] = 0.2126 * rv + 0.7152 * gv + 0.0722 * bv
        lumas.append((0.2126 * r_sum + 0.7152 * g_sum + 0.0722 * b_sum) / n_pix)
        warms.append((r_sum - b_sum) / n_pix)
        gx_sum = 0.0
        for row in range(h):
            base = row * w
            for col in range(w - 1):
                gx_sum += abs(y_vals[base + col + 1] - y_vals[base + col])
        gy_sum = 0.0
        for row in range(h - 1):
            base = row * w
            next_base = (row + 1) * w
            for col in range(w):
                gy_sum += abs(y_vals[next_base + col] - y_vals[base + col])
        edges.append(gx_sum / max(1, h * (w - 1)) + gy_sum / max(1, (h - 1) * w))
        if prev is not None:
            diff_sum = sum(abs(a - b) for a, b in zip(buf, prev))
            mads.append(diff_sum / frame_bytes)
        else:
            mads.append(0.0)
        prev = buf
    stderr_out = proc.stderr.read().decode("utf-8", errors="replace")
    rc = proc.wait()
    return rc, stderr_out, lumas, warms, edges, mads


def compute_forensic_telemetry(ffmpeg_bin, master_path, policy, edl=None):
    det_cfg = policy.get("forensic_detector") or {}
    w = int(det_cfg.get("resize_width", 320))
    h = int(det_cfg.get("resize_height", 180))
    margin = int(det_cfg.get("boundary_margin_frames", 15))
    mad_thresh = float(det_cfg.get("jump_cut_mad_threshold", 26.0))
    ratio_thresh = float(det_cfg.get("jump_cut_ratio_threshold", 4.5))
    freeze_thresh = float(det_cfg.get("freeze_mad_threshold", 0.35))
    freeze_min_run = int(det_cfg.get("freeze_min_run_frames", 4))
    black_thresh = float(det_cfg.get("black_luma_threshold", 8.0))

    try:
        if HAS_NUMPY:
            rc, err, lumas, warms, edges, mads = _stream_frames_numpy(ffmpeg_bin, master_path, w, h)
        else:
            rc, err, lumas, warms, edges, mads = _stream_frames_stdlib(ffmpeg_bin, master_path, w, h)
    except FileNotFoundError:
        return {"verdict": "BLOCKED", "code": "TOOL_MISSING", "reason": f"ffmpeg not found: {ffmpeg_bin}"}

    if rc != 0 or not lumas:
        return {
            "verdict": "FAIL",
            "code": "TELEMETRY_STREAM_FAILED",
            "reason": (err or "No frames decoded")[:400],
        }

    n_frames = len(lumas)
    windows = []
    if edl and isinstance(edl.get("shots"), list) and edl["shots"]:
        for s in edl["shots"]:
            windows.append({
                "shot_id": s.get("shot_id", f"SHOT_{len(windows)+1:03d}"),
                "act_id": str(s.get("act_id", "act_1")),
                "start_frame": int(s.get("timeline_start_frame", 0)),
                "end_frame": int(s.get("timeline_end_frame", n_frames)),
            })
    else:
        windows.append({
            "shot_id": "FULL_MASTER",
            "act_id": "all",
            "start_frame": 0,
            "end_frame": n_frames,
        })

    shot_stats = []
    internal_jump_cuts = []
    freeze_runs = []
    black_frames = [i for i, lv in enumerate(lumas) if lv < black_thresh]

    for win in windows:
        s_raw = max(0, min(n_frames - 1, win["start_frame"]))
        e_raw = max(s_raw + 1, min(n_frames, win["end_frame"]))
        seg_len = e_raw - s_raw
        eff_margin = margin if seg_len > (margin * 2 + 4) else max(0, seg_len // 6)
        s_f = s_raw + eff_margin
        e_f = max(s_f + 1, e_raw - eff_margin)

        seg_l = lumas[s_f:e_f]
        seg_w = warms[s_f:e_f]
        seg_e = edges[s_f:e_f]
        seg_m = mads[min(s_f + 1, e_f):e_f]

        med_m = float(statistics.median(seg_m)) if seg_m else 0.0
        max_m = float(max(seg_m)) if seg_m else 0.0
        ratio = max_m / max(med_m, 0.5)
        is_cut = bool(max_m > mad_thresh and ratio > ratio_thresh)
        if is_cut:
            internal_jump_cuts.append(win["shot_id"])

        # Freeze run check inside shot
        run_len = 0
        run_start = None
        for idx_rel, mv in enumerate(seg_m):
            if mv < freeze_thresh:
                if run_len == 0:
                    run_start = s_f + 1 + idx_rel
                run_len += 1
            else:
                if run_len >= freeze_min_run:
                    freeze_runs.append({"shot_id": win["shot_id"], "start_frame": run_start, "frames": run_len})
                run_len = 0
        if run_len >= freeze_min_run:
            freeze_runs.append({"shot_id": win["shot_id"], "start_frame": run_start, "frames": run_len})

        shot_stats.append({
            "shot_id": win["shot_id"],
            "act_id": win["act_id"],
            "start_frame": s_raw,
            "end_frame": e_raw,
            "luma_mean": round(sum(seg_l) / len(seg_l), 2),
            "warmth_mean": round(sum(seg_w) / len(seg_w), 2),
            "edge_mean": round(sum(seg_e) / len(seg_e), 2),
            "med_mad": round(med_m, 2),
            "max_mad": round(max_m, 2),
            "mad_ratio": round(ratio, 2),
            "internal_jump_cut": is_cut,
        })

    # Same-act transition luma/warmth deltas
    same_act_dluma = []
    same_act_dwarm = []
    transitions = []
    for i in range(len(shot_stats) - 1):
        a = shot_stats[i]
        b = shot_stats[i + 1]
        dl = round(b["luma_mean"] - a["luma_mean"], 2)
        dw = round(b["warmth_mean"] - a["warmth_mean"], 2)
        same_act = a["act_id"] == b["act_id"]
        if same_act:
            same_act_dluma.append(abs(dl))
            same_act_dwarm.append(abs(dw))
        transitions.append({
            "from_shot_id": a["shot_id"],
            "to_shot_id": b["shot_id"],
            "same_act": same_act,
            "delta_luma": dl,
            "delta_warmth": dw,
        })

    return {
        "verdict": "PASS" if not internal_jump_cuts else "REVIEW",
        "reason_codes": [] if not internal_jump_cuts else ["INTERNAL_JUMP_CUT_DETECTED"],
        "detector_config": {
            "resize_width": w,
            "resize_height": h,
            "boundary_margin_frames": margin,
            "jump_cut_mad_threshold": mad_thresh,
            "jump_cut_ratio_threshold": ratio_thresh,
            "freeze_mad_threshold": freeze_thresh,
            "freeze_min_run_frames": freeze_min_run,
            "numpy_backend": HAS_NUMPY,
        },
        "frames_analyzed": n_frames,
        "internal_jump_cut_count": len(internal_jump_cuts),
        "internal_jump_cut_shots": internal_jump_cuts,
        "freeze_run_count": len(freeze_runs),
        "freeze_runs": freeze_runs[:50],
        "black_frame_count": len(black_frames),
        "same_act_mean_abs_dluma": round(sum(same_act_dluma) / len(same_act_dluma), 2) if same_act_dluma else None,
        "same_act_max_abs_dluma": round(max(same_act_dluma), 2) if same_act_dluma else None,
        "same_act_mean_abs_dwarmth": round(sum(same_act_dwarm) / len(same_act_dwarm), 2) if same_act_dwarm else None,
        "shots": shot_stats,
        "transitions": transitions,
    }


def _make_qa_check(
    *,
    run_id,
    episode_id,
    check_id,
    execution_status,
    verdict,
    reason_codes,
    severity,
    master_sha,
    master_artifact_id,
    policy_version,
    policy_hash,
    timestamp_iso,
    expected=None,
    observed=None,
    reason=None,
):
    """Build a canonical qa-result.v1 compliant check entry (deterministic for QA-14)."""
    # qa-result.v1 invariant: PENDING => verdict must be None; never emit illegal execution_status="BLOCKED"
    if execution_status == "PENDING":
        verdict = None
    elif execution_status not in ("PENDING", "RUNNING", "COMPLETED", "ERROR"):
        execution_status = "ERROR"
    ev_sha = master_sha if (isinstance(master_sha, str) and len(master_sha) == 64) else sha256_canonical({"check_id": check_id, "run_id": run_id})
    item = {
        "schema_version": "1.0.0",
        "run_id": run_id,
        "episode_id": episode_id,
        "shot_id": None,
        "take_id": None,
        "check_id": check_id,
        "execution_status": execution_status,
        "verdict": verdict,
        "applicability": True,
        "reason_codes": [str(r) for r in (reason_codes or []) if r],
        "severity": severity,
        "evidence": [
            {
                "artifact_id": master_artifact_id,
                "sha256": ev_sha,
            }
        ],
        "detector_name": DETECTOR_NAME,
        "detector_version": DETECTOR_VERSION,
        "policy_version": policy_version,
        "policy_hash": policy_hash,
        "evidence_freshness": "FRESH",
        "started_at": timestamp_iso,
        "finished_at": None if execution_status == "PENDING" else timestamp_iso,
        "actor_type": "service",
        "actor_id": DETECTOR_NAME,
    }
    if expected is not None:
        item["expected"] = expected
    if observed is not None:
        item["observed"] = observed
    if reason is not None:
        item["reason"] = reason
    return item


def analyze_master(master_path, policy, policy_hash, edl=None, ffmpeg_bin="ffmpeg", ffprobe_bin="ffprobe",
                   skip_loudness=False, runtime_mode="locked"):
    policy_version = policy.get("policy_version", "unknown")
    episode_id = (edl.get("episode_id") if isinstance(edl, dict) else None) or "UNKNOWN_EPISODE"

    if not os.path.exists(master_path):
        return {
            "schema_version": "1.0.0",
            "detector_name": DETECTOR_NAME,
            "detector_version": DETECTOR_VERSION,
            "policy_version": policy_version,
            "policy_hash": policy_hash,
            "master_path": os.path.abspath(master_path),
            "master_sha256": None,
            "verdict": "BLOCKED",
            "exit_code": EXIT_CODES["BLOCKED"],
            "code": "MASTER_FILE_NOT_FOUND",
            "checks": [],
        }

    master_sha = sha256_file(master_path)
    byte_size = os.path.getsize(master_path)
    run_id = f"qa_tech_{master_sha[:12]}_{policy_hash[:12]}"
    master_artifact_id = f"master_{master_sha[:12]}"
    # Deterministic file-mtime ISO timestamp so repeated identical runs satisfy QA-14 AND IsoDateTime schema!
    mtime_iso = datetime.fromtimestamp(os.path.getmtime(master_path), tz=timezone.utc).isoformat().replace("+00:00", "Z")
    checks = []

    # 1. Probe
    pr_res = probe_media(ffprobe_bin, master_path)
    if not pr_res["ok"]:
        checks.append(_make_qa_check(
            run_id=run_id,
            episode_id=episode_id,
            check_id="technical.video_profile",
            execution_status="COMPLETED" if pr_res["verdict"] == "FAIL" else "ERROR",
            verdict=pr_res["verdict"],
            reason_codes=[pr_res["code"]],
            severity="critical",
            master_sha=master_sha,
            master_artifact_id=master_artifact_id,
            policy_version=policy_version,
            policy_hash=policy_hash,
            timestamp_iso=mtime_iso,
            reason=pr_res["reason"],
        ))
        verdict = pr_res["verdict"]
        return {
            "schema_version": "1.0.0",
            "detector_name": DETECTOR_NAME,
            "detector_version": DETECTOR_VERSION,
            "policy_version": policy_version,
            "policy_hash": policy_hash,
            "master_path": os.path.abspath(master_path),
            "master_sha256": master_sha,
            "byte_size": byte_size,
            "verdict": verdict,
            "exit_code": EXIT_CODES[verdict],
            "checks": checks,
            "analyzed_at": datetime.now(timezone.utc).isoformat(),
        }

    p = pr_res["probe"]

    # 2. Full decode
    dec = check_full_decode(ffmpeg_bin, master_path)
    checks.append(_make_qa_check(
        run_id=run_id,
        episode_id=episode_id,
        check_id="technical.decode",
        execution_status="COMPLETED" if dec["verdict"] in ("PASS", "FAIL") else "ERROR",
        verdict=dec["verdict"],
        reason_codes=[] if dec["verdict"] == "PASS" else [dec["code"]],
        severity="critical",
        master_sha=master_sha,
        master_artifact_id=master_artifact_id,
        policy_version=policy_version,
        policy_hash=policy_hash,
        timestamp_iso=mtime_iso,
        observed={"exit_code": dec.get("exit_code")},
        reason=dec.get("reason"),
    ))

    # 3. Video profile check (QA-04, MAJ-02 #6: fail-closed color_space / color_primaries / color_trc!)
    vpol = policy.get("video") or {}
    v_reasons = []
    if vpol.get("width") and p["width"] != int(vpol["width"]):
        v_reasons.append("VIDEO_WIDTH_MISMATCH")
    if vpol.get("height") and p["height"] != int(vpol["height"]):
        v_reasons.append("VIDEO_HEIGHT_MISMATCH")
    if vpol.get("pix_fmt") and p["pix_fmt"] != vpol["pix_fmt"]:
        v_reasons.append("VIDEO_PIX_FMT_MISMATCH")
    if vpol.get("color_space") and p["color_space"] != vpol["color_space"]:
        v_reasons.append("VIDEO_COLORSPACE_MISMATCH")
    if vpol.get("color_primaries") and p["color_primaries"] != vpol["color_primaries"]:
        v_reasons.append("VIDEO_COLOR_PRIMARIES_MISMATCH")
    if vpol.get("color_trc") and p["color_transfer"] != vpol["color_trc"]:
        v_reasons.append("VIDEO_COLOR_TRC_MISMATCH")
    if vpol.get("fps_num") and vpol.get("fps_den"):
        exp_fps = float(vpol["fps_num"]) / float(vpol["fps_den"])
        r_fps = p["fps_rational"]["float"] if p["fps_rational"] else None
        avg_fps = p["avg_fps_rational"]["float"] if p["avg_fps_rational"] else None
        if r_fps is None or abs(r_fps - exp_fps) > 0.05:
            v_reasons.append("VIDEO_FPS_MISMATCH")
        if vpol.get("cfr_required") and r_fps and avg_fps and abs(r_fps - avg_fps) > 0.15:
            v_reasons.append("VIDEO_NOT_CFR")
    checks.append(_make_qa_check(
        run_id=run_id,
        episode_id=episode_id,
        check_id="technical.video_profile",
        execution_status="COMPLETED",
        verdict="PASS" if not v_reasons else "FAIL",
        reason_codes=v_reasons,
        severity="critical",
        master_sha=master_sha,
        master_artifact_id=master_artifact_id,
        policy_version=policy_version,
        policy_hash=policy_hash,
        timestamp_iso=mtime_iso,
        expected=vpol,
        observed={
            "width": p["width"],
            "height": p["height"],
            "r_frame_rate": p["r_frame_rate"],
            "avg_frame_rate": p["avg_frame_rate"],
            "pix_fmt": p["pix_fmt"],
            "color_space": p["color_space"],
            "color_primaries": p["color_primaries"],
            "color_transfer": p["color_transfer"],
        },
    ))

    # 4. Audio profile check (QA-04)
    apol = policy.get("audio") or {}
    a_reasons = []
    if not p["has_audio"]:
        a_reasons.append("MISSING_AUDIO_STREAM")
    else:
        if apol.get("channels") and p["audio_channels"] != int(apol["channels"]):
            a_reasons.append("AUDIO_CHANNELS_MISMATCH")
        if apol.get("sample_rate") and p["audio_sample_rate"] != int(apol["sample_rate"]):
            a_reasons.append("AUDIO_SAMPLE_RATE_MISMATCH")
    checks.append(_make_qa_check(
        run_id=run_id,
        episode_id=episode_id,
        check_id="technical.audio_profile",
        execution_status="COMPLETED",
        verdict="PASS" if not a_reasons else "FAIL",
        reason_codes=a_reasons,
        severity="critical",
        master_sha=master_sha,
        master_artifact_id=master_artifact_id,
        policy_version=policy_version,
        policy_hash=policy_hash,
        timestamp_iso=mtime_iso,
        expected={"channels": apol.get("channels"), "sample_rate": apol.get("sample_rate")},
        observed={
            "has_audio": p["has_audio"],
            "channels": p["audio_channels"],
            "sample_rate": p["audio_sample_rate"],
            "codec": p["audio_codec"],
        },
    ))

    # 5. Loudness check (QA-04, CRIT-02: PENDING => verdict MUST be None!)
    if skip_loudness:
        checks.append(_make_qa_check(
            run_id=run_id,
            episode_id=episode_id,
            check_id="technical.loudness",
            execution_status="PENDING",
            verdict=None,
            reason_codes=["LOUDNESS_CHECK_SKIPPED"],
            severity="major",
            master_sha=master_sha,
            master_artifact_id=master_artifact_id,
            policy_version=policy_version,
            policy_hash=policy_hash,
            timestamp_iso=mtime_iso,
        ))
    elif not p["has_audio"]:
        checks.append(_make_qa_check(
            run_id=run_id,
            episode_id=episode_id,
            check_id="technical.loudness",
            execution_status="COMPLETED",
            verdict="FAIL",
            reason_codes=["MISSING_AUDIO_STREAM"],
            severity="critical",
            master_sha=master_sha,
            master_artifact_id=master_artifact_id,
            policy_version=policy_version,
            policy_hash=policy_hash,
            timestamp_iso=mtime_iso,
        ))
    else:
        loud = measure_loudness(ffmpeg_bin, master_path, apol)
        checks.append(_make_qa_check(
            run_id=run_id,
            episode_id=episode_id,
            check_id="technical.loudness",
            execution_status="COMPLETED" if loud["verdict"] in ("PASS", "FAIL") else "ERROR",
            verdict=loud["verdict"],
            reason_codes=loud.get("reason_codes") or ([loud["code"]] if loud.get("code") else []),
            severity="critical",
            master_sha=master_sha,
            master_artifact_id=master_artifact_id,
            policy_version=policy_version,
            policy_hash=policy_hash,
            timestamp_iso=mtime_iso,
            expected=loud.get("expected"),
            observed=loud.get("measured"),
            reason=loud.get("reason"),
        ))

    # 6. Runtime policy check (QA-03, PP-07)
    rpol = policy.get("runtime") or {}
    target_sec = float(rpol.get("target_duration_sec", 180.0))
    tol_pct = float(rpol.get("tolerance_pct", 0.03))
    min_sec = float(rpol.get("min_duration_sec", round(target_sec * (1.0 - tol_pct), 4)))
    max_sec = float(rpol.get("max_duration_sec", round(target_sec * (1.0 + tol_pct), 4)))
    dur_sec = p["duration_sec"]
    in_runtime_bounds = (min_sec <= dur_sec <= max_sec)
    if in_runtime_bounds:
        rt_verdict = "PASS"
        rt_reasons = []
    else:
        rt_verdict = "REVIEW" if runtime_mode == "legacy_review" else "FAIL"
        rt_reasons = ["RUNTIME_OUTSIDE_POLICY_RANGE"]
    checks.append(_make_qa_check(
        run_id=run_id,
        episode_id=episode_id,
        check_id="technical.runtime_policy",
        execution_status="COMPLETED",
        verdict=rt_verdict,
        reason_codes=rt_reasons,
        severity="critical",
        master_sha=master_sha,
        master_artifact_id=master_artifact_id,
        policy_version=policy_version,
        policy_hash=policy_hash,
        timestamp_iso=mtime_iso,
        expected={"target_duration_sec": target_sec, "min_duration_sec": min_sec, "max_duration_sec": max_sec, "tolerance_pct": tol_pct},
        observed={"duration_sec": dur_sec},
    ))

    # 7. Unified forensic telemetry (same resize & MAD thresholds for V1/V2!)
    telem = compute_forensic_telemetry(ffmpeg_bin, master_path, policy, edl=edl)
    checks.append(_make_qa_check(
        run_id=run_id,
        episode_id=episode_id,
        check_id="technical.forensic_telemetry",
        execution_status="COMPLETED" if telem["verdict"] in ("PASS", "REVIEW", "FAIL") else "ERROR",
        verdict=telem["verdict"],
        reason_codes=telem.get("reason_codes") or ([telem["code"]] if telem.get("code") else []),
        severity="major",
        master_sha=master_sha,
        master_artifact_id=master_artifact_id,
        policy_version=policy_version,
        policy_hash=policy_hash,
        timestamp_iso=mtime_iso,
        observed={
            "frames_analyzed": telem.get("frames_analyzed"),
            "internal_jump_cut_count": telem.get("internal_jump_cut_count"),
            "internal_jump_cut_shots": telem.get("internal_jump_cut_shots"),
            "freeze_run_count": telem.get("freeze_run_count"),
            "black_frame_count": telem.get("black_frame_count"),
        },
    ))

    agg_verdict = aggregate_verdicts([c["verdict"] if c["verdict"] is not None else "BLOCKED" for c in checks])
    return {
        "schema_version": "1.0.0",
        "detector_name": DETECTOR_NAME,
        "detector_version": DETECTOR_VERSION,
        "policy_version": policy_version,
        "policy_hash": policy_hash,
        "master_path": os.path.abspath(master_path),
        "master_sha256": master_sha,
        "byte_size": byte_size,
        "edl_hash": edl.get("edl_hash") if isinstance(edl, dict) else None,
        "probe": p,
        "telemetry": telem,
        "checks": checks,
        "verdict": agg_verdict,
        "exit_code": EXIT_CODES[agg_verdict],
        "analyzed_at": datetime.now(timezone.utc).isoformat(),
    }


def compare_reports(candidate_report, baseline_report):
    """
    Compare two technical reports ONLY when detector_version and policy_hash match (QA-13).
    Never emits misleading '% improvement' across mismatched detector configs or hardcoded baselines!
    """
    b_det = baseline_report.get("detector_version")
    c_det = candidate_report.get("detector_version")
    b_pol = baseline_report.get("policy_hash")
    c_pol = candidate_report.get("policy_hash")

    mismatches = []
    if not b_det or b_det != c_det:
        mismatches.append({"field": "detector_version", "baseline": b_det, "candidate": c_det})
    if not b_pol or b_pol != c_pol:
        mismatches.append({"field": "policy_hash", "baseline": b_pol, "candidate": c_pol})

    b_cfg = (baseline_report.get("telemetry") or {}).get("detector_config") or {}
    c_cfg = (candidate_report.get("telemetry") or {}).get("detector_config") or {}
    for key in ("resize_width", "resize_height", "boundary_margin_frames", "jump_cut_mad_threshold", "jump_cut_ratio_threshold"):
        if b_cfg.get(key) != c_cfg.get(key):
            mismatches.append({"field": f"detector_config.{key}", "baseline": b_cfg.get(key), "candidate": c_cfg.get(key)})

    if mismatches:
        return {
            "comparable": False,
            "reason": "INCOMPARABLE_CONFIG",
            "mismatches": mismatches,
            "baseline_master_sha256": baseline_report.get("master_sha256"),
            "candidate_master_sha256": candidate_report.get("master_sha256"),
            "deltas": None,
        }

    bt = baseline_report.get("telemetry") or {}
    ct = candidate_report.get("telemetry") or {}

    def diff_num(a, b):
        if a is None or b is None:
            return None
        return round(float(b) - float(a), 3)

    return {
        "comparable": True,
        "reason": "CONFIG_AND_POLICY_MATCHED",
        "detector_version": c_det,
        "policy_hash": c_pol,
        "baseline_master_sha256": baseline_report.get("master_sha256"),
        "candidate_master_sha256": candidate_report.get("master_sha256"),
        "deltas": {
            "internal_jump_cut_count": {
                "baseline": bt.get("internal_jump_cut_count"),
                "candidate": ct.get("internal_jump_cut_count"),
                "delta": diff_num(bt.get("internal_jump_cut_count"), ct.get("internal_jump_cut_count")),
            },
            "same_act_mean_abs_dluma": {
                "baseline": bt.get("same_act_mean_abs_dluma"),
                "candidate": ct.get("same_act_mean_abs_dluma"),
                "delta": diff_num(bt.get("same_act_mean_abs_dluma"), ct.get("same_act_mean_abs_dluma")),
            },
            "same_act_max_abs_dluma": {
                "baseline": bt.get("same_act_max_abs_dluma"),
                "candidate": ct.get("same_act_max_abs_dluma"),
                "delta": diff_num(bt.get("same_act_max_abs_dluma"), ct.get("same_act_max_abs_dluma")),
            },
            "same_act_mean_abs_dwarmth": {
                "baseline": bt.get("same_act_mean_abs_dwarmth"),
                "candidate": ct.get("same_act_mean_abs_dwarmth"),
                "delta": diff_num(bt.get("same_act_mean_abs_dwarmth"), ct.get("same_act_mean_abs_dwarmth")),
            },
            "freeze_run_count": {
                "baseline": bt.get("freeze_run_count"),
                "candidate": ct.get("freeze_run_count"),
                "delta": diff_num(bt.get("freeze_run_count"), ct.get("freeze_run_count")),
            },
        },
    }


def main():
    parser = argparse.ArgumentParser(description="1STUDIO-FILM V3.1 Unified Technical & Forensic Detector")
    parser.add_argument("--policy", required=True, help="Path to versioned policy JSON")
    parser.add_argument("--master", required=False, help="Path to candidate master video file")
    parser.add_argument("--edl", required=False, help="Optional path to compiled EDL JSON")
    parser.add_argument("--compare-baseline", required=False, help="Optional baseline JSON report or baseline MP4 video")
    parser.add_argument("--candidate-report", required=False, help="Compare two existing JSON reports without re-decoding")
    parser.add_argument("--ffmpeg", required=False, help="Optional ffmpeg binary path")
    parser.add_argument("--ffprobe", required=False, help="Optional ffprobe binary path")
    parser.add_argument("--skip-loudness", action="store_true", help="Skip loudnorm measurement (marks loudness BLOCKED)")
    parser.add_argument("--runtime-mode", choices=["locked", "legacy_review"], default="locked")
    parser.add_argument("--out", required=False, help="Optional JSON output file path")
    args = parser.parse_args()

    if not os.path.exists(args.policy):
        out = {
            "verdict": "BLOCKED",
            "exit_code": EXIT_CODES["BLOCKED"],
            "code": "POLICY_NOT_FOUND",
            "reason": f"Policy file not found: {args.policy}",
        }
        print(json.dumps(out, indent=2, ensure_ascii=False))
        sys.exit(EXIT_CODES["BLOCKED"])

    with open(args.policy, "r", encoding="utf-8-sig") as f:
        policy = json.load(f)
    policy_hash = sha256_canonical(policy)

    edl = None
    if args.edl:
        with open(args.edl, "r", encoding="utf-8-sig") as f:
            edl = json.load(f)

    ffmpeg_bin = resolve_bin(args.ffmpeg, "FFMPEG_PATH", "ffmpeg")
    ffprobe_bin = resolve_bin(args.ffprobe, "FFPROBE_PATH", "ffprobe")

    if args.candidate_report and args.compare_baseline:
        with open(args.candidate_report, "r", encoding="utf-8-sig") as f:
            cand = json.load(f)
        with open(args.compare_baseline, "r", encoding="utf-8-sig") as f:
            base = json.load(f)
        cmp_res = compare_reports(cand, base)
        verdict = "PASS" if cmp_res["comparable"] else "REVIEW"
        result = {
            "schema_version": "1.0.0",
            "detector_version": DETECTOR_VERSION,
            "policy_hash": policy_hash,
            "comparison": cmp_res,
            "verdict": verdict,
            "exit_code": EXIT_CODES[verdict],
        }
    elif args.master:
        result = analyze_master(
            args.master,
            policy,
            policy_hash,
            edl=edl,
            ffmpeg_bin=ffmpeg_bin,
            ffprobe_bin=ffprobe_bin,
            skip_loudness=args.skip_loudness,
            runtime_mode=args.runtime_mode,
        )
        if args.compare_baseline:
            if not os.path.exists(args.compare_baseline):
                result["comparison"] = {
                    "comparable": False,
                    "reason": "BASELINE_NOT_FOUND",
                    "path": args.compare_baseline,
                }
            elif args.compare_baseline.lower().endswith(".json"):
                with open(args.compare_baseline, "r", encoding="utf-8-sig") as f:
                    base_rep = json.load(f)
                result["comparison"] = compare_reports(result, base_rep)
            else:
                base_rep = analyze_master(
                    args.compare_baseline,
                    policy,
                    policy_hash,
                    edl=None,
                    ffmpeg_bin=ffmpeg_bin,
                    ffprobe_bin=ffprobe_bin,
                    skip_loudness=args.skip_loudness,
                    runtime_mode=args.runtime_mode,
                )
                result["comparison"] = compare_reports(result, base_rep)
    else:
        out = {
            "verdict": "BLOCKED",
            "exit_code": EXIT_CODES["BLOCKED"],
            "code": "MISSING_MASTER_INPUT",
            "reason": "Provide --master <video> or (--candidate-report and --compare-baseline)",
        }
        print(json.dumps(out, indent=2, ensure_ascii=False))
        sys.exit(EXIT_CODES["BLOCKED"])

    if args.out:
        os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
        with open(args.out, "w", encoding="utf-8") as f:
            json.dump(result, f, indent=2, ensure_ascii=False)

    print(json.dumps(result, indent=2, ensure_ascii=False))
    sys.exit(int(result.get("exit_code", EXIT_CODES["ERROR"])))


if __name__ == "__main__":
    main()
