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
    ("D", "poptechstudio/ai-cinema-studio-engine"),
    ("D", "sirioberati/ai-filmmaking-camera-control-seedance-2-5"),
    ("D", "wassermanproductions/motion-previs-studio"),
    ("D", "nvidia-cosmos/cosmos-predict2.5"),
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
            ls = subprocess.run(
                ["git", "-C", str(target), "ls-tree", "-r", "--name-only", "HEAD"],
                capture_output=True, text=True, timeout=60, env=env
            )
            all_files = [f for f in ls.stdout.splitlines() if f.strip()]
            (target / "_ALL_FILES_INDEX.txt").write_text("\n".join(all_files), encoding="utf-8")
            meta["total_file_count"] = len(all_files)
            meta["clone_status"] = f"blobless_ok ({len(all_files)} files)"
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
    except Exception as e:
        meta["clone_status"] = "error"
        meta["clone_error"] = str(e)
    return meta


def main():
    t0 = time.time()
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        metas = list(ex.map(lambda x: fetch_github_meta(*x), REPOS))
    for m in metas:
        print(f"  {m['requested']:55s} | stars={m.get('stars')} | size={m.get('size_kb')}KB | lang={m.get('language')} | lic={m.get('license')} | pushed={m.get('pushed_at')}")
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        results = list(ex.map(clone_repo, metas))
    (META_DIR / "repos_batch2_metadata.json").write_text(
        json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(f"\nDone in {time.time() - t0:.1f}s:")
    for m in results:
        print(f"  {m['requested']:55s} | {m.get('clone_status')} | {m.get('description')}")


if __name__ == "__main__":
    main()
