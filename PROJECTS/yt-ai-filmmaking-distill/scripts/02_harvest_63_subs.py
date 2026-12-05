import concurrent.futures
import json
import re
import subprocess
import time
from pathlib import Path

ROOT = Path(r"E:\1studio\PROJECTS\yt-ai-filmmaking-distill")
SUBS_DIR = ROOT / "subtitles"
VIDEOS_DIR = ROOT / "videos"
AUDIO_DIR = ROOT / "audio"
DENO_PATH = r"E:\ProgramFile\deno\deno.exe"
COOKIES_PATH = r"E:\1STUDIO\RESOURES\www.youtube.com_cookies2.txt"

# 63 Curated Masterclass Videos across all 8 channels (8 per channel, 7 for @higgsfieldanimation)
# flag=True marks the 8 undisputed #1 Flagship videos (1 per channel) for full MP4 + Audio + 24fps + Scene Sheets
CURATED = [
    # 1. @jackvsai (8 videos)
    ("jackvsai", "_X7KQVwsn9U", True,  "How to Make Studio-Quality AI Animation (Full Guide)"),
    ("jackvsai", "olw4phYFtKY", False, "How to Make Studio-Quality Anime with AI (Full Guide)"),
    ("jackvsai", "7FjbGrBvKnQ", False, "How to Make Studio-Quality AI Commercials in 4K (Full Guide)"),
    ("jackvsai", "EXD_DeCRdhc", False, "How to Make ULTRA Realistic AI Videos (Full Guide)"),
    ("jackvsai", "h8MoApF3TaU", False, "How to Build Your Own AI Micro Dramas (Full Course)"),
    ("jackvsai", "IX21wLPF5JM", False, "How to Get PERFECT Voice Consistency in Your AI Videos (NEW Method)"),
    ("jackvsai", "9axNVcUGVk4", False, "How to Spend 75% LESS on Seedance 2.5 (Pro Method)"),
    ("jackvsai", "BiXWH3QUX1Q", False, "How a Pro VFX Artist Mixes Real Footage with AI"),

    # 2. @higgsfieldai (8 videos)
    ("higgsfieldai", "OiULPvTJ-0E", True,  "How To Save AI Credits With Higgsfield + Blender"),
    ("higgsfieldai", "wFbgrPmVXb0", False, "How I Make Realistic AI Short Films Using Seedance 2.5 - Full Guide"),
    ("higgsfieldai", "FRukXPBqlNo", False, "The Newest Workflow For Ultra Realistic AI Characters (Seedance 2.5 4K + Claude Fable 5.2)"),
    ("higgsfieldai", "1BzzdY-nK9A", False, "How I Get Perfect AI Realism in Every Shot (3 Steps)"),
    ("higgsfieldai", "cBxKZcalwkM", False, "How We Made a 60M View AI Drama (Step-by-Step)"),
    ("higgsfieldai", "sCukTWZEt7Q", False, "You Will Stop Burning Your AI Credits After Watching This (3 Tips)"),
    ("higgsfieldai", "aI3GJhX8rQs", False, "Claude Fable 5.2 Makes Insane Motion Graphics! (Full Workflow)"),
    ("higgsfieldai", "S5fMIf3RQ2U", False, "Is This The Most Underrated, Cheapest AI Video Model of 2026? ($0.08/Second)"),

    # 3. @thomascreates12 (8 videos)
    ("thomascreates12", "sR0UmkyYAr8", True,  "How to Make Short Dramas Better than 99% of People (with AI)"),
    ("thomascreates12", "1g6rQ8Bxb6U", False, "Give Me 14 Min, You'll Master VIRAL AI Micro Dramas"),
    ("thomascreates12", "VaiIIsqEAkM", False, "How to Make Hyper Realistic AI Short Films (Beginner to Pro)"),
    ("thomascreates12", "tWka3nH7CVg", False, "How to Make Studio Quality Anime with AI (Full Workflow)"),
    ("thomascreates12", "ykZOjnGhJK0", False, "How to Star in Your Own AI Movie (Perfect Lipsync)"),
    ("thomascreates12", "ZySE2eTBXmM", False, "How to Make AI Videos That Look & Sound Realistic"),
    ("thomascreates12", "wFijxFP9wBw", False, "How to Face Swap Yourself Into Any Video with AI"),
    ("thomascreates12", "69_EJD4FEPg", False, "How to Start Making AI Short Films in 2026"),

    # 4. @roboverse987 (8 videos)
    ("roboverse987", "siZcUPnoRE4", True,  "How to Make AI Short Films Better than 99% of People"),
    ("roboverse987", "i7NyTjNFKtw", False, "How to Make VIRAL Short Dramas with AI (Step by Step)"),
    ("roboverse987", "3HPpMTIxaYE", False, "MAGI-2: This NEW AI Video Generator Is SCARY Good (and CHEAP)"),
    ("roboverse987", "YW9c8gV5Otc", False, "How to Use Google Flow to Create Cinematic AI Videos (Step by Step)"),
    ("roboverse987", "dJSJMt4ESEU", False, "How to Use Higgsfield AI Better than 99% of People"),
    ("roboverse987", "TgOCUAMqTcE", False, "I Tried Every AI Video Generator (Here's What's ACTUALLY Good)"),
    ("roboverse987", "w2EFraKP7jw", False, "Best AI Image Generator in 2026 (Most Realistic)"),
    ("roboverse987", "aWxiXaHazgw", False, "How to Make 3D Animated YouTube Shorts with AI (Ultra Realistic)"),

    # 5. @taoprompts (8 videos)
    ("taoprompts", "zzBmvzR-URg", True,  "The ONLY 7 Prompts You Need to Create Any AI Video"),
    ("taoprompts", "_jEFcFftcy8", False, "MAGI-2 vs Seedance 2.5: Same Quality for 6x Less? (Full Guide)"),
    ("taoprompts", "9Y784B8T4to", False, "Kling 4.0 vs Seedance 2.5 vs WAN 3.0 | Full Comparison"),
    ("taoprompts", "G5D053drKB8", False, "Seedance 2.5 vs Minimax H3 vs Google Omni vs Kling 3.0 | Full Comparison"),
    ("taoprompts", "70I52_Ex6H4", False, "How to Prompt for Ultra Realistic AI Videos in Seedance 2.5"),
    ("taoprompts", "Kjdz3gAwrL4", False, "7 Updated Tips to Master Consistency in AI Video (Characters & Backgrounds)"),
    ("taoprompts", "TggVh3WCwxg", False, "4-Step Workflow to Make Cinematic AI Films"),
    ("taoprompts", "qvhuZ9RW0wo", False, "Who Wins Motion Design? (Gemini 4 Argon vs Claude Opus 5.5 vs GPT 6 Astra)"),

    # 6. @levelupwithblessing (8 videos)
    ("levelupwithblessing", "jZQ_clu2DTY", True,  "How I Create AI Movies Step-by-Step (Full Beginner Guide You Can Copy Today)"),
    ("levelupwithblessing", "Msu_zpsicJ8", False, "How to Make AI Movie Characters Talk With Real Emotion (Fish Audio Drama 3)"),
    ("levelupwithblessing", "pyNrifivNb0", False, "How To Make AI Images Talk With Dialogue & Create Movie Scenes"),
    ("levelupwithblessing", "F20s6U9EPoM", False, "How I Create AI Cartoon Movies (Complete Beginner Tutorial)"),
    ("levelupwithblessing", "kaddM-Hwtt8", False, "How to Make AI Movies With Consistent Characters (Topview AI)"),
    ("levelupwithblessing", "g2wnb-KkSjM", False, "How I Create 1-30 Minute Cinematic AI Movies With MagicLight AI"),
    ("levelupwithblessing", "_wR_hYoRNrA", False, "I Tested Wan 3.0 vs Seedance 2.5"),
    ("levelupwithblessing", "uSZOH9UMNsM", False, "The Prompt Engineering Secret Behind Every Great AI Movie"),

    # 7. @yourivanhofwegen (8 videos)
    ("yourivanhofwegen", "Xe0HtOj0Ohg", True,  "The NEW Way to Storyboard AI Videos (Dreamina 2.0 Canvas)"),
    ("yourivanhofwegen", "AYBn44tOLcE", False, "Higgsfield MCP 2.0 Tutorial for Beginners"),
    ("yourivanhofwegen", "Yr1iDC2yeA8", False, "STOP Wasting Credits & Master Higgsfield AI in 13 Minutes"),
    ("yourivanhofwegen", "WNUfCMaKJuc", False, "MAGI-2 Just Became the NEW Best AI Video Generator!"),
    ("yourivanhofwegen", "SH1z6xHq55c", False, "Make an AI Micro Drama Series in One Afternoon (Full Tutorial)"),
    ("yourivanhofwegen", "I9EvujHJm3o", False, "How to Make AI Videos for FREE (Unlimited Technique)"),
    ("yourivanhofwegen", "nmpHMBnZHWQ", False, "Best FREE AI Video Generators (Backed by Data)"),
    ("yourivanhofwegen", "x-lGWmPfDAY", False, "This AI System Makes YouTube Shorts While You Sleep (No Code)"),

    # 8. @higgsfieldanimation (6 videos — skip 2hr podcast interview, include all tutorials & shorts)
    ("higgsfieldanimation", "_m7oNOKvm_w", True,  "The Only Industry-Level Pipeline for AI Animated Characters"),
    ("higgsfieldanimation", "qqX2U9uk4Pg", False, "Master AI Animation in 3 Steps: Full Beginner Workflow"),
    ("higgsfieldanimation", "W-cfOtAjFNI", False, "How to Turn Any 2D illustration into 3D With GPT-6 Astra + Blender"),
    ("higgsfieldanimation", "8icJ67IsXnc", False, "One More Minute | Animated Horror Short Film | Higgsfield Originals"),
    ("higgsfieldanimation", "ZncA70OAgPw", False, "Passport Rush | AI Animated Short Film | Higgsfield Originals"),
    ("higgsfieldanimation", "fLFsXLQOL3E", False, "If You Stop Loving Me, I'll Die | AI Animated Short Film | Higgsfield Originals"),
]


def srt_to_clean_text(srt_text: str) -> str:
    """Deduplicate rolling YouTube auto-caption lines into clean readable prose."""
    lines = []
    last = ""
    for raw in srt_text.splitlines():
        s = raw.strip()
        if not s or s.isdigit() or "-->" in s:
            continue
        s = re.sub(r"<[^>]+>", "", s)
        s = s.replace("&amp;", "&").replace("&gt;", ">").replace("&lt;", "<").replace("&#39;", "'").replace("&quot;", '"')
        s = re.sub(r"\s+", " ", s).strip()
        if not s or s == last:
            continue
        # Skip prefix duplicates common in YouTube rolling captions
        if last and (s.startswith(last) or last.endswith(s)):
            if len(s) > len(last) and lines:
                lines[-1] = s
                last = s
            continue
        lines.append(s)
        last = s
    return " ".join(lines)


def harvest_sub(item):
    idx, (ch, vid, is_flag, title) = item
    ch_sub_dir = SUBS_DIR / ch
    ch_sub_dir.mkdir(parents=True, exist_ok=True)
    stem = f"{idx:02d}_{ch}_{vid}"
    txt_out = ch_sub_dir / f"{stem}.txt"
    srt_glob = list(ch_sub_dir.glob(f"{stem}*.srt"))
    if txt_out.exists() and txt_out.stat().st_size > 200:
        return {
            "index": idx, "channel": ch, "id": vid, "flagship": is_flag, "title": title,
            "sub_status": "cached", "txt_path": str(txt_out),
            "srt_path": str(srt_glob[0]) if srt_glob else None,
            "chars": txt_out.stat().st_size,
        }

    url = f"https://www.youtube.com/watch?v={vid}"
    out_tpl = str(ch_sub_dir / f"{stem}.%(ext)s")
    cmd = [
        "yt-dlp", "-4", "--no-warnings",
        "--remote-components", "ejs:github",
        "--cookies", COOKIES_PATH,
        "--skip-download",
        "--write-sub", "--write-auto-sub",
        "--sub-lang", "en,en-US,en-GB,vi",
        "--sub-format", "srt/vtt/best",
        "--convert-subs", "srt",
        "--sleep-requests", "1.5",
        "--sleep-subtitles", "1.5",
        "--socket-timeout", "20",
        "--retries", "2",
        "-o", out_tpl,
        url,
    ]
    if Path(DENO_PATH).exists():
        cmd[1:1] = ["--js-runtimes", f"deno:{DENO_PATH}"]

    res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    srt_files = sorted(ch_sub_dir.glob(f"{stem}*.srt"))
    if srt_files:
        srt_path = srt_files[0]
        clean = srt_to_clean_text(srt_path.read_text(encoding="utf-8", errors="replace"))
        txt_out.write_text(f"# @{ch} | [{vid}] {title}\n# URL: {url}\n\n{clean}\n", encoding="utf-8")
        print(f"[SUB OK] #{idx:02d} @{ch} [{vid}] ({len(clean):,} chars) — {title[:55]}")
        return {
            "index": idx, "channel": ch, "id": vid, "flagship": is_flag, "title": title,
            "sub_status": "ok", "txt_path": str(txt_out), "srt_path": str(srt_path), "chars": len(clean),
        }
    else:
        err = (res.stderr or res.stdout or "").strip()[-200:]
        print(f"[SUB MISS] #{idx:02d} @{ch} [{vid}] — {err[:120]}")
        return {
            "index": idx, "channel": ch, "id": vid, "flagship": is_flag, "title": title,
            "sub_status": "missing", "error": err, "chars": 0,
        }


def main():
    SUBS_DIR.mkdir(parents=True, exist_ok=True)
    items = [(i + 1, row) for i, row in enumerate(CURATED)]
    print(f"Harvesting YouTube subtitles for {len(items)} curated AI filmmaking videos (2 polite workers)...")
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
        results = list(ex.map(harvest_sub, items))
    results.sort(key=lambda x: x["index"])

    manifest = {
        "channels_count": 8,
        "curated_count": len(results),
        "flagship_count": sum(1 for r in results if r["flagship"]),
        "subs_ok": sum(1 for r in results if r["sub_status"] in ("ok", "cached")),
        "total_transcript_chars": sum(r.get("chars", 0) for r in results),
        "videos": results,
    }
    mpath = ROOT / "manifest.json"
    mpath.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nSUBTITLE HARVEST COMPLETE: {manifest['subs_ok']}/{manifest['curated_count']} OK | {manifest['total_transcript_chars']:,} total chars -> {mpath}")


if __name__ == "__main__":
    main()
