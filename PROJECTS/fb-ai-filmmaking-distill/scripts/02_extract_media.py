import concurrent.futures
import json
import math
import os
import re
import subprocess
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(r"E:\1studio\PROJECTS\fb-ai-filmmaking-distill")
MANIFEST_PATH = ROOT / "manifest.json"
AUDIO_DIR = ROOT / "audio"
FRAMES_DIR = ROOT / "frames_24fps"
SCENES_DIR = ROOT / "scenes"


def run_cmd(cmd):
    return subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")


def probe_video(video_path: Path):
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=width,height,r_frame_rate,avg_frame_rate,nb_frames,duration",
        "-show_entries",
        "format=duration,bit_rate,size",
        "-of",
        "json",
        str(video_path),
    ]
    res = run_cmd(cmd)
    if res.returncode != 0:
        return {}
    try:
        return json.loads(res.stdout)
    except Exception:
        return {}


def build_contact_sheets(scene_files, timestamps, out_dir: Path, stem: str):
    """Build crisp 3x4 storyboard contact sheets (max 12 scenes per sheet) with timestamp labels."""
    if not scene_files:
        return []
    cols, rows = 3, 4
    per_sheet = cols * rows
    tile_w, tile_h = 460, 270
    header_h = 26
    pad = 10
    sheet_w = cols * tile_w + (cols + 1) * pad
    sheet_h = rows * (tile_h + header_h) + (rows + 1) * pad + 36

    sheet_paths = []
    num_sheets = math.ceil(len(scene_files) / per_sheet)
    for s_idx in range(num_sheets):
        chunk = scene_files[s_idx * per_sheet : (s_idx + 1) * per_sheet]
        chunk_ts = timestamps[s_idx * per_sheet : (s_idx + 1) * per_sheet]
        canvas = Image.new("RGB", (sheet_w, sheet_h), (248, 250, 252))
        draw = ImageDraw.Draw(canvas)
        draw.rectangle([0, 0, sheet_w, 34], fill=(15, 23, 42))
        draw.text(
            (12, 10),
            f"{stem} — Scene Storyboard Sheet {s_idx + 1}/{num_sheets} ({len(scene_files)} scenes total)",
            fill=(255, 255, 255),
        )
        for i, (img_path, ts) in enumerate(zip(chunk, chunk_ts)):
            global_i = s_idx * per_sheet + i + 1
            r = i // cols
            c = i % cols
            x = pad + c * (tile_w + pad)
            y = 36 + pad + r * (tile_h + header_h + pad)
            draw.rectangle([x, y, x + tile_w, y + header_h], fill=(30, 41, 59))
            mm = int(ts // 60)
            ss = ts % 60
            f24 = int(round(ts * 24)) + 1
            draw.text(
                (x + 8, y + 7),
                f"Scene #{global_i:02d} | {mm:02d}:{ss:05.2f} | Frame24 #{f24}",
                fill=(248, 250, 252),
            )
            try:
                with Image.open(img_path) as im:
                    im = im.convert("RGB")
                    # Preserve aspect ratio inside tile_w x tile_h on dark neutral matte
                    im.thumbnail((tile_w, tile_h), Image.Resampling.LANCZOS)
                    matte = Image.new("RGB", (tile_w, tile_h), (15, 23, 42))
                    ox = (tile_w - im.width) // 2
                    oy = (tile_h - im.height) // 2
                    matte.paste(im, (ox, oy))
                    canvas.paste(matte, (x, y + header_h))
            except Exception:
                pass
        sheet_file = out_dir / f"sheet_{s_idx + 1:02d}.jpg"
        canvas.save(sheet_file, quality=88)
        sheet_paths.append(str(sheet_file))
    return sheet_paths


def process_video(entry):
    video_path_str = entry.get("video_path")
    if not video_path_str:
        return entry
    video_path = Path(video_path_str)
    if not video_path.exists():
        return entry

    stem = video_path.stem
    print(f"[EXTRACT] Starting {stem} ...")
    probe = probe_video(video_path)
    duration = float((probe.get("format") or {}).get("duration") or entry.get("duration") or 0)

    # 1. Extract Audio: MP3 (192k) + WAV (16kHz mono for Whisper)
    mp3_path = AUDIO_DIR / f"{stem}.mp3"
    wav_path = AUDIO_DIR / f"{stem}_16k.wav"
    if not mp3_path.exists() or mp3_path.stat().st_size < 1000:
        run_cmd(["ffmpeg", "-y", "-i", str(video_path), "-vn", "-acodec", "libmp3lame", "-b:a", "192k", str(mp3_path)])
    if not wav_path.exists() or wav_path.stat().st_size < 1000:
        run_cmd(["ffmpeg", "-y", "-i", str(video_path), "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", str(wav_path)])

    # 2. Extract exact 24 FPS frames into frames_24fps/<stem>/
    f24_dir = FRAMES_DIR / stem
    f24_dir.mkdir(parents=True, exist_ok=True)
    existing_frames = list(f24_dir.glob("frame_*.jpg"))
    expected_min = max(10, int(duration * 24 * 0.9))
    if len(existing_frames) < expected_min:
        # Clean partial if any
        for old in existing_frames:
            old.unlink(missing_ok=True)
        run_cmd([
            "ffmpeg",
            "-y",
            "-i",
            str(video_path),
            "-vf",
            "fps=24",
            "-q:v",
            "5",
            str(f24_dir / "frame_%06d.jpg"),
        ])
    frame_count = len(list(f24_dir.glob("frame_*.jpg")))

    # 3. Detect scene changes via ffmpeg scene score (> 0.28) + min-interval sampling
    sc_dir = SCENES_DIR / stem
    sc_dir.mkdir(parents=True, exist_ok=True)
    scene_json_path = sc_dir / "scenes.json"

    # Run scene detection pass to capture timestamps
    res = run_cmd([
        "ffmpeg",
        "-i",
        str(video_path),
        "-vf",
        "select='eq(n,0)+gt(scene,0.28)',showinfo",
        "-f",
        "null",
        "-",
    ])
    pts_times = []
    for line in (res.stderr or "").splitlines():
        if "pts_time:" in line:
            m = re.search(r"pts_time:([0-9.]+)", line)
            if m:
                pts_times.append(float(m.group(1)))

    # Deduplicate timestamps closer than 1.5 seconds so rapid motion doesn't flood scene list
    filtered_ts = []
    for t in sorted(pts_times):
        if not filtered_ts or (t - filtered_ts[-1]) >= 1.5:
            filtered_ts.append(round(t, 2))

    # Guarantee coverage: if gaps > 12s exist or too few scenes (< 6), fill intermediate timestamps
    if duration > 4:
        if not filtered_ts:
            filtered_ts = [0.0]
        filled = [filtered_ts[0]]
        for t in filtered_ts[1:]:
            while t - filled[-1] > 12.0:
                filled.append(round(filled[-1] + 10.0, 2))
            filled.append(t)
        while duration - filled[-1] > 12.0:
            filled.append(round(filled[-1] + 10.0, 2))
        filtered_ts = sorted(set(filled))

    # Cap contact-sheet scenes at max 36 representative scenes per video (uniform downsample if > 36)
    if len(filtered_ts) > 36:
        step = len(filtered_ts) / 36.0
        filtered_ts = [filtered_ts[int(i * step)] for i in range(36)]

    # Pull exact matching frames from frames_24fps (instant, zero re-decode!)
    scene_records = []
    scene_files = []
    for idx_s, ts in enumerate(filtered_ts, start=1):
        frame_num = min(max(1, int(round(ts * 24)) + 1), max(1, frame_count))
        src_frame = f24_dir / f"frame_{frame_num:06d}.jpg"
        dst_scene = sc_dir / f"scene_{idx_s:03d}_t{ts:06.2f}s.jpg"
        if src_frame.exists():
            dst_scene.write_bytes(src_frame.read_bytes())
            scene_files.append(dst_scene)
            scene_records.append({
                "scene_index": idx_s,
                "timestamp_sec": ts,
                "frame_24fps_index": frame_num,
                "image_path": str(dst_scene),
            })

    sheets = build_contact_sheets(scene_files, [r["timestamp_sec"] for r in scene_records], sc_dir, stem)
    scene_meta = {
        "video_id": entry["id"],
        "stem": stem,
        "duration_sec": round(duration, 2),
        "frames_24fps_count": frame_count,
        "scene_count": len(scene_records),
        "contact_sheets": sheets,
        "scenes": scene_records,
    }
    scene_json_path.write_text(json.dumps(scene_meta, ensure_ascii=False, indent=2), encoding="utf-8")

    entry["audio_mp3"] = str(mp3_path)
    entry["audio_wav_16k"] = str(wav_path)
    entry["frames_24fps_dir"] = str(f24_dir)
    entry["frames_24fps_count"] = frame_count
    entry["scenes_dir"] = str(sc_dir)
    entry["scene_count"] = len(scene_records)
    entry["contact_sheets"] = sheets
    entry["probe"] = {
        "duration_sec": round(duration, 2),
        "width": (probe.get("streams") or [{}])[0].get("width"),
        "height": (probe.get("streams") or [{}])[0].get("height"),
    }
    print(f"[DONE] {stem}: {duration:.1f}s | {frame_count} frames@24fps | {len(scene_records)} scenes | {len(sheets)} sheets")
    return entry


def main():
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    FRAMES_DIR.mkdir(parents=True, exist_ok=True)
    SCENES_DIR.mkdir(parents=True, exist_ok=True)

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    targets = [v for v in manifest["videos"] if v.get("status") == "downloaded"]
    print(f"Extracting 24fps frames + audio + scene keyframes for {len(targets)} videos (3 workers)...")
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
        updated = list(ex.map(process_video, targets))
    by_id = {v["id"]: v for v in updated}
    manifest["videos"] = [by_id.get(v["id"], v) for v in manifest["videos"]]
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    total_frames = sum(v.get("frames_24fps_count", 0) for v in manifest["videos"])
    total_scenes = sum(v.get("scene_count", 0) for v in manifest["videos"])
    print(f"\nEXTRACTION COMPLETE: {len(targets)} videos | {total_frames:,} frames@24fps | {total_scenes} scenes")


if __name__ == "__main__":
    main()
