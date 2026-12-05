#!/usr/bin/env python3
"""Ultra-fast IPv4-forced YouTube channel catalog + 24 transcripts for @dankieft & @zero-to-ai3."""
import json, os, socket, subprocess
from concurrent.futures import ThreadPoolExecutor

# Force IPv4 globally in Python (avoids 20s IPv6 blackhole on Windows!)
_orig_getaddrinfo = socket.getaddrinfo
def _ipv4_getaddrinfo(host, port, family=0, type=0, proto=0, flags=0):
    return _orig_getaddrinfo(host, port, socket.AF_INET, type, proto, flags)
socket.getaddrinfo = _ipv4_getaddrinfo

from youtube_transcript_api import YouTubeTranscriptApi
YTDLP = r"E:\ProgramFile\Python\Scripts\yt-dlp.exe"
OUT_DIR = r"E:\1studio\PROJECTS\yt-ai-filmmaking-distill\channels_dec2026"
os.makedirs(OUT_DIR, exist_ok=True)
ytt = YouTubeTranscriptApi()

CHANNELS = [
    ("dankieft", "https://www.youtube.com/@dankieft/videos"),
    ("zero-to-ai3", "https://www.youtube.com/@zero-to-ai3/videos"),
]

def list_channel_ipv4(url):
    raw = subprocess.check_output(
        [YTDLP, "--force-ipv4", "--flat-playlist", "--playlist-end", "25", "-J", "--no-warnings", url],
        text=True, stderr=subprocess.DEVNULL, timeout=45
    )
    entries = json.loads(raw).get("entries", [])
    return [{
        "id": e.get("id"),
        "title": e.get("title"),
        "views": e.get("view_count") or 0,
        "duration": int(e.get("duration") or 0),
        "url": f"https://www.youtube.com/watch?v={e.get('id')}",
    } for e in entries if e.get("id")]

def fetch_tr(vid):
    try:
        if hasattr(ytt, "fetch"):
            tr = ytt.fetch(vid, languages=["en", "en-US", "en-GB", "vi"])
            text = " ".join(s.text.replace("\n", " ").strip() for s in tr)
        else:
            tr = YouTubeTranscriptApi.get_transcript(vid, languages=["en", "en-US", "en-GB", "vi"])
            text = " ".join(s["text"].replace("\n", " ").strip() for s in tr)
        return vid, text, None
    except Exception as e:
        return vid, "", str(e)[:120]

catalog = {}
for cname, url in CHANNELS:
    print(f"[fetch-ipv4] Listing {cname}...", flush=True)
    vids = list_channel_ipv4(url)
    catalog[cname] = vids
    print(f"=== {cname} ({len(vids)} videos) ===", flush=True)
    for i, v in enumerate(vids, 1):
        print(f"  {i:02d}. {v['id']} | views={v['views']} | {v['duration']}s | {v['title']}", flush=True)

    # Top 12 (6 newest + 6 highest views)
    picked, seen = [], set()
    for v in vids[:6]:
        if v["id"] not in seen: seen.add(v["id"]); picked.append(v)
    for v in sorted(vids, key=lambda x: x["views"], reverse=True):
        if len(picked) >= 12: break
        if v["id"] not in seen: seen.add(v["id"]); picked.append(v)

    with ThreadPoolExecutor(max_workers=6) as ex:
        rmap = {vid: (t, err) for vid, t, err in ex.map(fetch_tr, [v["id"] for v in picked])}

    out_list, ok_cnt = [], 0
    for v in picked:
        t, err = rmap[v["id"]]
        if len(t) > 100: ok_cnt += 1
        out_list.append({**v, "transcriptLen": len(t), "error": err, "transcript": t})
        print(f"  [tr] {cname}/{v['id']}: {len(t)} chars | err={err}", flush=True)

    with open(os.path.join(OUT_DIR, f"{cname}_transcripts.json"), "w", encoding="utf-8") as f:
        json.dump(out_list, f, indent=2, ensure_ascii=False)
    print(f"  -> {cname}: {ok_cnt}/{len(picked)} transcripts OK!", flush=True)

with open(os.path.join(OUT_DIR, "catalog.json"), "w", encoding="utf-8") as f:
    json.dump(catalog, f, indent=2, ensure_ascii=False)
print("[DONE]", OUT_DIR)
