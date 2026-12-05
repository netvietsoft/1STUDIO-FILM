import json
from pathlib import Path

ROOT = Path(r"E:\1studio\PROJECTS\yt-ai-filmmaking-distill")
MANIFEST_PATH = ROOT / "manifest.json"
SUBS_DIR = ROOT / "subtitles"
SCENES_DIR = ROOT / "scenes"
ANALYSIS_DIR = ROOT / "analysis"


def fmt_mmss(sec: float) -> str:
    m = int(sec // 60)
    s = sec % 60
    return f"{m:02d}:{s:05.2f}"


def main():
    ANALYSIS_DIR.mkdir(parents=True, exist_ok=True)
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))

    # Group digest by channel for super-fast reading & synthesis
    by_ch = {}
    for v in manifest["videos"]:
        if v.get("status") != "downloaded":
            continue
        stem = v["stem"]
        sub_json = SUBS_DIR / f"{stem}.json"
        sub_srt = SUBS_DIR / f"{stem}.srt"
        sub_txt = SUBS_DIR / f"{stem}.txt"
        sc_json = SCENES_DIR / stem / "scenes.json"

        sub_data = json.loads(sub_json.read_text(encoding="utf-8")) if sub_json.exists() else {}
        sc_data = json.loads(sc_json.read_text(encoding="utf-8")) if sc_json.exists() else {}

        if sub_srt.exists():
            v["subtitle_srt"] = str(sub_srt)
            v["subtitle_txt"] = str(sub_txt)
            v["subtitle_json"] = str(sub_json)
            v["segment_count"] = sub_data.get("segment_count", 0)

        dur = float(v.get("duration_sec") or 0)
        scenes = sc_data.get("scenes") or []
        segs = sub_data.get("segments") or []

        lines = [
            f"# Phân Tích Video #{v['index']:02d} — @{v['channel']} — {v['title']}",
            "",
            f"- **URL:** {v['url']}",
            f"- **Chế độ:** `{'Full MP4 + 24fps + Scenes + Audio + Sub' if v.get('flagship') else 'Audio + Whisper Sub'}`",
            f"- **Thời lượng:** `{fmt_mmss(dur)}` (`{dur:.0f}s`)",
            f"- **Frames @ 24fps:** `{v.get('frames_24fps_count', 0):,}` | **Scenes:** `{len(scenes)}` | **Sub segments:** `{len(segs)}`",
            "",
        ]
        if scenes:
            lines.extend([
                "## Storyboard Cảnh Ảnh Khớp Phụ Đề",
                "",
                "| Cảnh | Thời điểm | Frame 24fps | File Ảnh | Tóm tắt lời thoại trong cảnh |",
                "| :---: | :---: | :---: | :--- | :--- |",
            ])
            for idx, sc in enumerate(scenes):
                t0 = float(sc["timestamp_sec"])
                t1 = float(scenes[idx + 1]["timestamp_sec"]) if idx + 1 < len(scenes) else dur + 1.0
                matched = [s["text"] for s in segs if t0 - 0.5 <= s["start"] < t1]
                snippet = " ".join(matched).replace("|", "\\|").strip()
                if len(snippet) > 320:
                    snippet = snippet[:317] + "..."
                lines.append(
                    f"| #{sc['scene_index']:02d} | `{fmt_mmss(t0)}` | `#{sc['frame_24fps_index']}` | `scenes/{stem}/{Path(sc['image_path']).name}` | {snippet or '*(Visual demo)*'} |"
                )
            lines.append("")

        lines.extend([
            "## Toàn Văn Transcript (Whisper)",
            "",
            sub_data.get("full_text") or "(Chưa có transcript)",
            "",
        ])
        out_md = ANALYSIS_DIR / f"{stem}_analysis.md"
        out_md.write_text("\n".join(lines), encoding="utf-8")
        v["analysis_md"] = str(out_md)
        by_ch.setdefault(v["channel"], []).append((v, sub_data.get("full_text") or ""))

    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    # Write 1 clean digest file per channel so we can read every channel's full spoken knowledge cleanly
    for ch, items in by_ch.items():
        ch_lines = [f"# CHANNEL DIGEST: @{ch}", ""]
        for v, txt in items:
            ch_lines.extend([
                f"## #{v['index']:02d} [{v['id']}] {v['title']} ({fmt_mmss(v.get('duration_sec', 0))})",
                f"- URL: {v['url']} | Mode: {v['mode']} | Frames24: {v.get('frames_24fps_count', 0):,}",
                "",
                txt,
                "",
                "---",
                "",
            ])
        (ANALYSIS_DIR / f"_DIGEST_{ch}.md").write_text("\n".join(ch_lines), encoding="utf-8")

    print(f"Built {len(manifest['videos'])} video analyses + {len(by_ch)} channel digests in {ANALYSIS_DIR}")


if __name__ == "__main__":
    main()
