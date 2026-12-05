import concurrent.futures
import json
import socket
import time
import urllib.parse
import urllib.request
from pathlib import Path

# Force IPv4 to prevent Windows IPv6 stall
_orig_getaddrinfo = socket.getaddrinfo
def _ipv4_getaddrinfo(host, port, family=0, type=0, proto=0, flags=0):
    return _orig_getaddrinfo(host, port, socket.AF_INET, type, proto, flags)
socket.getaddrinfo = _ipv4_getaddrinfo

OUT_DIR = Path(r"E:\1studio\PROJECTS\ai-film-knowledge-base\repos_ecosystem_phase2\_discovery")
OUT_DIR.mkdir(parents=True, exist_ok=True)

HEADERS = {"User-Agent": "1Studio-Discovery-Bot/1.0"}

HF_PIPELINES = [
    "text-to-video",
    "image-to-video",
    "text-to-image",
    "image-to-image",
    "image-to-3d",
    "text-to-speech",
    "text-to-audio",
]

HF_KEYWORDS = [
    "Wan2.2", "LTX-2", "FLUX.2", "Qwen-Image", "InfiniteTalk",
    "SeedVR2", "FlashVSR", "IndexTTS", "ACE-Step", "MMAudio",
    "TRELLIS", "Cosmos", "SkyReels", "VACE", "MatAnyone",
    "LivePortrait", "fish-speech", "CosyVoice", "Chatterbox",
    "ToonCrafter", "UniRig", "InfiniteYou", "LightX2V", "HunyuanVideo-Foley",
]


def fetch_json(url: str):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def query_pipeline(tag: str, sort_key: str):
    url = f"https://huggingface.co/api/models?pipeline_tag={urllib.parse.quote(tag)}&sort={sort_key}&direction=-1&limit=15"
    try:
        items = fetch_json(url)
        return (tag, sort_key, [
            {
                "id": m.get("id"),
                "downloads": m.get("downloads"),
                "likes": m.get("likes"),
                "trendingScore": m.get("trendingScore"),
                "gated": m.get("gated"),
                "lastModified": m.get("lastModified"),
                "tags": [t for t in (m.get("tags") or []) if t.startswith("license:") or t in ("diffusers", "comfyui", "gguf", "safetensors")],
            }
            for m in items
        ])
    except Exception as e:
        return (tag, sort_key, [{"error": str(e)}])


def query_keyword(kw: str):
    url = f"https://huggingface.co/api/models?search={urllib.parse.quote(kw)}&sort=likes&direction=-1&limit=6"
    try:
        items = fetch_json(url)
        return (kw, [
            {
                "id": m.get("id"),
                "pipeline_tag": m.get("pipeline_tag"),
                "downloads": m.get("downloads"),
                "likes": m.get("likes"),
                "gated": m.get("gated"),
                "lastModified": m.get("lastModified"),
                "license_tags": [t for t in (m.get("tags") or []) if t.startswith("license:")],
            }
            for m in items
        ])
    except Exception as e:
        return (kw, [{"error": str(e)}])


def main():
    t0 = time.time()
    hf_results = {"by_pipeline_trending": {}, "by_pipeline_downloads": {}, "by_keyword": {}}
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        pipe_futs = [
            ex.submit(query_pipeline, tag, sort_key)
            for tag in HF_PIPELINES
            for sort_key in ("trendingScore", "downloads")
        ]
        kw_futs = [ex.submit(query_keyword, kw) for kw in HF_KEYWORDS]
        for f in pipe_futs:
            tag, sort_key, data = f.result()
            bucket = "by_pipeline_trending" if sort_key == "trendingScore" else "by_pipeline_downloads"
            hf_results[bucket][tag] = data
        for f in kw_futs:
            kw, data = f.result()
            hf_results["by_keyword"][kw] = data

    out = OUT_DIR / "hf_discovery.json"
    out.write_text(json.dumps(hf_results, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Done HF scan in {time.time()-t0:.1f}s -> {out}")
    print("\n=== TOP TRENDING HF MODELS BY PIPELINE (12/2026) ===")
    for tag in HF_PIPELINES:
        top = hf_results["by_pipeline_trending"].get(tag, [])[:5]
        names = ", ".join(f"{x.get('id')} (L:{x.get('likes')}, D:{x.get('downloads')})" for x in top if "id" in x)
        print(f"  [{tag:15s}] {names}")
    print("\n=== TOP LIKED HF MODELS BY KEYWORD ===")
    for kw in HF_KEYWORDS:
        top = hf_results["by_keyword"].get(kw, [])[:2]
        names = ", ".join(f"{x.get('id')} (L:{x.get('likes')}, lic={x.get('license_tags')}, gated={x.get('gated')})" for x in top if "id" in x)
        print(f"  [{kw:18s}] {names}")


if __name__ == "__main__":
    main()
