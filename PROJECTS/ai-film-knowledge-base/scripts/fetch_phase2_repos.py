import concurrent.futures
import json
import os
import socket
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path

_orig_getaddrinfo = socket.getaddrinfo
def _ipv4_getaddrinfo(host, port, family=0, type=0, proto=0, flags=0):
    return _orig_getaddrinfo(host, port, socket.AF_INET, type, proto, flags)
socket.getaddrinfo = _ipv4_getaddrinfo

BASE_DIR = Path(r"E:\1studio\PROJECTS\ai-film-knowledge-base\repos_ecosystem_phase2")
META_DIR = BASE_DIR / "_meta"
META_DIR.mkdir(parents=True, exist_ok=True)

# (group, repo, fallback_repo_or_None, use_github_api)
REPOS = [
    # E1: Audio / Voice Acting / Lip-Sync / Foley / Music Local
    ("E1", "index-tts/index-tts", None, True),
    ("E1", "fishaudio/fish-speech", None, True),
    ("E1", "resemble-ai/chatterbox", None, True),
    ("E1", "MeiGen-AI/InfiniteTalk", None, True),
    ("E1", "hkchengrex/MMAudio", None, True),
    ("E1", "ace-step/ACE-Step-1.5", "ace-step/ACE-Step", True),
    ("E1", "QwenAudio/CosyVoice", "FunAudioLLM/CosyVoice", False),
    ("E1", "Tencent-Hunyuan/HunyuanVideo-Foley", None, False),
    # E2: 2D Animation / 3D Asset & Auto-Rig / Video-to-BVH / Blender & NLE MCP
    ("E2", "KlingAIResearch/LivePortrait", "KwaiVGI/LivePortrait", True),
    ("E2", "ToonCrafter/ToonCrafter", None, True),
    ("E2", "microsoft/TRELLIS.2", "microsoft/TRELLIS", True),
    ("E2", "VAST-AI-Research/UniRig", None, True),
    ("E2", "zju3dv/GVHMR", None, True),
    ("E2", "ahujasid/blender-mcp", None, True),
    ("E2", "samuelgursky/davinci-resolve-mcp", None, True),
    ("E2", "sun-guannan/VectCutAPI", None, False),
    # E3: VFX Post-Production (Matting, Relighting, Inpainting, 4K Upscale, ComfyUI Core)
    ("E3", "pq-yang/MatAnyone", None, True),
    ("E3", "lllyasviel/IC-Light", None, True),
    ("E3", "lixiaowen-xw/DiffuEraser", None, True),
    ("E3", "ByteDance-Seed/SeedVR", None, True),
    ("E3", "OpenImagingLab/FlashVSR", None, True),
    ("E3", "Kosinkadink/ComfyUI-VideoHelperSuite", None, True),
    ("E3", "kijai/ComfyUI-KJNodes", None, False),
    # E4: Video/Image Foundation 2026, Low-VRAM Studio, Consistency, Acceleration & Drama
    ("E4", "deepbeepmeep/Wan2GP", None, True),
    ("E4", "Lightricks/LTX-2", None, True),
    ("E4", "ali-vilab/VACE", None, True),
    ("E4", "SkyworkAI/SkyReels-V3", "SkyworkAI/SkyReels-V2", True),
    ("E4", "ByteDance/InfiniteYou", None, True),
    ("E4", "ModelTC/LightX2V", None, True),
    ("E4", "NVIDIA/cosmos-framework", "NVIDIA/Cosmos", False),
    ("E4", "chatfire-AI/huobao-drama", None, False),
]

HEADERS = {
    "User-Agent": "1Studio-Research-Bot/1.0",
    "Accept": "application/vnd.github+json",
}
gh_token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
if gh_token:
    HEADERS["Authorization"] = f"Bearer {gh_token}"


def _api_get(full_name: str):
    url = f"https://api.github.com/repos/{full_name}"
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_meta(item):
    group, repo, fallback, use_api = item
    entry = {
        "group": group,
        "requested": repo,
        "fallback": fallback,
        "resolved": repo,
        "slug": repo.replace("/", "__"),
        "url": f"https://github.com/{repo}",
        "api_ok": False,
    }
    if not use_api:
        entry["api_skipped"] = True
        return entry

    for cand in [c for c in (repo, fallback) if c]:
        try:
            data = _api_get(cand)
            entry.update({
                "api_ok": True,
                "resolved": data.get("full_name") or cand,
                "slug": (data.get("full_name") or cand).replace("/", "__"),
                "html_url": data.get("html_url"),
                "description": data.get("description"),
                "stars": data.get("stargazers_count"),
                "forks": data.get("forks_count"),
                "language": data.get("language"),
                "license": (data.get("license") or {}).get("spdx_id") if data.get("license") else None,
                "size_kb": data.get("size"),
                "default_branch": data.get("default_branch"),
                "pushed_at": data.get("pushed_at"),
                "archived": data.get("archived"),
            })
            return entry
        except urllib.error.HTTPError as e:
            entry["api_error"] = f"{cand}: HTTP {e.code}"
            if e.code == 403:
                return entry
        except Exception as e:
            entry["api_error"] = f"{cand}: {e}"
    return entry


def clone_blobless(meta: dict):
    candidates = [meta["resolved"]]
    if meta.get("fallback") and meta["fallback"] not in candidates and not meta.get("api_ok"):
        candidates.append(meta["fallback"])

    env = os.environ.copy()
    env["GIT_TERMINAL_PROMPT"] = "0"

    for cand in candidates:
        slug = cand.replace("/", "__")
        target = BASE_DIR / slug
        clone_url = f"https://github.com/{cand}.git"
        if target.exists() and (target / ".git").exists():
            meta["resolved"] = cand
            meta["slug"] = slug
            meta["clone_status"] = "already_exists"
            return meta
        try:
            cmd = [
                "git", "clone", "--depth", "1", "--filter=blob:none",
                "--no-checkout", clone_url, str(target)
            ]
            r = subprocess.run(cmd, capture_output=True, text=True, timeout=90, env=env)
            if r.returncode != 0:
                meta["clone_error"] = (r.stderr or r.stdout)[-300:]
                continue
            ls = subprocess.run(
                ["git", "-C", str(target), "ls-tree", "-r", "--name-only", "HEAD"],
                capture_output=True, text=True, timeout=60, env=env
            )
            all_files = [f for f in ls.stdout.splitlines() if f.strip()]
            (target / "_ALL_FILES_INDEX.txt").write_text("\n".join(all_files), encoding="utf-8")
            # Get last commit date & hash directly from git log (works even when GitHub API skipped!)
            gl = subprocess.run(
                ["git", "-C", str(target), "log", "-1", "--format=%h|%cI"],
                capture_output=True, text=True, timeout=20, env=env
            )
            if gl.returncode == 0 and "|" in gl.stdout:
                h, dt = gl.stdout.strip().split("|", 1)
                meta["head_commit"] = h
                meta["head_date"] = dt
            meta["resolved"] = cand
            meta["slug"] = slug
            meta["total_file_count"] = len(all_files)
            meta["clone_status"] = f"blobless_ok ({len(all_files)} files)"
            meta.pop("clone_error", None)
            return meta
        except Exception as e:
            meta["clone_error"] = str(e)
    meta["clone_status"] = "failed"
    return meta


def main():
    t0 = time.time()
    print(f"Processing {len(REPOS)} Phase-2 ecosystem repos...")
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        metas = list(ex.map(fetch_meta, REPOS))

    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        results = list(ex.map(clone_blobless, metas))

    out = META_DIR / "repos_phase2_metadata.json"
    out.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    ok = sum(1 for r in results if "ok" in r.get("clone_status", "") or r.get("clone_status") == "already_exists")
    print(f"\nDone in {time.time()-t0:.1f}s: {ok}/{len(results)} cloned cleanly.")
    for r in results:
        stars = r.get("stars") if r.get("stars") is not None else "n/a"
        lic = r.get("license") or "?"
        dt = (r.get("head_date") or r.get("pushed_at") or "")[:10]
        print(f"  [{r['group']}] {r['resolved']:40s} | stars={str(stars):6s} | lic={lic:11s} | {dt} | {r.get('clone_status')}")


if __name__ == "__main__":
    main()
