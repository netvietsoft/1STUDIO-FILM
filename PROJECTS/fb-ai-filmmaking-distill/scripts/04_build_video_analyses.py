import json
from pathlib import Path

ROOT = Path(r"E:\1studio\PROJECTS\fb-ai-filmmaking-distill")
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

    merged_lines = [
        "# TỔNG HỢP TRANSCRIPT & PHÂN CẢNH 17 VIDEO LÀM PHIM AI",
        "",
        f"- **Nguồn:** {manifest.get('page_name')} ({manifest.get('resolved_page')})",
        f"- **Link gốc:** {manifest.get('source_share_url')}",
        "",
    ]

    for v in manifest["videos"]:
        if v.get("status") != "downloaded":
            continue
        stem = Path(v["video_path"]).stem
        sub_json_path = SUBS_DIR / f"{stem}.json"
        sub_srt_path = SUBS_DIR / f"{stem}.srt"
        sub_vtt_path = SUBS_DIR / f"{stem}.vtt"
        sub_txt_path = SUBS_DIR / f"{stem}.txt"
        scene_json_path = SCENES_DIR / stem / "scenes.json"

        sub_data = json.loads(sub_json_path.read_text(encoding="utf-8")) if sub_json_path.exists() else {}
        scene_data = json.loads(scene_json_path.read_text(encoding="utf-8")) if scene_json_path.exists() else {}

        if sub_srt_path.exists():
            v["subtitle_srt"] = str(sub_srt_path)
            v["subtitle_vtt"] = str(sub_vtt_path)
            v["subtitle_txt"] = str(sub_txt_path)
            v["subtitle_json"] = str(sub_json_path)
            v["detected_language"] = sub_data.get("language")
            v["segment_count"] = sub_data.get("segment_count", 0)

        segments = sub_data.get("segments") or []
        scenes = scene_data.get("scenes") or []
        duration = float(v.get("duration") or 0)

        # Map subtitle segments into each scene's time window
        lines = [
            f"# Phân Tích Video #{v['index']:02d} — {stem}",
            "",
            f"- **URL:** {v['url']}",
            f"- **Tiêu đề gốc:** {v.get('title', '')}",
            f"- **Thời lượng:** {duration:.1f}s ({fmt_mmss(duration)}) | **Độ phân giải:** {v.get('width')}×{v.get('height')}",
            f"- **Số ảnh băm 24 fps:** `{v.get('frames_24fps_count', 0):,}` ảnh (`frames_24fps/{stem}/`)",
            f"- **Số cảnh ảnh phân tách:** `{len(scenes)}` cảnh (`scenes/{stem}/`)",
            f"- **Ngôn ngữ nhận diện (Whisper):** `{sub_data.get('language', 'n/a')}` (`{sub_data.get('segment_count', 0)}` câu sub)",
            f"- **Audio:** `audio/{stem}.mp3` | **Phụ đề:** `subtitles/{stem}.srt`",
            "",
            "## 1. Mô Tả Gốc Trên Facebook",
            "",
            v.get("description") or "(Không có mô tả)",
            "",
            "## 2. Storyboard Phân Cảnh Khớp Timestamp + Phụ Đề",
            "",
            "| Cảnh | Thời điểm | Frame (24fps) | File Ảnh Cảnh | Lời Thoại / Phụ Đề Trong Phân Cảnh |",
            "| :---: | :---: | :---: | :--- | :--- |",
        ]

        for idx, sc in enumerate(scenes):
            t_start = float(sc["timestamp_sec"])
            t_end = float(scenes[idx + 1]["timestamp_sec"]) if idx + 1 < len(scenes) else duration + 1.0
            matched = [
                seg["text"]
                for seg in segments
                if (seg["start"] >= t_start - 0.5 and seg["start"] < t_end)
                or (idx == 0 and seg["end"] <= t_end)
            ]
            sub_snippet = " ".join(matched).replace("|", "\\|").strip() or "*(Không lời / nhạc nền / chuyển cảnh)*"
            img_name = Path(sc["image_path"]).name
            lines.append(
                f"| #{sc['scene_index']:02d} | `{fmt_mmss(t_start)}` | `#{sc['frame_24fps_index']}` | `scenes/{stem}/{img_name}` | {sub_snippet} |"
            )

        lines.extend([
            "",
            "## 3. Toàn Văn Transcript (Whisper)",
            "",
            sub_data.get("full_text") or "(Chưa có transcript)",
            "",
        ])

        out_md = ANALYSIS_DIR / f"{stem}_analysis.md"
        out_md.write_text("\n".join(lines), encoding="utf-8")
        v["analysis_md"] = str(out_md)

        # Append concise block to merged file
        merged_lines.extend([
            f"## Video #{v['index']:02d} — {stem} ({fmt_mmss(duration)}, lang={sub_data.get('language', 'n/a')})",
            f"**Title:** {v.get('title', '')}",
            f"**Frames@24fps:** {v.get('frames_24fps_count', 0):,} | **Scenes:** {len(scenes)}",
            "",
            "### Transcript:",
            sub_data.get("full_text") or "(No speech / BGM only)",
            "",
            "---",
            "",
        ])

    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    merged_path = ANALYSIS_DIR / "_ALL_TRANSCRIPTS_MERGED.md"
    merged_path.write_text("\n".join(merged_lines), encoding="utf-8")
    print(f"Generated 17 per-video analyses + {merged_path}")


if __name__ == "__main__":
    main()
