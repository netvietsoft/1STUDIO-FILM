import concurrent.futures
import json
import math
import re
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(r"E:\1studio\PROJECTS\yt-ai-filmmaking-distill")
MANIFEST_PATH = ROOT / "manifest.json"
VIDEOS_DIR = ROOT / "videos"
AUDIO_DIR = ROOT / "audio"
FRAMES_DIR = ROOT / "frames_24fps"
SCENES_DIR = ROOT / "scenes"
DENO_PATH = r"E:\ProgramFile\deno\deno.exe"
COOKIES_PATH = r"E:\1STUDIO\RESOURES\www.youtube.com_cookies2.txt"


def run_cmd(cmd):
    return subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")


def download_flagship(v):
    idx = v["index"]
    ch = v["channel"]
    vid = v["id"]
    stem = f"{idx:02d}_{ch}_{vid}"
    out_mp4 = VIDEOS_DIR / f"{stem}.mp4"
    url = f"https://www.youtube.com/watch?v={vid}"

    if out_mp4.exists() and out_mp4.stat().st_size > 1_000_000:
        v["video_path"] = str(out_mp4)
        v["video_size_mb"] = round(out_mp4.stat().st_size / (1024 * 1024), 2)
        v["video_status"] = "cached"
        print(f"[CACHED MP4] {stem} ({v['video_size_mb']} MB)")
        return v

    cmd = [
        "yt-dlp", "-4", "--no-warnings",
        "--remote-components", "ejs:github",
        "--cookies", COOKIES_PATH,
        "--sleep-requests", "1.5",
        "--socket-timeout", "20",
        "--retries", "3",
        "-f", "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best[height<=720]",
        "--merge-output-format", "mp4",
        "-o", str(out_mp4),
        url,
    ]
    if Path(DENO_PATH).exists():
        cmd[1:1] = ["--js-runtimes", f"deno:{DENO_PATH}"]

    res = run_cmd(cmd)
    if res.returncode == 0 and out_mp4.exists() and out_mp4.stat().st_size > 500_000:
        v["video_path"] = str(out_mp4)
        v["video_size_mb"] = round(out_mp4.stat().st_size / (1024 * 1024), 2)
        v["video_status"] = "downloaded"
        print(f"[MP4 OK] {stem} ({v['video_size_mb']} MB)")
    else:
        v["video_status"] = "failed"
        v["video_error"] = (res.stderr or res.stdout)[-400:]
        print(f"[MP4 FAIL] {stem}: {v['video_error'][:160]}")
    return v


def build_contact_sheets(scene_files, timestamps, out_dir: Path, stem: str):
    if not scene_files:
        return []
    cols, rows = 3, 4
    per_sheet = cols * rows
    tile_w, tile_h = 460, 260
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
        draw.text((12, 10), f"{stem} — Scene Storyboard Sheet {s_idx + 1}/{num_sheets} ({len(scene_files)} scenes)", fill=(255, 255, 255))
        for i, (img_path, ts) in enumerate(zip(chunk, chunk_ts)):
            global_i = s_idx * per_sheet + i + 1
            r, c = i // cols, i % cols
            x = pad + c * (tile_w + pad)
            y = 36 + pad + r * (tile_h + header_h + pad)
            draw.rectangle([x, y, x + tile_w, y + header_h], fill=(30, 41, 59))
            mm, ss = int(ts // 60), ts % 60
            f24 = int(round(ts * 24)) + 1
            draw.text((x + 8, y + 7), f"Scene #{global_i:02d} | {mm:02d}:{ss:05.2f} | Frame24 #{f24}", fill=(248, 250, 252))
            try:
                with Image.open(img_path) as im:
                    im = im.convert("RGB")
                    im.thumbnail((tile_w, tile_h), Image.Resampling.LANCZOS)
                    matte = Image.new("RGB", (tile_w, tile_h), (15, 23, 42))
                    matte.paste(im, ((tile_w - im.width) // 2, (tile_h - im.height) // 2))
                    canvas.paste(matte, (x, y + header_h))
            except Exception:
                pass
        sf = out_dir / f"sheet_{s_idx + 1:02d}.jpg"
        canvas.save(sf, quality=86)
        sheet_paths.append(str(sf))
    return sheet_paths


def extract_flagship(v):
    if not v.get("video_path"):
        return v
    mp4 = Path(v["video_path"])
    stem = mp4.stem
    print(f"[EXTRACT] {stem} ...")

    # Probe duration
    p = run_cmd(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(mp4)])
    duration = float((p.stdout or "0").strip() or 0)
    v["duration_sec"] = round(duration, 2)

    # 1. Audio MP3
    mp3_path = AUDIO_DIR / f"{stem}.mp3"
    if not mp3_path.exists() or mp3_path.stat().st_size < 10_000:
        run_cmd(["ffmpeg", "-y", "-i", str(mp4), "-vn", "-acodec", "libmp3lame", "-b:a", "160k", str(mp3_path)])
    v["audio_mp3"] = str(mp3_path)

    # 2. Exact 24fps frames (scaled cleanly to max 960px wide, q=7 -> crisp & compact ~25KB/frame)
    f24_dir = FRAMES_DIR / stem
    f24_dir.mkdir(parents=True, exist_ok=True)
    existing = list(f24_dir.glob("frame_*.jpg"))
    if len(existing) < max(50, int(duration * 24 * 0.9)):
        for old in existing:
            old.unlink(missing_ok=True)
        run_cmd([
            "ffmpeg", "-y", "-i", str(mp4),
            "-vf", "fps=24,scale='min(960,iw)':-2",
            "-q:v", "7",
            str(f24_dir / "frame_%06d.jpg"),
        ])
    frame_count = len(list(f24_dir.glob("frame_*.jpg")))
    v["frames_24fps_dir"] = str(f24_dir)
    v["frames_24fps_count"] = frame_count

    # 3. Scene keyframes (24 representative evenly-spaced + scene-change keyframes -> 2 sheets per video)
    sc_dir = SCENES_DIR / stem
    sc_dir.mkdir(parents=True, exist_ok=True)
    res = run_cmd(["ffmpeg", "-i", str(mp4), "-vf", "select='eq(n,0)+gt(scene,0.32)',showinfo", "-f", "null", "-"])
    pts = []
    for line in (res.stderr or "").splitlines():
        if "pts_time:" in line:
            m = re.search(r"pts_time:([0-9.]+)", line)
            if m:
                pts.append(float(m.group(1)))
    dedup = []
    for t in sorted(pts):
        if not dedup or t - dedup[-1] >= 8.0:
            dedup.append(round(t, 2))
    if len(dedup) < 12 and duration > 30:
        step = duration / 20.0
        dedup = [round(i * step, 2) for i in range(20)]
    elif len(dedup) > 24:
        step = len(dedup) / 24.0
        dedup = [dedup[int(i * step)] for i in range(24)]

    scene_files, scene_records = [], []
    for i_s, ts in enumerate(dedup, start=1):
        fn = min(max(1, int(round(ts * 24)) + 1), max(1, frame_count))
        src = f24_dir / f"frame_{fn:06d}.jpg"
        dst = sc_dir / f"scene_{i_s:03d}_t{ts:06.1f}s.jpg"
        if src.exists():
            dst.write_bytes(src.read_bytes())
            scene_files.append(dst)
            scene_records.append({"scene_index": i_s, "timestamp_sec": ts, "frame_24fps_index": fn, "image_path": str(dst)})

    sheets = build_contact_sheets(scene_files, [r["timestamp_sec"] for r in scene_records], sc_dir, stem)
    (sc_dir / "scenes.json").write_text(json.dumps({"stem": stem, "duration_sec": round(duration, 2), "frames_24fps_count": frame_count, "scenes": scene_records, "contact_sheets": sheets}, indent=2), encoding="utf-8")
    v["scenes_dir"] = str(sc_dir)
    v["scene_count"] = len(scene_records)
    v["contact_sheets"] = sheets
    print(f"[DONE] {stem}: {duration:.0f}s | {frame_count:,} frames@24fps | {len(scene_records)} scenes | {len(sheets)} sheets")
    return v


def main():
    VIDEOS_DIR.mkdir(parents=True, exist_ok=True)
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    FRAMES_DIR.mkdir(parents=True, exist_ok=True)
    SCENES_DIR.mkdir(parents=True, exist_ok=True)

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    flags = [v for v in manifest["videos"] if v.get("flagship") and v.get("video_path")]
    print(f"Extracting 24fps Frames + Scene Storyboards for {len(flags)} Flagship Videos (2 workers)...")
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
        ex_res = list(ex.map(extract_flagship, flags))

    by_id = {v["id"]: v for v in ex_res}
    manifest["videos"] = [by_id.get(v["id"], v) for v in manifest["videos"]]
    manifest["flagship_frames_24fps_total"] = sum(v.get("frames_24fps_count", 0) for v in manifest["videos"])
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nFLAGSHIP EXTRACTION COMPLETE: {manifest['flagship_frames_24fps_total']:,} frames@24fps across {len(ex_res)} flagship videos!")


if __name__ == "__main__":
    main()
