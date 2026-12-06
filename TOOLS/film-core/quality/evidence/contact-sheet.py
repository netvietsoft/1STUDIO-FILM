#!/usr/bin/env python3
"""
1STUDIO-FILM V3.2 Dynamic Divisor Tiling Contact Sheet & Forensic Visual Board Generator
Task: V32-04

Pure Python 3 stdlib + local FFmpeg (optional Pillow fallback for text overlays when FFmpeg lacks libfreetype).
ZERO hardcoded paths (uses CLI flags, env FFMPEG_PATH/FFPROBE_PATH, or PATH).

Guarantees:
  - Dynamic Divisor Tiling: ALWAYS selects an exact divisor pair (cols, rows) such that
    cols * rows == N (ZERO empty cells for ANY N >= 1 frames!).
  - Stamps shot_id, take_id, timecode, and sha256_short onto every cell + sheet header.
  - Emits valid JPEG/PNG contact sheet + real output SHA-256 + grid metadata JSON.
"""
import argparse
import hashlib
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone

try:
    from PIL import Image, ImageDraw
    HAS_PIL = True
except ImportError:
    Image = None
    ImageDraw = None
    HAS_PIL = False

GENERATOR_VERSION = "film-core-contact-sheet/3.2.0"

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


def compute_dynamic_divisor_grid(n, cell_w=320, cell_h=180):
    """
    Choose optimal exact divisor pair (cols, rows) where cols * rows == n (ZERO empty cells!).
    Minimizes aspect distortion relative to a 16:9 widescreen board while favoring cols >= rows.
    """
    n = int(n)
    if n <= 0:
        raise ValueError("Frame count n must be >= 1")
    if n == 1:
        return 1, 1

    target_aspect = 16.0 / 9.0
    best_pair = (n, 1)
    best_score = float("inf")

    for rows in range(1, int(math.isqrt(n)) + 1):
        if n % rows != 0:
            continue
        cols = n // rows
        # Evaluate (cols, rows) and (rows, cols)
        for c, r in ((cols, rows), (rows, cols)):
            sheet_aspect = (c * float(cell_w)) / max(1.0, r * float(cell_h))
            aspect_penalty = abs(math.log(max(1e-6, sheet_aspect / target_aspect)))
            portrait_penalty = 0.15 if c < r else 0.0
            score = aspect_penalty + portrait_penalty
            if score < best_score:
                best_score = score
                best_pair = (c, r)

    return best_pair


def ffmpeg_supports_drawtext(ffmpeg_bin):
    try:
        res = subprocess.run(
            [ffmpeg_bin, "-hide_banner", "-filters"],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
        return res.returncode == 0 and " drawtext " in (res.stdout or "")
    except Exception:
        return False


def discover_system_font():
    env_font = os.environ.get("FILM_CONTACT_SHEET_FONT")
    if env_font and os.path.isfile(env_font):
        return env_font
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        "/usr/share/fonts/truetype/freefont/FreeSans.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
    ]
    win_dir = os.environ.get("WINDIR") or os.environ.get("SystemRoot")
    if win_dir:
        candidates.insert(0, os.path.join(win_dir, "Fonts", "arial.ttf"))
        candidates.insert(1, os.path.join(win_dir, "Fonts", "consola.ttf"))
    for p in candidates:
        if os.path.isfile(p):
            return p
    return None


def escape_drawtext(text):
    s = str(text or "")
    s = s.replace("\\", "\\\\")
    s = s.replace(":", "\\:")
    s = s.replace("'", "\\'")
    s = s.replace("%", "\\%")
    s = s.replace("[", "\\[").replace("]", "\\]")
    return s


def escape_fontfile(path_str):
    # FFmpeg filtergraph escaping for Windows/POSIX font paths
    p = path_str.replace("\\", "/")
    p = p.replace(":", "\\:")
    return p


def format_timecode(sec):
    try:
        s = max(0.0, float(sec))
    except (TypeError, ValueError):
        return "00:00.00"
    mins = int(s // 60)
    rem = s - mins * 60
    return f"{mins:02d}:{rem:05.2f}"


def load_frame_entries(args, ffmpeg_bin, ffprobe_bin, tmp_dir):
    entries = []
    header_shot = args.shot_id
    header_take = args.take_id

    if args.manifest:
        man_path = os.path.abspath(args.manifest)
        if not os.path.isfile(man_path):
            return None, None, None, {"verdict": "BLOCKED", "code": "MANIFEST_NOT_FOUND", "reason": f"Manifest not found: {man_path}"}
        with open(man_path, "r", encoding="utf-8-sig") as f:
            man = json.load(f)
        header_shot = header_shot or man.get("shot_id")
        header_take = header_take or man.get("take_id")
        base_dir = os.path.dirname(man_path)
        for idx, fr in enumerate(man.get("frames") or []):
            fp = fr.get("file_path") or (os.path.join(base_dir, fr["filename"]) if fr.get("filename") else None)
            if not fp or not os.path.isfile(fp):
                return None, None, None, {"verdict": "BLOCKED", "code": "FRAME_FILE_MISSING", "reason": f"Frame file missing: {fp}"}
            fsha = fr.get("frame_sha256") or sha256_file(fp)
            entries.append({
                "file_path": os.path.abspath(fp),
                "shot_id": fr.get("shot_id") or header_shot or "SHOT",
                "take_id": fr.get("take_id") or header_take or "TAKE",
                "frame_index": fr.get("frame_index", idx),
                "timecode_sec": fr.get("timecode_sec", 0.0),
                "frame_sha256": fsha,
                "sha256_short": fsha[:8],
            })
    elif args.frames:
        for idx, raw_fp in enumerate(args.frames):
            fp = os.path.abspath(raw_fp)
            if not os.path.isfile(fp):
                return None, None, None, {"verdict": "BLOCKED", "code": "FRAME_FILE_MISSING", "reason": f"Frame file missing: {fp}"}
            fsha = sha256_file(fp)
            entries.append({
                "file_path": fp,
                "shot_id": header_shot or "SHOT",
                "take_id": header_take or "TAKE",
                "frame_index": idx,
                "timecode_sec": round(idx / max(0.1, float(args.fps)), 3),
                "frame_sha256": fsha,
                "sha256_short": fsha[:8],
            })
    elif args.video:
        vid_path = os.path.abspath(args.video)
        if not os.path.isfile(vid_path):
            return None, None, None, {"verdict": "BLOCKED", "code": "VIDEO_NOT_FOUND", "reason": f"Video not found: {vid_path}"}
        extractor_py = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "vision", "frame-extractor.py"))
        ext_dir = os.path.join(tmp_dir, "extracted")
        cmd = [
            sys.executable, "-B", extractor_py,
            "--video", vid_path,
            "--out-dir", ext_dir,
            "--fps", str(args.fps),
            "--max-frames", str(args.max_frames),
            "--ffmpeg", ffmpeg_bin,
            "--ffprobe", ffprobe_bin,
        ]
        if header_shot:
            cmd.extend(["--shot-id", header_shot])
        if header_take:
            cmd.extend(["--take-id", header_take])
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=120, check=False)
        if res.returncode != 0:
            return None, None, None, {
                "verdict": "FAIL",
                "code": "VIDEO_FRAME_EXTRACT_FAILED",
                "reason": (res.stderr or res.stdout or "")[:400],
            }
        man = json.loads(res.stdout)
        for idx, fr in enumerate(man.get("frames") or []):
            entries.append({
                "file_path": fr["file_path"],
                "shot_id": header_shot or man.get("shot_id") or "SHOT",
                "take_id": header_take or man.get("take_id") or "TAKE",
                "frame_index": fr.get("frame_index", idx),
                "timecode_sec": fr.get("timecode_sec", 0.0),
                "frame_sha256": fr["frame_sha256"],
                "sha256_short": fr["frame_sha256"][:8],
            })
    else:
        return None, None, None, {"verdict": "BLOCKED", "code": "NO_INPUT_PROVIDED", "reason": "Provide --manifest, --frames, or --video"}

    if not entries:
        return None, None, None, {"verdict": "BLOCKED", "code": "NO_FRAMES_AVAILABLE", "reason": "Zero frames available for contact sheet"}

    return entries, header_shot or entries[0]["shot_id"], header_take or entries[0]["take_id"], None


def render_contact_sheet_ffmpeg(
    ffmpeg_bin, entries, cols, rows, cell_w, cell_h, out_image, header_text, use_drawtext, font_path
):
    label_bar_h = 24
    header_bar_h = 34
    cell_total_h = cell_h + label_bar_h

    cmd = [ffmpeg_bin, "-y", "-v", "error"]
    for ent in entries:
        cmd.extend(["-i", ent["file_path"]])

    filter_parts = []
    cell_labels = []
    font_opt = f"fontfile='{escape_fontfile(font_path)}':" if font_path else ""

    for idx, ent in enumerate(entries):
        base_chain = (
            f"[{idx}:v]scale={cell_w}:{cell_h}:force_original_aspect_ratio=decrease,"
            f"pad={cell_w}:{cell_h}:(ow-iw)/2:(oh-ih)/2:color=0x111418,"
            f"pad={cell_w}:{cell_total_h}:0:0:color=0x0b0e12"
        )
        if use_drawtext:
            label = f"{ent['shot_id']} | {ent['take_id']} | f{ent['frame_index']} {format_timecode(ent['timecode_sec'])} | {ent['sha256_short']}"
            base_chain += (
                f",drawtext={font_opt}text='{escape_drawtext(label)}':"
                f"fontcolor=white:fontsize=11:x=6:y={cell_h + 6}"
            )
        filter_parts.append(f"{base_chain}[c{idx}]")
        cell_labels.append(f"[c{idx}]")

    n = len(entries)
    if n == 1:
        stacked = "[c0]"
    else:
        filter_parts.append(f"{''.join(cell_labels)}concat=n={n}:v=1:a=0[seq]")
        stacked = "[seq]"

    grid_w = cols * cell_w
    grid_h = rows * cell_total_h
    sheet_h = grid_h + header_bar_h

    tile_chain = f"{stacked}tile={cols}x{rows}:padding=0:margin=0,pad={grid_w}:{sheet_h}:0:{header_bar_h}:color=0x161b22"
    if use_drawtext:
        tile_chain += (
            f",drawtext={font_opt}text='{escape_drawtext(header_text)}':"
            f"fontcolor=white:fontsize=14:x=10:y=9"
        )
    filter_parts.append(f"{tile_chain}[sheet]")

    cmd.extend([
        "-filter_complex", ";".join(filter_parts),
        "-map", "[sheet]",
        "-frames:v", "1",
    ])
    if out_image.lower().endswith((".jpg", ".jpeg")):
        cmd.extend(["-q:v", "2"])
    cmd.append(out_image)

    res = subprocess.run(cmd, capture_output=True, text=True, timeout=120, check=False)
    return res.returncode == 0, (res.stderr or "").strip()


def stamp_text_pillow(out_image, entries, cols, rows, cell_w, cell_h, header_text):
    if not HAS_PIL:
        return False
    label_bar_h = 24
    header_bar_h = 34
    cell_total_h = cell_h + label_bar_h
    try:
        img = Image.open(out_image).convert("RGB")
        draw = ImageDraw.Draw(img)
        draw.text((10, 10), header_text, fill=(255, 255, 255))
        for idx, ent in enumerate(entries):
            r = idx // cols
            c = idx % cols
            x = c * cell_w + 6
            y = header_bar_h + r * cell_total_h + cell_h + 6
            label = f"{ent['shot_id']} | {ent['take_id']} | f{ent['frame_index']} {format_timecode(ent['timecode_sec'])} | {ent['sha256_short']}"
            draw.text((x, y), label, fill=(255, 255, 255))
        img.save(out_image)
        return True
    except Exception:
        return False


def main():
    parser = argparse.ArgumentParser(description="1STUDIO-FILM V3.2 Dynamic Divisor Tiling Contact Sheet Generator")
    parser.add_argument("--manifest", default=None, help="Path to frame-extractor JSON manifest")
    parser.add_argument("--frames", nargs="+", default=None, help="Explicit list of frame image paths")
    parser.add_argument("--video", default=None, help="Optional video path (auto-extracts frames first)")
    parser.add_argument("--out-image", required=True, help="Output contact sheet path (.jpg or .png)")
    parser.add_argument("--out-json", default=None, help="Optional JSON metadata output path")
    parser.add_argument("--shot-id", default=None, help="Override shot_id label")
    parser.add_argument("--take-id", default=None, help="Override take_id label")
    parser.add_argument("--cell-width", type=int, default=320, help="Width of each cell in pixels (default: 320)")
    parser.add_argument("--cell-height", type=int, default=180, help="Height of each frame cell in pixels (default: 180)")
    parser.add_argument("--fps", type=float, default=1.0, help="Sampling fps when using --video")
    parser.add_argument("--max-frames", type=int, default=12, help="Max frames when using --video")
    parser.add_argument("--ffmpeg", default=None, help="Path to ffmpeg binary")
    parser.add_argument("--ffprobe", default=None, help="Path to ffprobe binary")
    args = parser.parse_args()

    ffmpeg_bin = resolve_bin(args.ffmpeg, "FFMPEG_PATH", "ffmpeg")
    ffprobe_bin = resolve_bin(args.ffprobe, "FFPROBE_PATH", "ffprobe")
    out_image = os.path.abspath(args.out_image)

    def emit(payload):
        if args.out_json:
            os.makedirs(os.path.dirname(os.path.abspath(args.out_json)), exist_ok=True)
            with open(args.out_json, "w", encoding="utf-8") as f:
                json.dump(payload, f, indent=2, ensure_ascii=False)
        print(json.dumps(payload, indent=2, ensure_ascii=False))
        sys.exit(payload.get("exit_code", EXIT_CODES["ERROR"]))

    tmp_dir = tempfile.mkdtemp(prefix="film-core-sheet-")
    try:
        entries, header_shot, header_take, err = load_frame_entries(args, ffmpeg_bin, ffprobe_bin, tmp_dir)
        if err:
            verdict = err.get("verdict", "BLOCKED")
            emit({
                "schema_version": "1.0.0",
                "generator_version": GENERATOR_VERSION,
                "verdict": verdict,
                "exit_code": EXIT_CODES.get(verdict, EXIT_CODES["BLOCKED"]),
                "code": err.get("code", "INPUT_ERROR"),
                "reason": err.get("reason"),
            })

        n = len(entries)
        cols, rows = compute_dynamic_divisor_grid(n, args.cell_width, args.cell_height)
        empty_cells = (cols * rows) - n  # Mathematically ALWAYS 0!

        os.makedirs(os.path.dirname(out_image), exist_ok=True)
        header_text = f"1STUDIO CONTACT SHEET | {header_shot} | {header_take} | {n} frames ({cols}x{rows}, 0 empty)"

        can_drawtext = ffmpeg_supports_drawtext(ffmpeg_bin)
        font_path = discover_system_font() if can_drawtext else None
        overlay_mode = "tile_only"

        ok = False
        err_msg = ""
        if can_drawtext:
            ok, err_msg = render_contact_sheet_ffmpeg(
                ffmpeg_bin, entries, cols, rows, args.cell_width, args.cell_height, out_image, header_text, True, font_path
            )
            if ok:
                overlay_mode = "ffmpeg_drawtext"

        if not ok:
            ok, err_msg = render_contact_sheet_ffmpeg(
                ffmpeg_bin, entries, cols, rows, args.cell_width, args.cell_height, out_image, header_text, False, None
            )
            if ok and stamp_text_pillow(out_image, entries, cols, rows, args.cell_width, args.cell_height, header_text):
                overlay_mode = "pillow_text"
            elif ok:
                overlay_mode = "tile_only"

        if not ok or not os.path.isfile(out_image) or os.path.getsize(out_image) == 0:
            emit({
                "schema_version": "1.0.0",
                "generator_version": GENERATOR_VERSION,
                "verdict": "FAIL",
                "exit_code": EXIT_CODES["FAIL"],
                "code": "CONTACT_SHEET_RENDER_FAILED",
                "reason": err_msg[:400] or "FFmpeg contact sheet render failed",
            })

        out_sha = sha256_file(out_image)
        sheet_w = cols * args.cell_width
        sheet_h = rows * (args.cell_height + 24) + 34
        ext = os.path.splitext(out_image)[1].lstrip(".").lower() or "jpg"

        cells_meta = []
        for idx, ent in enumerate(entries):
            cells_meta.append({
                "cell_index": idx,
                "row": idx // cols,
                "col": idx % cols,
                "shot_id": ent["shot_id"],
                "take_id": ent["take_id"],
                "frame_index": ent["frame_index"],
                "timecode_sec": ent["timecode_sec"],
                "frame_sha256": ent["frame_sha256"],
                "sha256_short": ent["sha256_short"],
            })

        emit({
            "schema_version": "1.0.0",
            "generator_version": GENERATOR_VERSION,
            "verdict": "PASS",
            "exit_code": EXIT_CODES["PASS"],
            "code": "CONTACT_SHEET_GENERATED",
            "output_path": out_image,
            "output_sha256": out_sha,
            "byte_size": os.path.getsize(out_image),
            "format": ext,
            "overlay_mode": overlay_mode,
            "grid": {
                "cols": cols,
                "rows": rows,
                "total_cells": cols * rows,
                "frame_count": n,
                "empty_cells": empty_cells,
            },
            "dimensions": {
                "width": sheet_w,
                "height": sheet_h,
                "cell_width": args.cell_width,
                "cell_height": args.cell_height,
            },
            "cells": cells_meta,
            "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z",
        })
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
