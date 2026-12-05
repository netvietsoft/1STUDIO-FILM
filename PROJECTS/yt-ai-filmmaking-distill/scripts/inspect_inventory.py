import json
from pathlib import Path

inv = json.loads(Path(r"E:\1studio\PROJECTS\yt-ai-filmmaking-distill\channel_inventory.json").read_text(encoding="utf-8"))
for ch in inv["channels"]:
    h = ch["handle"]
    vids = ch["videos"]
    print(f"\n=== @{h} ({len(vids)} videos) ===")
    for i, v in enumerate(vids[:18], 1):
        d = int(v.get("duration") or 0)
        vw = int(v.get("view_count") or 0)
        vid = v["id"]
        title = v["title"][:95]
        print(f"  {i:02d}. [{vid}] {d//60:02d}:{d%60:02d} | {vw:>9,} | {title}")
