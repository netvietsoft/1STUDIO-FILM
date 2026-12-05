import concurrent.futures
import json
import subprocess
from pathlib import Path

ROOT = Path(r"E:\1studio\PROJECTS\yt-ai-filmmaking-distill")
ROOT.mkdir(parents=True, exist_ok=True)
(ROOT / "scripts").mkdir(exist_ok=True)
(ROOT / "videos").mkdir(exist_ok=True)
(ROOT / "audio").mkdir(exist_ok=True)
(ROOT / "subtitles").mkdir(exist_ok=True)
(ROOT / "frames_24fps").mkdir(exist_ok=True)
(ROOT / "scenes").mkdir(exist_ok=True)
(ROOT / "analysis").mkdir(exist_ok=True)

CHANNELS = [
    ("jackvsai", "https://www.youtube.com/@jackvsai"),
    ("higgsfieldai", "https://www.youtube.com/@higgsfieldai"),
    ("thomascreates12", "https://www.youtube.com/@thomascreates12"),
    ("roboverse987", "https://www.youtube.com/@roboverse987"),
    ("taoprompts", "https://www.youtube.com/@taoprompts"),
    ("levelupwithblessing", "https://www.youtube.com/@levelupwithblessing"),
    ("yourivanhofwegen", "https://www.youtube.com/@yourivanhofwegen"),
    ("higgsfieldanimation", "https://www.youtube.com/@higgsfieldanimation"),
]


def scan_tab(handle: str, base_url: str, tab: str, limit: int = 40):
    url = f"{base_url}/{tab}"
    cmd = [
        "yt-dlp",
        "-4",
        "--no-warnings",
        "--flat-playlist",
        "--playlist-end",
        str(limit),
        "--dump-json",
        "--socket-timeout",
        "15",
        url,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    items = []
    for line in (res.stdout or "").splitlines():
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            d = json.loads(line)
            items.append({
                "channel": handle,
                "tab": tab,
                "id": d.get("id"),
                "url": d.get("url") or (f"https://www.youtube.com/watch?v={d.get('id')}" if d.get("id") else None),
                "title": d.get("title") or "",
                "duration": d.get("duration") or 0,
                "view_count": d.get("view_count") or 0,
                "description": (d.get("description") or "")[:300],
            })
        except Exception:
            pass
    return items


def scan_channel(pair):
    handle, base_url = pair
    vids = scan_tab(handle, base_url, "videos", limit=40)
    shorts = scan_tab(handle, base_url, "shorts", limit=25)
    print(f"[SCAN] @{handle:22s} | videos={len(vids):2d} | shorts={len(shorts):2d}")
    return {"handle": handle, "url": base_url, "videos": vids, "shorts": shorts}


def main():
    print(f"Scanning {len(CHANNELS)} YouTube channels (videos + shorts, polite 3 workers)...")
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
        results = list(ex.map(scan_channel, CHANNELS))

    out = {"channels": results}
    inv_path = ROOT / "channel_inventory.json"
    inv_path.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")

    print("\n=== CHANNEL SUMMARY ===")
    total_v, total_s = 0, 0
    for ch in results:
        v_cnt = len(ch["videos"])
        s_cnt = len(ch["shorts"])
        total_v += v_cnt
        total_s += s_cnt
        top3 = sorted(ch["videos"], key=lambda x: x.get("view_count") or 0, reverse=True)[:3]
        print(f"\n@{ch['handle']} — {v_cnt} videos (capped 40), {s_cnt} shorts (capped 25)")
        for t in top3:
            dur = t.get("duration") or 0
            views = t.get("view_count") or 0
            print(f"   - [{t['id']}] ({dur:5.0f}s | {views:>9,} views) {t['title'][:85]}")
    print(f"\nTOTAL SCANNED: {total_v} videos + {total_s} shorts -> {inv_path}")


if __name__ == "__main__":
    main()
