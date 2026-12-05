import concurrent.futures
import json
import subprocess
from pathlib import Path

ROOT = Path(r"E:\1studio\PROJECTS\yt-ai-filmmaking-distill")
VIDEOS_DIR = ROOT / "videos"
AUDIO_DIR = ROOT / "audio"
MANIFEST_PATH = ROOT / "manifest.json"
DENO_PATH = r"E:\ProgramFile\deno\deno.exe"
COOKIES_PATH = r"E:\1STUDIO\RESOURES\www.youtube.com_cookies2.txt"

# 18 Curated Masterclasses across all 8 channels:
# mode="full" -> 720p MP4 + Audio MP3/WAV + 24fps Frames + Scene Contact Sheets + Whisper SRT
# mode="audio" -> Audio MP3/WAV + Whisper SRT
TARGETS = [
    # 8 Flagship Full Videos (1 per channel)
    (1,  "jackvsai",            "_X7KQVwsn9U", "full",  "How to Make Studio-Quality AI Animation (Full Guide)"),
    (2,  "higgsfieldai",        "OiULPvTJ-0E", "full",  "How To Save AI Credits With Higgsfield + Blender"),
    (3,  "thomascreates12",     "sR0UmkyYAr8", "full",  "How to Make Short Dramas Better than 99% of People (with AI)"),
    (4,  "roboverse987",        "siZcUPnoRE4", "full",  "How to Make AI Short Films Better than 99% of People"),
    (5,  "taoprompts",          "zzBmvzR-URg", "full",  "The ONLY 7 Prompts You Need to Create Any AI Video"),
    (6,  "levelupwithblessing", "jZQ_clu2DTY", "full",  "How I Create AI Movies Step-by-Step (Full Beginner Guide)"),
    (7,  "yourivanhofwegen",    "Xe0HtOj0Ohg", "full",  "The NEW Way to Storyboard AI Videos (Dreamina 2.0 Canvas)"),
    (8,  "higgsfieldanimation", "_m7oNOKvm_w", "full",  "The Only Industry-Level Pipeline for AI Animated Characters"),

    # 10 Bonus Deep-Dive Masterclasses (Audio + Whisper Transcript)
    (9,  "jackvsai",            "h8MoApF3TaU", "audio", "How to Build Your Own AI Micro Dramas (Full Course)"),
    (10, "higgsfieldai",        "wFbgrPmVXb0", "audio", "How I Make Realistic AI Short Films Using Seedance 2.5 - Full Guide"),
    (11, "thomascreates12",     "VaiIIsqEAkM", "audio", "How to Make Hyper Realistic AI Short Films (Beginner to Pro)"),
    (12, "roboverse987",        "YW9c8gV5Otc", "audio", "How to Use Google Flow to Create Cinematic AI Videos (Step by Step)"),
    (13, "taoprompts",          "_jEFcFftcy8", "audio", "MAGI-2 vs Seedance 2.5: Same Quality for 6x Less? (Full Guide)"),
    (14, "levelupwithblessing", "Msu_zpsicJ8", "audio", "How to Make AI Movie Characters Talk With Real Emotion (Fish Audio Drama 3)"),
    (15, "yourivanhofwegen",    "AYBn44tOLcE", "audio", "Higgsfield MCP 2.0 Tutorial for Beginners"),
    (16, "higgsfieldanimation", "W-cfOtAjFNI", "audio", "How to Turn Any 2D illustration into 3D With GPT-6 Astra + Blender"),
    (17, "higgsfieldai",        "aI3GJhX8rQs", "audio", "Claude Fable 5.2 Makes Insane Motion Graphics! (Full Workflow)"),
    (18, "taoprompts",          "9Y784B8T4to", "audio", "Kling 4.0 vs Seedance 2.5 vs WAN 3.0 | Full Comparison"),
]


def run_cmd(cmd):
    return subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")


def download_item(row):
    idx, ch, vid, mode, title = row
    stem = f"{idx:02d}_{ch}_{vid}"
    url = f"https://www.youtube.com/watch?v={vid}"
    entry = {
        "index": idx,
        "channel": ch,
        "id": vid,
        "url": url,
        "mode": mode,
        "flagship": mode == "full",
        "title": title,
        "stem": stem,
    }

    wav_out = AUDIO_DIR / f"{stem}_16k.wav"
    mp3_out = AUDIO_DIR / f"{stem}.mp3"

    if mode == "full":
        out_mp4 = VIDEOS_DIR / f"{stem}.mp4"
        if not (out_mp4.exists() and out_mp4.stat().st_size > 1_000_000):
            cmd = [
                "yt-dlp", "-4", "--no-warnings",
                "--js-runtimes", f"deno:{DENO_PATH}",
                "--remote-components", "ejs:github",
                "--cookies", COOKIES_PATH,
                "--sleep-requests", "1.5",
                "--socket-timeout", "25",
                "--retries", "3",
                "-f", "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best[height<=720]",
                "--merge-output-format", "mp4",
                "-o", str(out_mp4),
                url,
            ]
            res = run_cmd(cmd)
            if res.returncode != 0 or not out_mp4.exists():
                entry["status"] = "failed"
                entry["error"] = (res.stderr or res.stdout)[-400:]
                print(f"[FAIL FULL] {stem}: {entry['error'][:140]}")
                return entry
        entry["video_path"] = str(out_mp4)
        entry["file_size_mb"] = round(out_mp4.stat().st_size / (1024 * 1024), 2)
        if not (mp3_out.exists() and mp3_out.stat().st_size > 10_000):
            run_cmd(["ffmpeg", "-y", "-i", str(out_mp4), "-vn", "-acodec", "libmp3lame", "-b:a", "128k", str(mp3_out)])
        if not (wav_out.exists() and wav_out.stat().st_size > 10_000):
            run_cmd(["ffmpeg", "-y", "-i", str(out_mp4), "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", str(wav_out)])
        entry["audio_mp3"] = str(mp3_out)
        entry["audio_wav_16k"] = str(wav_out)
        entry["status"] = "downloaded"
        print(f"[FULL OK] {stem} ({entry['file_size_mb']} MB)")
    else:
        raw_audio = AUDIO_DIR / f"{stem}_raw.%(ext)s"
        if not (wav_out.exists() and wav_out.stat().st_size > 10_000):
            cmd = [
                "yt-dlp", "-4", "--no-warnings",
                "--js-runtimes", f"deno:{DENO_PATH}",
                "--remote-components", "ejs:github",
                "--cookies", COOKIES_PATH,
                "--sleep-requests", "1.5",
                "--socket-timeout", "25",
                "--retries", "3",
                "-f", "bestaudio[ext=m4a]/bestaudio/worstaudio",
                "-o", str(raw_audio),
                url,
            ]
            res = run_cmd(cmd)
            found = list(AUDIO_DIR.glob(f"{stem}_raw.*"))
            if res.returncode != 0 or not found:
                entry["status"] = "failed"
                entry["error"] = (res.stderr or res.stdout)[-400:]
                print(f"[FAIL AUDIO] {stem}: {entry['error'][:140]}")
                return entry
            src_a = found[0]
            run_cmd(["ffmpeg", "-y", "-i", str(src_a), "-vn", "-acodec", "libmp3lame", "-b:a", "128k", str(mp3_out)])
            run_cmd(["ffmpeg", "-y", "-i", str(src_a), "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", str(wav_out)])
            src_a.unlink(missing_ok=True)
        entry["audio_mp3"] = str(mp3_out)
        entry["audio_wav_16k"] = str(wav_out)
        entry["file_size_mb"] = round(mp3_out.stat().st_size / (1024 * 1024), 2) if mp3_out.exists() else 0
        entry["status"] = "downloaded"
        print(f"[AUDIO OK] {stem} ({entry['file_size_mb']} MB)")

    # Probe exact duration
    p = run_cmd(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(wav_out)])
    try:
        entry["duration_sec"] = round(float((p.stdout or "0").strip() or 0), 2)
    except Exception:
        entry["duration_sec"] = 0
    return entry


def main():
    VIDEOS_DIR.mkdir(parents=True, exist_ok=True)
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    # Remove temp test audio if present
    for f in AUDIO_DIR.glob("_test_check.*"):
        f.unlink(missing_ok=True)

    print(f"Downloading 8 Flagship Videos + 10 Bonus Audio Masterclasses (2 polite workers)...")
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
        results = list(ex.map(download_item, TARGETS))
    results.sort(key=lambda x: x["index"])

    ok_cnt = sum(1 for r in results if r.get("status") == "downloaded")
    total_min = sum(r.get("duration_sec", 0) for r in results) / 60.0
    manifest = {
        "channels_count": 8,
        "videos_total": len(results),
        "downloaded_ok": ok_cnt,
        "total_duration_minutes": round(total_min, 1),
        "videos": results,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nDOWNLOAD COMPLETE: {ok_cnt}/{len(results)} OK | {total_min:.1f} minutes total -> {MANIFEST_PATH}")


if __name__ == "__main__":
    main()
