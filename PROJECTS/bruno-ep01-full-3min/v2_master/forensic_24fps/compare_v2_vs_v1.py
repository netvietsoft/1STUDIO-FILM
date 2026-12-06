#!/usr/bin/env python3
"""
1STUDIO 24fps Forensic Head-to-Head Audit — V3.1 Unified Detector Wrapper
Tasks: U11, F10, QA-13

Fixes F10:
  - ZERO hardcoded drive paths (resolved dynamically via Path(__file__), env vars, or CLI flags)
  - ZERO hardcoded baseline jump-cut counts (read dynamically or flagged INCOMPARABLE_CONFIG)
  - Delegates telemetry & comparison to unified TOOLS/film-core/quality/checks/technical.py
    using identical 320x180 resize, MAD threshold, ratio, and boundary margin from pilot-1080p-v1.json
  - Binds master_sha256, detector_version, and policy_hash to every output report
  - Explicitly marks comparison as comparable=False (INCOMPARABLE_CONFIG) whenever baseline
    telemetry was produced with a different detector_version or policy_hash!
"""
import argparse
import json
import os
import shutil
import sys
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
V2_DIR = SCRIPT_DIR.parent
ROOT_PROJ = V2_DIR.parent
STUDIO_ROOT = ROOT_PROJ.parent.parent
QUALITY_CHECKS_DIR = STUDIO_ROOT / "TOOLS" / "film-core" / "quality" / "checks"
DEFAULT_POLICY = STUDIO_ROOT / "TOOLS" / "film-core" / "quality" / "policies" / "pilot-1080p-v1.json"

if str(QUALITY_CHECKS_DIR) not in sys.path:
    sys.path.insert(0, str(QUALITY_CHECKS_DIR))

import technical as unified_tech  # noqa: E402


def resolve_bin(cli_val, env_key, fallback):
    if cli_val:
        return cli_val
    if os.environ.get(env_key):
        return os.environ[env_key]
    return shutil.which(fallback) or fallback


def extract_v1_dynamic_counts(v1_telem):
    """Read V1 jump-cut counts dynamically from telemetry JSON without hardcoding 4."""
    if not isinstance(v1_telem, dict):
        return None
    if "telemetry" in v1_telem and isinstance(v1_telem["telemetry"], dict):
        return v1_telem["telemetry"].get("internal_jump_cut_count")
    anomalies = v1_telem.get("intraShotAnomalies")
    if isinstance(anomalies, list):
        shots_with_spike = {
            a.get("shot") for a in anomalies
            if isinstance(a, dict) and a.get("type") == "INTRA_SHOT_MAD_SPIKE"
        }
        return len(shots_with_spike)
    return None


def main():
    parser = argparse.ArgumentParser(description="1STUDIO V3.1 Forensic V2 vs V1 Comparator (Unified Detector)")
    parser.add_argument("--v2-master", default=str(V2_DIR / "output" / "BRUNO_AND_THE_PIPS_EP01_V2_3MIN_1080p.mp4"))
    parser.add_argument("--v1-master", default=str(ROOT_PROJ / "output" / "BRUNO_AND_THE_PIPS_EP01_FULL_3MIN_1080p.mp4"))
    parser.add_argument("--v1-telemetry", default=str(ROOT_PROJ / "forensic_audit_24fps" / "forensic_24fps_telemetry.json"))
    parser.add_argument("--edl", default=None, help="Optional compiled V2 EDL JSON path")
    parser.add_argument("--policy", default=str(DEFAULT_POLICY))
    parser.add_argument("--ffmpeg", default=None)
    parser.add_argument("--ffprobe", default=None)
    parser.add_argument("--out", default=str(SCRIPT_DIR / "v2_vs_v1_metrics.v31.json"))
    args = parser.parse_args()

    if not os.path.exists(args.policy):
        out = {
            "verdict": "BLOCKED",
            "exit_code": unified_tech.EXIT_CODES["BLOCKED"],
            "code": "POLICY_NOT_FOUND",
            "policy": args.policy,
        }
        print(json.dumps(out, indent=2, ensure_ascii=False))
        sys.exit(unified_tech.EXIT_CODES["BLOCKED"])

    with open(args.policy, "r", encoding="utf-8-sig") as f:
        policy = json.load(f)
    policy_hash = unified_tech.sha256_canonical(policy)

    edl = None
    if args.edl and os.path.exists(args.edl):
        with open(args.edl, "r", encoding="utf-8-sig") as f:
            edl = json.load(f)

    ffmpeg_bin = resolve_bin(args.ffmpeg, "FFMPEG_PATH", "ffmpeg")
    ffprobe_bin = resolve_bin(args.ffprobe, "FFPROBE_PATH", "ffprobe")

    v2_report = unified_tech.analyze_master(
        args.v2_master,
        policy,
        policy_hash,
        edl=edl,
        ffmpeg_bin=ffmpeg_bin,
        ffprobe_bin=ffprobe_bin,
        runtime_mode="legacy_review",
    )

    # Prefer apples-to-apples re-analysis of V1 master with identical detector & policy if V1 master bytes exist
    if args.v1_master and os.path.exists(args.v1_master):
        v1_report = unified_tech.analyze_master(
            args.v1_master,
            policy,
            policy_hash,
            edl=None,
            ffmpeg_bin=ffmpeg_bin,
            ffprobe_bin=ffprobe_bin,
            runtime_mode="legacy_review",
        )
        comparison = unified_tech.compare_reports(v2_report, v1_report)
        baseline_source = "unified_reanalysis_of_v1_master"
    elif args.v1_telemetry and os.path.exists(args.v1_telemetry):
        with open(args.v1_telemetry, "r", encoding="utf-8-sig") as f:
            v1_telem = json.load(f)
        # Legacy telemetry lacks matching detector_version/policy_hash -> compare_reports marks INCOMPARABLE_CONFIG!
        comparison = unified_tech.compare_reports(v2_report, v1_telem)
        comparison["legacy_v1_dynamic_jump_cuts_observed"] = extract_v1_dynamic_counts(v1_telem)
        baseline_source = "legacy_v1_telemetry_json"
    else:
        comparison = {
            "comparable": False,
            "reason": "BASELINE_MISSING",
            "deltas": None,
        }
        baseline_source = "none"

    output_doc = {
        "schema_version": "1.0.0",
        "detector_version": unified_tech.DETECTOR_VERSION,
        "policy_version": policy.get("policy_version", "unknown"),
        "policy_hash": policy_hash,
        "master_sha256": v2_report.get("master_sha256"),
        "baseline_source": baseline_source,
        "v2_report": v2_report,
        "comparison": comparison,
        "verdict": v2_report.get("verdict", "BLOCKED"),
        "exit_code": v2_report.get("exit_code", unified_tech.EXIT_CODES["BLOCKED"]),
    }

    if args.out:
        os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
        with open(args.out, "w", encoding="utf-8") as f:
            json.dump(output_doc, f, indent=2, ensure_ascii=False)

    print(json.dumps(output_doc, indent=2, ensure_ascii=False))
    sys.exit(int(output_doc["exit_code"]))


if __name__ == "__main__":
    main()
