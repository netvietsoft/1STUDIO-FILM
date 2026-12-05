import concurrent.futures
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(r"E:\1studio\PROJECTS\fb-ai-filmmaking-distill")
VIDEOS_DIR = ROOT / "videos"
MANIFEST_PATH = ROOT / "manifest.json"

# All unique public videos/reels discovered on https://www.facebook.com/Joliemexemphim (via share/1Dt9kSvfMp)
CANDIDATE_URLS = [
    ("946900661435162", "https://www.facebook.com/reel/946900661435162/"),
    ("2140905429860884", "https://www.facebook.com/reel/2140905429860884/"),
    ("1433788665430922", "https://www.facebook.com/reel/1433788665430922/"),
    ("1806574927225486", "https://www.facebook.com/reel/1806574927225486/"),
    ("1617837407052937", "https://www.facebook.com/reel/1617837407052937/"),
    ("2263576834219737", "https://www.facebook.com/reel/2263576834219737/"),
    ("1726221432352891", "https://www.facebook.com/reel/1726221432352891/"),
    ("1464385819142514", "https://www.facebook.com/reel/1464385819142514/"),
    ("913805985058905", "https://www.facebook.com/reel/913805985058905/"),
    ("1163823599436646", "https://www.facebook.com/reel/1163823599436646/"),
    ("1477292764495465", "https://www.facebook.com/Joliemexemphim/videos/1477292764495465/"),
    ("2187974889269903", "https://www.facebook.com/Joliemexemphim/videos/2187974889269903/"),
    ("1991636778182493", "https://www.facebook.com/Joliemexemphim/videos/1991636778182493/"),
    ("1403852568624012", "https://www.facebook.com/Joliemexemphim/videos/1403852568624012/"),
    ("1794573641673296", "https://www.facebook.com/Joliemexemphim/videos/1794573641673296/"),
    ("2568027460346761", "https://www.facebook.com/Joliemexemphim/videos/2568027460346761/"),
    ("1032898476509018", "https://www.facebook.com/Joliemexemphim/videos/1032898476509018/"),
    ("1601101601514350", "https://www.facebook.com/Joliemexemphim/videos/1601101601514350/"),
]


def fetch_meta(item):
    idx, (vid, url) = item
    cmd = [
        "yt-dlp",
        "--no-warnings",
        "--socket-timeout",
        "15",
        "--dump-json",
        "--skip-download",
        url,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if res.returncode != 0 or not res.stdout.strip():
        return {
            "index": idx,
            "id": vid,
            "url": url,
            "status": "meta_failed",
            "error": (res.stderr or res.stdout)[-400:],
        }
    try:
        info = json.loads(res.stdout.splitlines()[0])
    except Exception as exc:
        return {
            "index": idx,
            "id": vid,
            "url": url,
            "status": "meta_parse_error",
            "error": str(exc),
        }
    title = info.get("title") or ""
    desc = info.get("description") or ""
    duration = float(info.get("duration") or 0)
    return {
        "index": idx,
        "id": str(info.get("id") or vid),
        "url": url,
        "webpage_url": info.get("webpage_url") or url,
        "title": title,
        "description": desc,
        "duration": duration,
        "width": info.get("width"),
        "height": info.get("height"),
        "fps": info.get("fps"),
        "uploader": info.get("uploader"),
        "upload_date": info.get("upload_date"),
        "view_count": info.get("view_count"),
        "status": "meta_ok",
    }


def download_one(entry):
    vid = entry["id"]
    idx = entry["index"]
    url = entry["url"]
    duration = entry.get("duration") or 0

    # Skip extremely long (>15 min) non-tutorial drama uploads so we don't extract 55,000 movie frames unnecessarily
    text_blob = f"{entry.get('title', '')} {entry.get('description', '')}".lower()
    if duration > 900 and not any(k in text_blob for k in ["ai", "comfy", "seedance", "workflow", "prompt", "hướng dẫn", "phim ngắn ai"]):
        entry["status"] = "skipped_long_non_ai"
        entry["note"] = f"Duration {duration:.1f}s (>15m) and appears to be a drama/movie upload rather than an AI filmmaking guide."
        print(f"[SKIP] #{idx:02d} {vid} ({duration:.0f}s): {entry.get('title', '')[:80]}")
        return entry

    out_path = VIDEOS_DIR / f"{idx:02d}_{vid}.mp4"
    if out_path.exists() and out_path.stat().st_size > 100_000:
        entry["status"] = "downloaded"
        entry["video_path"] = str(out_path)
        entry["file_size_mb"] = round(out_path.stat().st_size / (1024 * 1024), 2)
        print(f"[CACHED] #{idx:02d} {vid} ({entry['file_size_mb']} MB)")
        return entry

    cmd = [
        "yt-dlp",
        "--no-warnings",
        "--socket-timeout",
        "20",
        "--retries",
        "3",
        "-f",
        "bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best",
        "--merge-output-format",
        "mp4",
        "-o",
        str(out_path),
        url,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if res.returncode == 0 and out_path.exists() and out_path.stat().st_size > 10_000:
        entry["status"] = "downloaded"
        entry["video_path"] = str(out_path)
        entry["file_size_mb"] = round(out_path.stat().st_size / (1024 * 1024), 2)
        print(f"[OK] #{idx:02d} {vid} ({duration:.1f}s, {entry['file_size_mb']} MB)")
    else:
        entry["status"] = "download_failed"
        entry["error"] = (res.stderr or res.stdout)[-500:]
        print(f"[FAIL] #{idx:02d} {vid}: {entry['error'][:160]}")
    return entry


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "all"
    VIDEOS_DIR.mkdir(parents=True, exist_ok=True)

    if mode == "meta" or not MANIFEST_PATH.exists():
        print(f"Fetching metadata for {len(CANDIDATE_URLS)} Facebook videos (4 workers)...")
        items = [(i + 1, pair) for i, pair in enumerate(CANDIDATE_URLS)]
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
            results = list(ex.map(fetch_meta, items))
        results.sort(key=lambda x: x["index"])
        manifest = {
            "source_share_url": "https://www.facebook.com/share/1Dt9kSvfMp/",
            "resolved_page": "https://www.facebook.com/Joliemexemphim",
            "page_name": "Jolie Mê Xem Phim",
            "videos": results,
        }
        MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
        ok = sum(1 for r in results if r["status"] == "meta_ok")
        print(f"Metadata complete: {ok}/{len(results)} OK -> {MANIFEST_PATH}")
        for r in results:
            print(f"  #{r['index']:02d} {r['id']} | {r.get('duration', 0):6.1f}s | {r.get('title', r.get('error', ''))[:95]}")
        if mode == "meta":
            return

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    to_dl = [v for v in manifest["videos"] if v.get("status") in ("meta_ok", "download_failed", "downloaded")]
    print(f"\nDownloading {len(to_dl)} videos (3 workers)...")
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
        updated = list(ex.map(download_one, to_dl))
    by_id = {v["id"]: v for v in updated}
    manifest["videos"] = [by_id.get(v["id"], v) for v in manifest["videos"]]
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    dl_ok = sum(1 for v in manifest["videos"] if v.get("status") == "downloaded")
    skipped = sum(1 for v in manifest["videos"] if str(v.get("status", "")).startswith("skipped"))
    failed = sum(1 for v in manifest["videos"] if "failed" in str(v.get("status", "")))
    print(f"\nSUMMARY: downloaded={dl_ok}, skipped={skipped}, failed={failed}")


if __name__ == "__main__":
    main()
