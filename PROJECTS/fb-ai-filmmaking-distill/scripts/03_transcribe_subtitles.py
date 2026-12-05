import json
import os
import sys
import time
from pathlib import Path
from faster_whisper import WhisperModel

ROOT = Path(r"E:\1studio\PROJECTS\fb-ai-filmmaking-distill")
MANIFEST_PATH = ROOT / "manifest.json"
SUBS_DIR = ROOT / "subtitles"
WHISPER_CACHE = Path(r"E:\ProgramFile\whisper-models")


def fmt_srt_time(sec: float) -> str:
    ms = int(round(sec * 1000))
    h = ms // 3_600_000
    m = (ms % 3_600_000) // 60_000
    s = (ms % 60_000) // 1000
    rem = ms % 1000
    return f"{h:02d}:{m:02d}:{s:02d},{rem:03d}"


def fmt_vtt_time(sec: float) -> str:
    return fmt_srt_time(sec).replace(",", ".")


def find_local_model_dir():
    # Prefer cached faster-whisper-small if snapshot exists, else faster-whisper-base
    for candidate in [
        WHISPER_CACHE / "hub" / "models--Systran--faster-whisper-small" / "snapshots",
        WHISPER_CACHE / "models--Systran--faster-whisper-small" / "snapshots",
        WHISPER_CACHE / "models--Systran--faster-whisper-base" / "snapshots",
        WHISPER_CACHE / "hub" / "models--Systran--faster-whisper-base" / "snapshots",
    ]:
        if candidate.exists():
            snaps = [p for p in candidate.iterdir() if p.is_dir() and (p / "model.bin").exists()]
            if snaps:
                return str(snaps[0])
    return "small"


def main():
    SUBS_DIR.mkdir(parents=True, exist_ok=True)
    os.environ["HF_HUB_CACHE"] = str(WHISPER_CACHE / "hub")

    shard_idx, shard_total = 0, 1
    if len(sys.argv) >= 3 and sys.argv[1] == "--shard":
        parts = sys.argv[2].split("/")
        shard_idx, shard_total = int(parts[0]), int(parts[1])

    model_ref = find_local_model_dir()
    threads = max(2, (os.cpu_count() or 8) // shard_total)
    print(f"[SHARD {shard_idx}/{shard_total}] Loading faster-whisper model: {model_ref} (CPU int8, threads={threads})...")
    model = WhisperModel(
        model_ref,
        device="cpu",
        compute_type="int8",
        cpu_threads=threads,
        download_root=str(WHISPER_CACHE),
    )

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    all_targets = [v for v in manifest["videos"] if v.get("status") == "downloaded" and v.get("audio_wav_16k")]
    targets = [v for i, v in enumerate(all_targets) if i % shard_total == shard_idx]

    for v in targets:
        wav_path = Path(v["audio_wav_16k"])
        if not wav_path.exists():
            continue
        stem = Path(v["video_path"]).stem
        srt_path = SUBS_DIR / f"{stem}.srt"
        vtt_path = SUBS_DIR / f"{stem}.vtt"
        txt_path = SUBS_DIR / f"{stem}.txt"
        json_path = SUBS_DIR / f"{stem}.json"

        if srt_path.exists() and json_path.exists() and srt_path.stat().st_size > 20:
            print(f"[CACHED SUB] {stem}")
            v["subtitle_srt"] = str(srt_path)
            v["subtitle_vtt"] = str(vtt_path)
            v["subtitle_txt"] = str(txt_path)
            v["subtitle_json"] = str(json_path)
            continue

        t0 = time.time()
        print(f"[WHISPER] Transcribing {stem} ({v.get('duration', 0):.1f}s)...")
        # Fast greedy beam=1 on CPU int8 (~3.5x faster, clean accuracy on voiceover)
        segments_iter, info = model.transcribe(
            str(wav_path),
            beam_size=1,
            best_of=1,
            vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 400},
            condition_on_previous_text=False,
        )
        segments = []
        for idx, seg in enumerate(segments_iter, start=1):
            text = (seg.text or "").strip()
            if not text:
                continue
            segments.append({
                "index": idx,
                "start": round(seg.start, 2),
                "end": round(seg.end, 2),
                "text": text,
            })

        # Write SRT
        srt_lines = []
        vtt_lines = ["WEBVTT", ""]
        txt_lines = [
            f"# Transcript: {stem}",
            f"# Title: {v.get('title', '')}",
            f"# Detected Language: {info.language} (prob={info.language_probability:.2f})",
            "",
        ]
        for i, seg in enumerate(segments, start=1):
            srt_lines.append(f"{i}\n{fmt_srt_time(seg['start'])} --> {fmt_srt_time(seg['end'])}\n{seg['text']}\n")
            vtt_lines.append(f"{fmt_vtt_time(seg['start'])} --> {fmt_vtt_time(seg['end'])}\n{seg['text']}\n")
            txt_lines.append(f"[{seg['start']:06.2f}s - {seg['end']:06.2f}s] {seg['text']}")

        srt_path.write_text("\n".join(srt_lines), encoding="utf-8")
        vtt_path.write_text("\n".join(vtt_lines), encoding="utf-8")
        txt_path.write_text("\n".join(txt_lines), encoding="utf-8")
        json_path.write_text(
            json.dumps(
                {
                    "video_id": v["id"],
                    "stem": stem,
                    "language": info.language,
                    "language_probability": round(float(info.language_probability), 4),
                    "segment_count": len(segments),
                    "full_text": " ".join(s["text"] for s in segments),
                    "segments": segments,
                },
                ensure_ascii=False,
                indent=2,
            ),
            encoding="utf-8",
        )

        v["subtitle_srt"] = str(srt_path)
        v["subtitle_vtt"] = str(vtt_path)
        v["subtitle_txt"] = str(txt_path)
        v["subtitle_json"] = str(json_path)
        v["detected_language"] = info.language
        v["segment_count"] = len(segments)
        elapsed = time.time() - t0
        print(f"[SUB OK] {stem}: lang={info.language} ({info.language_probability:.2f}) | {len(segments)} segs | {elapsed:.1f}s")

    if shard_total == 1:
        MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"\n[SHARD {shard_idx}/{shard_total}] SUBTITLES COMPLETE -> {SUBS_DIR}")


if __name__ == "__main__":
    main()
