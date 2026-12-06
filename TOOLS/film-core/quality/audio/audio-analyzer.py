#!/usr/bin/env python3
"""
1STUDIO-FILM V3.2 Real Audio Spectral Analyzer, Unwanted-BGM Detector & Optional Whisper ASR
Task: V32-02

Pure Python 3 stdlib (+ optional NumPy FFT fast path) + local FFmpeg/FFprobe.
ZERO hardcoded paths (discovers ffmpeg/ffprobe/whisper/subtitle-all via CLI flags, env vars, or PATH).

Capabilities:
  1. Decodes real audio PCM (16 kHz mono s16le) from any MP4/MOV/WAV via FFmpeg.
  2. Runs real Hann-windowed FFT spectral analysis (NumPy or pure-Python Cooley-Tukey radix-2 FFT)
     to detect persistent tonal/harmonic background music (`FC_UNWANTED_BGM`) vs clean speech / silence.
  3. Detects local `subtitle-all` / `whisper` backends via env (`SUBTITLE_ALL_DIR`, `SUBTITLE_ALL_CLI`,
     `SUBTITLE_ALL_PYTHON_URL`, `WHISPER_BIN`) or PATH; runs Whisper transcription ONLY when
     `--enable-whisper` is explicitly requested (100% offline/deterministic in CI by default!).
"""
import argparse
import cmath
import hashlib
import json
import math
import os
import shutil
import statistics
import struct
import subprocess
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone

try:
    import numpy as np
    HAS_NUMPY = True
except ImportError:
    np = None
    HAS_NUMPY = False

ANALYZER_VERSION = "film-core-audio-analyzer/3.2.0"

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


def probe_audio_stream(ffprobe_bin, input_path, timeout_sec=30):
    try:
        res = subprocess.run(
            [ffprobe_bin, "-v", "error", "-print_format", "json", "-show_format", "-show_streams", input_path],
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
        return {"ok": False, "verdict": "FAIL", "code": "INVALID_MEDIA", "reason": str(exc)}

    streams = data.get("streams") or []
    a = next((s for s in streams if s.get("codec_type") == "audio"), None)
    dur = float((data.get("format") or {}).get("duration") or (a.get("duration") if a else 0.0) or 0.0)
    return {
        "ok": True,
        "has_audio": a is not None,
        "probe": {
            "duration_sec": round(dur, 6),
            "audio_codec": a.get("codec_name") if a else None,
            "sample_rate": int(a["sample_rate"]) if a and str(a.get("sample_rate", "")).isdigit() else None,
            "channels": int(a["channels"]) if a and str(a.get("channels", "")).isdigit() else None,
        },
    }


def decode_mono_pcm(ffmpeg_bin, input_path, sample_rate=16000, timeout_sec=120):
    try:
        res = subprocess.run(
            [
                ffmpeg_bin, "-v", "error",
                "-i", input_path,
                "-vn",
                "-ac", "1",
                "-ar", str(sample_rate),
                "-f", "s16le",
                "pipe:1",
            ],
            capture_output=True,
            timeout=timeout_sec,
            check=False,
        )
    except FileNotFoundError:
        return {"ok": False, "verdict": "BLOCKED", "code": "TOOL_MISSING", "reason": f"ffmpeg not found: {ffmpeg_bin}"}
    except subprocess.TimeoutExpired:
        return {"ok": False, "verdict": "BLOCKED", "code": "DECODE_TIMEOUT", "reason": "Audio PCM decode timed out"}

    if res.returncode != 0:
        err = (res.stderr or b"").decode("utf-8", errors="replace").strip()
        return {"ok": False, "verdict": "FAIL", "code": "AUDIO_DECODE_FAILED", "reason": err[:400]}

    raw = res.stdout or b""
    n_samples = len(raw) // 2
    if n_samples == 0:
        return {"ok": True, "samples": [], "sample_count": 0}

    if HAS_NUMPY:
        samples = np.frombuffer(raw[: n_samples * 2], dtype=np.int16).astype(np.float64) / 32768.0
    else:
        ints = struct.unpack(f"<{n_samples}h", raw[: n_samples * 2])
        samples = [v / 32768.0 for v in ints]

    return {"ok": True, "samples": samples, "sample_count": n_samples}


def _radix2_fft_pure(x):
    """Iterative Cooley-Tukey radix-2 FFT for pure Python stdlib fallback (power-of-two length)."""
    n = len(x)
    a = [complex(v, 0.0) for v in x]
    j = 0
    for i in range(1, n):
        bit = n >> 1
        while j & bit:
            j ^= bit
            bit >>= 1
        j ^= bit
        if i < j:
            a[i], a[j] = a[j], a[i]
    length = 2
    while length <= n:
        ang = -2.0 * math.pi / length
        wlen = complex(math.cos(ang), math.sin(ang))
        half = length >> 1
        for i in range(0, n, length):
            w = 1.0 + 0.0j
            for k in range(half):
                u = a[i + k]
                v = a[i + k + half] * w
                a[i + k] = u + v
                a[i + k + half] = u - v
                w *= wlen
        length <<= 1
    return a


def analyze_spectrum(samples, sample_rate=16000, bgm_expected=False):
    n_samples = len(samples)
    if n_samples == 0:
        return {
            "audio_classification": "silence",
            "bgm_detected": False,
            "unwanted_bgm_detected": False,
            "reason_codes": [],
            "verdict": "PASS",
            "metrics": {
                "duration_sec": 0.0,
                "active_frames": 0,
                "total_frames": 0,
                "active_ratio": 0.0,
                "mean_rms_db": -120.0,
                "rms_std_db": 0.0,
                "mean_spectral_flatness": 1.0,
                "max_tonal_persistence_ratio": 0.0,
                "max_tonal_run_sec": 0.0,
                "dominant_tonal_freqs_hz": [],
            },
        }

    n_fft = 1024
    hop = 512
    freq_res = sample_rate / float(n_fft)  # 15.625 Hz/bin @ 16 kHz
    half_bins = n_fft // 2 + 1
    min_bgm_bin = max(2, int(round(250.0 / freq_res)))   # ~250 Hz
    max_bgm_bin = min(half_bins - 2, int(round(7500.0 / freq_res)))
    flat_lo_bin = max(1, int(round(100.0 / freq_res)))
    flat_hi_bin = min(half_bins - 1, int(round(6000.0 / freq_res)))

    if HAS_NUMPY:
        window = np.hanning(n_fft)
    else:
        window = [0.5 * (1.0 - math.cos(2.0 * math.pi * k / (n_fft - 1))) for k in range(n_fft)]

    total_frames = 1 if n_samples < n_fft else 1 + (n_samples - n_fft) // hop
    rms_dbs = []
    active_frame_flags = []
    flatnesses = []
    # Track per-bin tonal hits across frames (prominent narrowband peak >= +16 dB above spectral median)
    bin_hit_counts = [0] * half_bins
    bin_cur_run = [0] * half_bins
    bin_max_run = [0] * half_bins
    bin_peak_db_max = [0.0] * half_bins

    eps = 1e-12

    for fi in range(total_frames):
        start = fi * hop
        if HAS_NUMPY:
            seg = samples[start : start + n_fft]
            if len(seg) < n_fft:
                seg = np.pad(seg, (0, n_fft - len(seg)))
            rms = float(np.sqrt(np.mean(seg * seg) + eps))
            rms_db = 20.0 * math.log10(max(rms, 1e-6))
            rms_dbs.append(rms_db)
            is_active = rms_db > -50.0
            active_frame_flags.append(is_active)
            if not is_active:
                for b in range(min_bgm_bin, max_bgm_bin + 1):
                    bin_cur_run[b] = 0
                continue

            spec = np.fft.rfft(seg * window)
            pwr = (spec.real * spec.real + spec.imag * spec.imag) + eps

            sub_flat = pwr[flat_lo_bin : flat_hi_bin + 1]
            geo = math.exp(float(np.mean(np.log(sub_flat))))
            ari = float(np.mean(sub_flat))
            flatnesses.append(min(1.0, geo / max(ari, eps)))

            band_pwr = pwr[min_bgm_bin : max_bgm_bin + 1]
            med_pwr = float(np.median(band_pwr))
            # Local-neighborhood tonal-to-masker prominence (catches even quiet BGM undertones underneath loud speech!)
            # Require local peak >= +16 dB (40x) above both local spectral neighborhood & global median, above noise floor
            global_thresh = max(med_pwr * 25.0, 1e-6)
            for b in range(min_bgm_bin, max_bgm_bin + 1):
                p_val = float(pwr[b])
                if p_val < global_thresh or p_val < float(pwr[b - 1]) * 0.95 or p_val < float(pwr[b + 1]) * 0.95:
                    bin_cur_run[b] = 0
                    continue
                lo_a = max(1, b - 8)
                lo_b = max(lo_a, b - 2)
                hi_a = min(half_bins - 1, b + 3)
                hi_b = min(half_bins, b + 9)
                neigh = np.concatenate((pwr[lo_a:lo_b], pwr[hi_a:hi_b]))
                local_floor = float(np.median(neigh)) if len(neigh) > 0 else med_pwr
                local_ratio = p_val / max(local_floor, eps)
                if local_ratio >= 40.0:
                    prom_db = 10.0 * math.log10(local_ratio)
                    bin_hit_counts[b] += 1
                    bin_cur_run[b] += 1
                    if bin_cur_run[b] > bin_max_run[b]:
                        bin_max_run[b] = bin_cur_run[b]
                    if prom_db > bin_peak_db_max[b]:
                        bin_peak_db_max[b] = prom_db
                else:
                    bin_cur_run[b] = 0
        else:
            seg = list(samples[start : start + n_fft])
            if len(seg) < n_fft:
                seg.extend([0.0] * (n_fft - len(seg)))
            rms = math.sqrt(sum(v * v for v in seg) / n_fft + eps)
            rms_db = 20.0 * math.log10(max(rms, 1e-6))
            rms_dbs.append(rms_db)
            is_active = rms_db > -50.0
            active_frame_flags.append(is_active)
            if not is_active:
                for b in range(min_bgm_bin, max_bgm_bin + 1):
                    bin_cur_run[b] = 0
                continue

            win_seg = [seg[k] * window[k] for k in range(n_fft)]
            fft_out = _radix2_fft_pure(win_seg)
            pwr = [fft_out[k].real * fft_out[k].real + fft_out[k].imag * fft_out[k].imag + eps for k in range(half_bins)]

            sub_flat = pwr[flat_lo_bin : flat_hi_bin + 1]
            geo = math.exp(sum(math.log(v) for v in sub_flat) / len(sub_flat))
            ari = sum(sub_flat) / len(sub_flat)
            flatnesses.append(min(1.0, geo / max(ari, eps)))

            band_pwr = pwr[min_bgm_bin : max_bgm_bin + 1]
            med_pwr = statistics.median(band_pwr)
            global_thresh = max(med_pwr * 25.0, 1e-6)
            for b in range(min_bgm_bin, max_bgm_bin + 1):
                p_val = pwr[b]
                if p_val < global_thresh or p_val < pwr[b - 1] * 0.95 or p_val < pwr[b + 1] * 0.95:
                    bin_cur_run[b] = 0
                    continue
                lo_a = max(1, b - 8)
                lo_b = max(lo_a, b - 2)
                hi_a = min(half_bins - 1, b + 3)
                hi_b = min(half_bins, b + 9)
                neigh = pwr[lo_a:lo_b] + pwr[hi_a:hi_b]
                local_floor = statistics.median(neigh) if neigh else med_pwr
                local_ratio = p_val / max(local_floor, eps)
                if local_ratio >= 40.0:
                    prom_db = 10.0 * math.log10(local_ratio)
                    bin_hit_counts[b] += 1
                    bin_cur_run[b] += 1
                    if bin_cur_run[b] > bin_max_run[b]:
                        bin_max_run[b] = bin_cur_run[b]
                    if prom_db > bin_peak_db_max[b]:
                        bin_peak_db_max[b] = prom_db
                else:
                    bin_cur_run[b] = 0

    active_frames = sum(1 for f in active_frame_flags if f)
    active_ratio = active_frames / float(max(1, total_frames))
    hop_sec = hop / float(sample_rate)
    duration_sec = n_samples / float(sample_rate)
    mean_rms_db = sum(rms_dbs) / float(max(1, len(rms_dbs)))
    rms_std_db = statistics.pstdev(rms_dbs) if len(rms_dbs) > 1 else 0.0
    mean_flatness = sum(flatnesses) / float(max(1, len(flatnesses))) if flatnesses else 1.0

    if active_frames == 0:
        return {
            "audio_classification": "silence",
            "bgm_detected": False,
            "unwanted_bgm_detected": False,
            "reason_codes": [],
            "verdict": "PASS",
            "metrics": {
                "duration_sec": round(duration_sec, 4),
                "active_frames": 0,
                "total_frames": total_frames,
                "active_ratio": 0.0,
                "mean_rms_db": round(mean_rms_db, 2),
                "rms_std_db": round(rms_std_db, 2),
                "mean_spectral_flatness": 1.0,
                "max_tonal_persistence_ratio": 0.0,
                "max_tonal_run_sec": 0.0,
                "dominant_tonal_freqs_hz": [],
            },
        }

    # Merge adjacent +/- 1 bins to handle off-bin frequencies cleanly
    tonal_peaks = []
    visited_bins = set()
    ranked_bins = sorted(
        range(min_bgm_bin, max_bgm_bin + 1),
        key=lambda b: (-bin_hit_counts[b], -bin_max_run[b], -bin_peak_db_max[b]),
    )
    for b in ranked_bins:
        if bin_hit_counts[b] == 0:
            break
        if b in visited_bins:
            continue
        cluster_bins = [k for k in (b - 1, b, b + 1) if min_bgm_bin <= k <= max_bgm_bin]
        for k in cluster_bins:
            visited_bins.add(k)
        # Estimate combined hits capped by active_frames
        combined_hits = min(active_frames, sum(bin_hit_counts[k] for k in cluster_bins))
        persistence = combined_hits / float(max(1, active_frames))
        max_run_sec = max(bin_max_run[k] for k in cluster_bins) * hop_sec
        total_tonal_sec = combined_hits * hop_sec
        prom_db = max(bin_peak_db_max[k] for k in cluster_bins)
        freq_hz = round(b * freq_res, 2)
        if persistence >= 0.25 and (max_run_sec >= 0.25 or total_tonal_sec >= 0.45):
            tonal_peaks.append({
                "freq_hz": freq_hz,
                "persistence_ratio": round(persistence, 4),
                "max_run_sec": round(max_run_sec, 4),
                "total_tonal_sec": round(total_tonal_sec, 4),
                "max_prominence_db": round(prom_db, 2),
            })

    max_persistence = max((p["persistence_ratio"] for p in tonal_peaks), default=0.0)
    max_run_sec = max((p["max_run_sec"] for p in tonal_peaks), default=0.0)
    max_total_tonal_sec = max((p["total_tonal_sec"] for p in tonal_peaks), default=0.0)
    max_prom_db = max((p["max_prominence_db"] for p in tonal_peaks), default=0.0)

    sustained_tonal_bgm = (
        max_persistence >= 0.35
        and (max_run_sec >= 0.35 or max_total_tonal_sec >= 0.5)
        and max_prom_db >= 16.0
    )
    steady_music_bed = active_ratio >= 0.85 and rms_std_db < 3.0 and mean_flatness < 0.08 and max_persistence >= 0.25
    bgm_detected = bool(sustained_tonal_bgm or steady_music_bed)
    unwanted_bgm = bool(bgm_detected and not bgm_expected)

    reason_codes = []
    if unwanted_bgm:
        reason_codes.append("FC_UNWANTED_BGM")
        verdict = "FAIL"
        classification = "unwanted_bgm_detected"
    elif bgm_detected:
        verdict = "PASS"
        classification = "expected_music_present"
    else:
        verdict = "PASS"
        classification = "clean_speech_or_sfx"

    return {
        "audio_classification": classification,
        "bgm_detected": bgm_detected,
        "unwanted_bgm_detected": unwanted_bgm,
        "reason_codes": reason_codes,
        "verdict": verdict,
        "metrics": {
            "duration_sec": round(duration_sec, 4),
            "active_frames": active_frames,
            "total_frames": total_frames,
            "active_ratio": round(active_ratio, 4),
            "mean_rms_db": round(mean_rms_db, 2),
            "rms_std_db": round(rms_std_db, 2),
            "mean_spectral_flatness": round(mean_flatness, 5),
            "max_tonal_persistence_ratio": round(max_persistence, 4),
            "max_tonal_run_sec": round(max_run_sec, 4),
            "max_tonal_prominence_db": round(max_prom_db, 2),
            "dominant_tonal_freqs_hz": [p["freq_hz"] for p in tonal_peaks[:8]],
            "tonal_peaks": tonal_peaks[:8],
        },
    }


def detect_whisper_backends():
    """Discover local subtitle-all / whisper backends via env vars or PATH (ZERO hardcoded drive paths!)."""
    subtitle_all_cli = os.environ.get("SUBTITLE_ALL_CLI") or shutil.which("subtitle-all")
    subtitle_all_dir = os.environ.get("SUBTITLE_ALL_DIR") or None
    subtitle_all_python_url = os.environ.get("SUBTITLE_ALL_PYTHON_URL") or None
    whisper_bin = os.environ.get("WHISPER_BIN") or shutil.which("whisper")

    if subtitle_all_dir and not os.path.isdir(subtitle_all_dir):
        subtitle_all_dir = None

    return {
        "subtitle_all_cli": subtitle_all_cli,
        "subtitle_all_dir": subtitle_all_dir,
        "subtitle_all_python_url": subtitle_all_python_url,
        "whisper_bin": whisper_bin,
        "any_available": bool(subtitle_all_cli or subtitle_all_dir or subtitle_all_python_url or whisper_bin),
    }


def run_optional_whisper_asr(input_path, language="auto", timeout_sec=180):
    backends = detect_whisper_backends()

    # 1. Local subtitle-all FastAPI HTTP endpoint (if explicitly configured via env SUBTITLE_ALL_PYTHON_URL)
    py_url = backends.get("subtitle_all_python_url")
    if py_url:
        endpoint = py_url.rstrip("/") + "/api/subtitle/transcribe-fast"
        payload = json.dumps({"file_path": input_path, "language": language}).encode("utf-8")
        headers = {"Content-Type": "application/json"}
        internal_key = os.environ.get("SUBTITLE_ALL_INTERNAL_API_KEY")
        if internal_key:
            headers["x-internal-api-key"] = internal_key
        req = urllib.request.Request(endpoint, data=payload, headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=min(timeout_sec, 60)) as resp:
                body = json.loads(resp.read().decode("utf-8", errors="replace"))
                transcript = body.get("text") or body.get("transcript") or ""
                return {
                    "mode": "subtitle_all_http",
                    "ok": True,
                    "transcript": transcript,
                    "segments": body.get("segments") or [],
                    "confidence": body.get("confidence"),
                    "backends_detected": backends,
                }
        except (urllib.error.URLError, TimeoutError, ValueError, OSError) as exc:
            # Fall through to CLI check if HTTP daemon is not running
            http_err = str(exc)
    else:
        http_err = None

    # 2. Local whisper CLI on PATH / WHISPER_BIN
    whisper_bin = backends.get("whisper_bin")
    if whisper_bin:
        cmd = [whisper_bin, input_path, "--output_format", "json", "--fp16", "False"]
        if language and language != "auto":
            cmd.extend(["--language", language])
        try:
            res = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout_sec, check=False)
            if res.returncode == 0:
                return {
                    "mode": "whisper_cli",
                    "ok": True,
                    "transcript": (res.stdout or "").strip(),
                    "confidence": None,
                    "backends_detected": backends,
                }
            return {
                "mode": "whisper_cli_error",
                "ok": False,
                "transcript": None,
                "error": (res.stderr or f"whisper exited {res.returncode}")[:300],
                "backends_detected": backends,
            }
        except (FileNotFoundError, subprocess.TimeoutExpired) as exc:
            return {
                "mode": "whisper_cli_error",
                "ok": False,
                "transcript": None,
                "error": str(exc),
                "backends_detected": backends,
            }

    return {
        "mode": "unavailable",
        "ok": False,
        "transcript": None,
        "error": http_err or "WHISPER_BACKEND_UNAVAILABLE",
        "backends_detected": backends,
    }


def main():
    parser = argparse.ArgumentParser(description="1STUDIO-FILM V3.2 Audio Spectral & Unwanted-BGM Analyzer")
    parser.add_argument("--input", required=True, help="Path to input MP4/MOV/WAV audio/video file")
    parser.add_argument("--bgm-expected", default="false", help="Whether BGM is allowed/expected (true|false, default: false)")
    parser.add_argument("--enable-whisper", action="store_true", help="Enable optional local Whisper / subtitle-all ASR")
    parser.add_argument("--whisper-language", default="auto", help="Whisper language code or 'auto'")
    parser.add_argument("--ffmpeg", default=None, help="Path to ffmpeg binary")
    parser.add_argument("--ffprobe", default=None, help="Path to ffprobe binary")
    parser.add_argument("--out", default=None, help="Optional JSON output report path")
    args = parser.parse_args()

    ffmpeg_bin = resolve_bin(args.ffmpeg, "FFMPEG_PATH", "ffmpeg")
    ffprobe_bin = resolve_bin(args.ffprobe, "FFPROBE_PATH", "ffprobe")
    input_path = os.path.abspath(args.input)
    bgm_expected = str(args.bgm_expected).strip().lower() in ("1", "true", "yes")

    def emit(payload):
        if args.out:
            os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
            with open(args.out, "w", encoding="utf-8") as f:
                json.dump(payload, f, indent=2, ensure_ascii=False)
        print(json.dumps(payload, indent=2, ensure_ascii=False))
        sys.exit(payload.get("exit_code", EXIT_CODES["ERROR"]))

    if not os.path.exists(input_path):
        emit({
            "schema_version": "1.0.0",
            "analyzer_version": ANALYZER_VERSION,
            "verdict": "BLOCKED",
            "exit_code": EXIT_CODES["BLOCKED"],
            "code": "AUDIO_INPUT_NOT_FOUND",
            "reason": f"Input media file not found: {input_path}",
        })

    pr = probe_audio_stream(ffprobe_bin, input_path)
    if not pr.get("ok"):
        verdict = pr.get("verdict", "BLOCKED")
        emit({
            "schema_version": "1.0.0",
            "analyzer_version": ANALYZER_VERSION,
            "verdict": verdict,
            "exit_code": EXIT_CODES.get(verdict, EXIT_CODES["BLOCKED"]),
            "code": pr.get("code", "PROBE_FAILED"),
            "reason": pr.get("reason"),
        })

    input_sha256 = sha256_file(input_path)
    backends_detected = detect_whisper_backends()

    if not pr["has_audio"]:
        emit({
            "schema_version": "1.0.0",
            "analyzer_version": ANALYZER_VERSION,
            "verdict": "PASS",
            "exit_code": EXIT_CODES["PASS"],
            "code": "NO_AUDIO_STREAM",
            "input_path": input_path,
            "input_sha256": input_sha256,
            "has_audio": False,
            "bgm_expected": bgm_expected,
            "bgm_detected": False,
            "unwanted_bgm_detected": False,
            "audio_classification": "no_audio_stream",
            "reason_codes": [],
            "probe": pr["probe"],
            "asr": {
                "mode": "skipped_no_audio",
                "transcript": None,
                "backends_detected": backends_detected,
            },
            "analyzed_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z",
        })

    pcm = decode_mono_pcm(ffmpeg_bin, input_path, sample_rate=16000)
    if not pcm.get("ok"):
        verdict = pcm.get("verdict", "FAIL")
        emit({
            "schema_version": "1.0.0",
            "analyzer_version": ANALYZER_VERSION,
            "verdict": verdict,
            "exit_code": EXIT_CODES.get(verdict, EXIT_CODES["FAIL"]),
            "code": pcm.get("code", "AUDIO_DECODE_FAILED"),
            "reason": pcm.get("reason"),
        })

    spec = analyze_spectrum(pcm["samples"], sample_rate=16000, bgm_expected=bgm_expected)
    asr_res = (
        run_optional_whisper_asr(input_path, language=args.whisper_language)
        if args.enable_whisper
        else {
            "mode": "disabled_offline_ci",
            "ok": True,
            "transcript": None,
            "backends_detected": backends_detected,
        }
    )

    verdict = spec["verdict"]
    emit({
        "schema_version": "1.0.0",
        "analyzer_version": ANALYZER_VERSION,
        "backend_math": "numpy_fft" if HAS_NUMPY else "python_radix2_fft",
        "verdict": verdict,
        "exit_code": EXIT_CODES.get(verdict, EXIT_CODES["ERROR"]),
        "code": spec["reason_codes"][0] if spec["reason_codes"] else "AUDIO_CLEAN_PASS",
        "input_path": input_path,
        "input_sha256": input_sha256,
        "has_audio": True,
        "bgm_expected": bgm_expected,
        "bgm_detected": spec["bgm_detected"],
        "unwanted_bgm_detected": spec["unwanted_bgm_detected"],
        "audio_classification": spec["audio_classification"],
        "reason_codes": spec["reason_codes"],
        "probe": pr["probe"],
        "metrics": spec["metrics"],
        "asr": asr_res,
        "analyzed_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z",
    })


if __name__ == "__main__":
    main()
