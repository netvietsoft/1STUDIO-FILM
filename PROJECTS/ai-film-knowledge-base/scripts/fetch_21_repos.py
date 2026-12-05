import concurrent.futures
import json
import os
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path

BASE_DIR = Path(r"E:\1studio\PROJECTS\ai-film-knowledge-base\repos_ecosystem")
META_DIR = BASE_DIR / "_meta"
META_DIR.mkdir(parents=True, exist_ok=True)

REPOS = [
    # Group A1: Studio / Agentic Filmmaking & Code Motion
    ("A1", "openfilm/openfilm"),
    ("A1", "OpenMontageInc/OpenMontage"),
    ("A1", "Vincentwei1021/video-shotcraft"),
    ("A1", "heygen-com/hyperframes"),
    # Group A2: Full-Stack Web Flow / Anime / Commercial Video Apps
    ("A2", "waooAI/waoowaoo"),
    ("A2", "HBAI-Ltd/Toonflow-app"),
    ("A2", "HKUDS/ViMax"),
    ("A2", "ATH-MaaS/Pixelle-Video"),
    ("A2", "harry0703/MoneyPrinterTurbo"),
    # Group B: Core Video Models & Desktop/Local Runtimes
    ("B", "comfyanonymous/ComfyUI"),
    ("B", "Wan-Video/Wan2.2"),
    ("B", "Lightricks/LTX-Desktop"),
    ("B", "Tencent-Hunyuan/HunyuanVideo"),
    ("B", "lllyasviel/FramePack"),
    # Group C: ComfyUI Production Ecosystem, Consistency, Training & Lip-Sync
    ("C", "kijai/ComfyUI-WanVideoWrapper"),
    ("C", "cubiq/ComfyUI_IPAdapter_plus"),
    ("C", "XLabs-AI/x-flux-comfyui"),
    ("C", "ostris/ai-toolkit"),
    ("C", "Gourieff/ComfyUI-ReActor"),
    ("C", "ltdrdata/ComfyUI-Impact-Pack"),
    ("C", "bytedance/LatentSync"),
]

HEADERS = {
    "User-Agent": "1Studio-Research-Bot/1.0",
    "Accept": "application/vnd.github+json",
}
gh_token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
if gh_token:
    HEADERS["Authorization"] = f"Bearer {gh_token}"


def fetch_github_meta(group: str, full_name: str) -> dict:
    url = f"https://api.github.com/repos/{full_name}"
    req = urllib.request.Request(url, headers=HEADERS)
    entry = {
        "group": group,
        "requested": full_name,
        "slug": full_name.replace("/", "__"),
        "url": f"https://github.com/{full_name}",
        "api_ok": False,
    }
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            entry.update({
                "api_ok": True,
                "full_name": data.get("full_name"),
                "html_url": data.get("html_url"),
                "homepage": data.get("homepage"),
                "description": data.get("description"),
                "stars": data.get("stargazers_count"),
                "forks": data.get("forks_count"),
                "open_issues": data.get("open_issues_count"),
                "language": data.get("language"),
                "topics": data.get("topics", []),
                "license": (data.get("license") or {}).get("spdx_id") if data.get("license") else None,
                "size_kb": data.get("size"),
                "default_branch": data.get("default_branch"),
                "created_at": data.get("created_at"),
                "pushed_at": data.get("pushed_at"),
                "updated_at": data.get("updated_at"),
                "archived": data.get("archived"),
                "is_fork": data.get("fork"),
            })
    except urllib.error.HTTPError as e:
        entry["api_error"] = f"HTTP {e.code}: {e.reason}"
        try:
            body = e.read().decode("utf-8", errors="ignore")[:300]
            entry["api_error_body"] = body
        except Exception:
            pass
    except Exception as e:
        entry["api_error"] = str(e)
    return entry


def clone_repo(meta: dict) -> dict:
    slug = meta["slug"]
    target = BASE_DIR / slug
    clone_url = (meta.get("html_url") or meta["url"]) + ".git"
    size_kb = meta.get("size_kb") or 0

    if target.exists() and (target / ".git").exists():
        meta["clone_status"] = "already_exists"
        return meta

    env = os.environ.copy()
    env["GIT_TERMINAL_PROMPT"] = "0"

    try:
        # For large repos (>35 MB), do blobless shallow clone + selective text/code checkout
        if size_kb > 35000 or not meta.get("api_ok"):
            cmd = [
                "git", "clone", "--depth", "1", "--filter=blob:none",
                "--no-checkout", clone_url, str(target)
            ]
            r = subprocess.run(cmd, capture_output=True, text=True, timeout=120, env=env)
            if r.returncode != 0:
                meta["clone_status"] = "failed"
                meta["clone_error"] = (r.stderr or r.stdout)[-500:]
                return meta

            # List files in HEAD and checkout only code/docs/config (< skip heavy media)
            ls = subprocess.run(
                ["git", "-C", str(target), "ls-tree", "-r", "--name-only", "HEAD"],
                capture_output=True, text=True, timeout=60, env=env
            )
            all_files = [f for f in ls.stdout.splitlines() if f.strip()]
            (target / "_ALL_FILES_INDEX.txt").write_text("\n".join(all_files), encoding="utf-8")

            media_exts = {
                ".png", ".jpg", ".jpeg", ".gif", ".webp", ".mp4", ".mov", ".webm",
                ".avi", ".mkv", ".wav", ".mp3", ".flac", ".ogg", ".pt", ".pth",
                ".safetensors", ".ckpt", ".onnx", ".bin", ".zip", ".tar", ".gz",
                ".pdf", ".psd", ".blend", ".fbx", ".glb", ".gltf", ".ico", ".ttf",
                ".otf", ".woff", ".woff2", ".exe", ".dll", ".so", ".dylib", ".dmg",
                ".bmp", ".tiff", ".tif", ".svg"
            }
            keep_files = []
            for f in all_files:
                ext = Path(f).suffix.lower()
                # Skip huge docs/media/assets folders when massive
                if ext in media_exts:
                    continue
                if "/node_modules/" in f or f.startswith("node_modules/"):
                    continue
                keep_files.append(f)

            # Use sparse-checkout in non-cone mode or git checkout in batches
            # Writing sparse-checkout pattern list with leading / is clean and fast
            if keep_files:
                subprocess.run(
                    ["git", "-C", str(target), "sparse-checkout", "init", "--no-cone"],
                    capture_output=True, text=True, timeout=30, env=env
                )
                # Cap to 1500 files if ultra huge, prioritizing root/docs/src/prompts/skills
                if len(keep_files) > 1500:
                    priority = [
                        f for f in keep_files
                        if f.count("/") <= 2 or any(k in f.lower() for k in [
                            "readme", "skill", "prompt", "agent", "workflow", "pipeline",
                            "package.json", "pyproject", "requirements", "docker", "config", "arch"
                        ])
                    ]
                    keep_files = priority[:1500]
                patterns = "\n".join("/" + f.replace("[", r"\[").replace("]", r"\]") for f in keep_files) + "\n"
                sp_proc = subprocess.run(
                    ["git", "-C", str(target), "sparse-checkout", "set", "--stdin"],
                    input=patterns, capture_output=True, text=True, timeout=180, env=env
                )
                if sp_proc.returncode != 0:
                    # fallback: checkout top-level README & manifests
                    top = [f for f in keep_files if "/" not in f][:50]
                    subprocess.run(
                        ["git", "-C", str(target), "checkout", "HEAD", "--"] + top,
                        capture_output=True, text=True, timeout=60, env=env
                    )
                    meta["clone_status"] = "partial_fallback"
                else:
                    meta["clone_status"] = f"sparse_ok ({len(keep_files)}/{len(all_files)} files)"
            else:
                meta["clone_status"] = "empty_tree"
            meta["total_file_count"] = len(all_files)
        else:
            cmd = ["git", "clone", "--depth", "1", clone_url, str(target)]
            r = subprocess.run(cmd, capture_output=True, text=True, timeout=120, env=env)
            if r.returncode != 0:
                meta["clone_status"] = "failed"
                meta["clone_error"] = (r.stderr or r.stdout)[-500:]
                return meta
            ls = subprocess.run(
                ["git", "-C", str(target), "ls-tree", "-r", "--name-only", "HEAD"],
                capture_output=True, text=True, timeout=60, env=env
            )
            all_files = [f for f in ls.stdout.splitlines() if f.strip()]
            (target / "_ALL_FILES_INDEX.txt").write_text("\n".join(all_files), encoding="utf-8")
            meta["total_file_count"] = len(all_files)
            meta["clone_status"] = f"full_shallow_ok ({len(all_files)} files)"
    except subprocess.TimeoutExpired:
        meta["clone_status"] = "timeout"
    except Exception as e:
        meta["clone_status"] = "error"
        meta["clone_error"] = str(e)
    return meta


def main():
    t0 = time.time()
    print(f"Fetching GitHub API metadata for {len(REPOS)} repos...")
    metas = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        futs = [ex.submit(fetch_github_meta, g, r) for g, r in REPOS]
        for f in futs:
            metas.append(f.result())

    # Preserve input order
    order = {r: i for i, (_, r) in enumerate(REPOS)}
    metas.sort(key=lambda m: order[m["requested"]])

    for m in metas:
        status = f"OK stars={m.get('stars')} size={m.get('size_kb')}KB lang={m.get('language')} lic={m.get('license')}" if m["api_ok"] else f"ERR {m.get('api_error')}"
        print(f"  [{m['group']}] {m['requested']:38s} -> {status}")

    print("\nCloning repositories smartly...")
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:
        futs = [ex.submit(clone_repo, m) for m in metas]
        results = [f.result() for f in futs]

    results.sort(key=lambda m: order[m["requested"]])
    out_path = META_DIR / "repos_metadata.json"
    out_path.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")

    print(f"\nDone in {time.time() - t0:.1f}s. Summary:")
    for m in results:
        print(f"  [{m['group']}] {m['requested']:38s} | {m.get('clone_status')} | err={m.get('clone_error', '')[:80]}")


if __name__ == "__main__":
    main()
