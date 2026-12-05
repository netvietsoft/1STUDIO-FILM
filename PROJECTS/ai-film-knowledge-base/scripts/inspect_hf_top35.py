import concurrent.futures
import json
import socket
import time
import urllib.parse
import urllib.request
from pathlib import Path

_orig_getaddrinfo = socket.getaddrinfo
def _ipv4_getaddrinfo(host, port, family=0, type=0, proto=0, flags=0):
    return _orig_getaddrinfo(host, port, socket.AF_INET, type, proto, flags)
socket.getaddrinfo = _ipv4_getaddrinfo

OUT_PATH = Path(r"E:\1studio\PROJECTS\ai-film-knowledge-base\repos_ecosystem_phase2\_discovery\hf_top30_audit.json")
HEADERS = {"User-Agent": "1Studio-HF-Auditor/1.0"}

MODELS = [
    # Video Foundation & Acceleration
    ("Video", "Wan-AI/Wan2.2-TI2V-5B"),
    ("Video", "Wan-AI/Wan2.2-I2V-A14B"),
    ("Video", "Wan-AI/Wan2.2-Animate-14B"),
    ("Video", "Wan-AI/Wan2.1-VACE-14B"),
    ("Video", "Phr00t/WAN2.2-14B-Rapid-AllInOne"),
    ("Video", "Lightricks/LTX-2.5"),
    ("Video", "Pika-Labs/Pika-H3-Flex"),
    ("Video", "lightx2v/Minimax-h3-Turbo"),
    ("Video", "nvidia/Cosmos3-Nano"),
    ("Video", "MeiGen-AI/InfiniteTalk"),
    # Video Upscale & VFX
    ("VFX", "Comfy-Org/SeedVR2"),
    ("VFX", "JunhaoZhuang/FlashVSR-v1.1"),
    ("VFX", "PeiqingYang/MatAnyone2"),
    ("VFX", "KlingTeam/LivePortrait"),
    # Image Foundation & Consistency
    ("Image", "black-forest-labs/FLUX.2-dev"),
    ("Image", "black-forest-labs/flux-3-image-klein-comfy"),
    ("Image", "Qwen/Qwen-Image-2.1"),
    ("Image", "lightx2v/Qwen-Image-Lightning"),
    ("Image", "krea/Krea-2-Raw"),
    ("Image", "inclusionAI/Ming-Image-0.2-Design"),
    ("Image", "ByteDance/InfiniteYou"),
    # 3D & Rigging
    ("3D", "microsoft/TRELLIS.2-4B"),
    ("3D", "tencent/Hunyuan3D-2.1"),
    ("3D", "VAST-AI/UniRig"),
    # TTS / Voice Acting
    ("Audio", "fishaudio/drama-3"),
    ("Audio", "IndexTeam/IndexTTS-2.5"),
    ("Audio", "FunAudioLLM/Fun-CosyVoice3-0.5B-2512"),
    ("Audio", "ResembleAI/chatterbox"),
    ("Audio", "k2-fsa/OmniVoice"),
    ("Audio", "hexgrad/Kokoro-82M"),
    # SFX / Foley & Music
    ("Audio", "hkchengrex/MMAudio"),
    ("Audio", "stabilityai/stable-audio-3-small-sfx"),
    ("Audio", "tencent/HunyuanVideo-Foley"),
    ("Audio", "ACE-Music/Ace-Step1.5"),
    ("Audio", "m-a-p/YuE2-3B"),
]


def inspect_model(item):
    cat, mid = item
    url = f"https://huggingface.co/api/models/{mid}"
    entry = {"category": cat, "id": mid, "ok": False}
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=15) as resp:
            d = json.loads(resp.read().decode("utf-8"))
        card = d.get("cardData") or {}
        tags = d.get("tags") or []
        entry.update({
            "ok": True,
            "pipeline_tag": d.get("pipeline_tag"),
            "downloads": d.get("downloads"),
            "likes": d.get("likes"),
            "gated": d.get("gated"),
            "lastModified": d.get("lastModified"),
            "license": card.get("license"),
            "license_name": card.get("license_name"),
            "license_link": card.get("license_link"),
            "license_tags": [t for t in tags if t.startswith("license:")],
            "languages": card.get("language"),
            "library_name": d.get("library_name"),
            "base_model": card.get("base_model"),
        })
        # Also fetch first 2000 chars of README.md to verify license/VRAM notes
        try:
            rurl = f"https://huggingface.co/{mid}/raw/main/README.md"
            rreq = urllib.request.Request(rurl, headers=HEADERS)
            with urllib.request.urlopen(rreq, timeout=10) as rresp:
                entry["readme_head"] = rresp.read(2500).decode("utf-8", errors="ignore")
        except Exception:
            pass
    except Exception as e:
        entry["error"] = str(e)
    return entry


def main():
    t0 = time.time()
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        results = list(ex.map(inspect_model, MODELS))
    OUT_PATH.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Audited {len(results)} HF models in {time.time()-t0:.1f}s -> {OUT_PATH}\n")
    for r in results:
        if not r["ok"]:
            print(f"  [{r['category']:5s}] {r['id']:42s} | ERR {r.get('error')}")
            continue
        lic = r.get("license") or ",".join(r.get("license_tags") or []) or "?"
        if r.get("license_name"):
            lic = f"{lic} ({r['license_name']})"
        print(f"  [{r['category']:5s}] {r['id']:42s} | D={str(r.get('downloads')):9s} | L={str(r.get('likes')):5s} | gated={str(r.get('gated')):5s} | lic={lic}")


if __name__ == "__main__":
    main()
