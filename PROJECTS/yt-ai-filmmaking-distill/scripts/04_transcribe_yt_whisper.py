import json
import os
import subprocess
import sys
import time
from pathlib import Path
from faster_whisper import WhisperModel

ROOT = Path(r"E:\1studio\PROJECTS\yt-ai-filmmaking-distill")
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


def find_base_model():
    # English narration runs 5x faster & super accurately on faster-whisper-base CPU int8
    for candidate in [
        WHISPER_CACHE / "models--Systran--faster-whisper-base" / "snapshots",
        WHISPER_CACHE / "hub" / "models--Systran--faster-whisper-base" / "snapshots",
    ]:
        if candidate.exists():
            snaps = [p for p in candidate.iterdir() if p.is_dir() and (p / "model.bin").exists()]
            if snaps:
                return str(snaps[0])
    return "base"


def transcribe_chunked(model, wav_path: Path, duration: float):
    """Per ERR-20261204-027: chunk > 600s WAVs into 600s slices with vad_filter=False (<120MB RAM)."""
    if duration <= 620:
        segs_iter, info = model.transcribe(
            str(wav_path),
            language="en",
            beam_size=1,
            best_of=1,
            vad_filter=False,
            condition_on_previous_text=False,
        )
        segs = [{"start": round(s.start, 2), "end": round(s.end, 2), "text": (s.text or "").strip()} for s in segs_iter if (s.text or "").strip()]
        return segs, info.language

    all_segs = []
    chunk_len = 600
    tmp_dir = SUBS_DIR / "_tmp_chunks"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    offset = 0.0
    c_idx = 0
    while offset < duration - 1:
        chunk_wav = tmp_dir / f"{wav_path.stem}_c{c_idx}.wav"
        subprocess.run(
            ["ffmpeg", "-y", "-ss", str(offset), "-t", str(chunk_len), "-i", str(wav_path), "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", str(chunk_wav)],
            capture_output=True,
        )
        if chunk_wav.exists() and chunk_wav.stat().st_size > 1000:
            segs_iter, _ = model.transcribe(
                str(chunk_wav),
                language="en",
                beam_size=1,
                best_of=1,
                vad_filter=False,
                condition_on_previous_text=False,
            )
            for s in segs_iter:
                txt = (s.text or "").strip()
                if txt:
                    all_segs.append({
                        "start": round(s.start + offset, 2),
                        "end": round(s.end + offset, 2),
                        "text": txt,
                    })
            chunk_wav.unlink(missing_ok=True)
        offset += chunk_len
        c_idx += 1
    return all_segs, "en"


def main():
    SUBS_DIR.mkdir(parents=True, exist_ok=True)
    shard_idx, shard_total = 0, 1
    if len(sys.argv) >= 3 and sys.argv[1] == "--shard":
        parts = sys.argv[2].split("/")
        shard_idx, shard_total = int(parts[0]), int(parts[1])

    model_ref = find_base_model()
    threads = max(2, (os.cpu_count() or 8) // shard_total)
    print(f"[SHARD {shard_idx}/{shard_total}] Loading faster-whisper-base: {model_ref} (threads={threads})")
    model = WhisperModel(model_ref, device="cpu", compute_type="int8", cpu_threads=threads)

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    all_targets = [v for v in manifest["videos"] if v.get("status") == "downloaded" and v.get("audio_wav_16k")]
    targets = [v for i, v in enumerate(all_targets) if i % shard_total == shard_idx]

    for v in targets:
        stem = v["stem"]
        wav_path = Path(v["audio_wav_16k"])
        srt_path = SUBS_DIR / f"{stem}.srt"
        txt_path = SUBS_DIR / f"{stem}.txt"
        json_path = SUBS_DIR / f"{stem}.json"
        if srt_path.exists() and json_path.exists() and srt_path.stat().st_size > 100:
            print(f"[CACHED SUB] {stem}")
            continue

        t0 = time.time()
        dur = float(v.get("duration_sec") or 0)
        print(f"[WHISPER] {stem} ({dur/60:.1f} min)...")
        segs, lang = transcribe_chunked(model, wav_path, dur)

        srt_lines = []
        txt_lines = [f"# @{v['channel']} | [{v['id']}] {v['title']}", f"# URL: {v['url']}", ""]
        for i, s in enumerate(segs, start=1):
            srt_lines.append(f"{i}\n{fmt_srt_time(s['start'])} --> {fmt_srt_time(s['end'])}\n{s['text']}\n")
            txt_lines.append(f"[{s['start']:07.2f}s] {s['text']}")

        srt_path.write_text("\n".join(srt_lines), encoding="utf-8")
        txt_path.write_text("\n".join(txt_lines), encoding="utf-8")
        json_path.write_text(
            json.dumps({
                "index": v["index"], "channel": v["channel"], "id": v["id"], "stem": stem,
                "title": v["title"], "language": lang, "segment_count": len(segs),
                "full_text": " ".join(s["text"] for s in segs), "segments": segs,
            }, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        print(f"[SUB OK] {stem}: {len(segs)} segs | {time.time() - t0:.1f}s")

    print(f"\n[SHARD {shard_idx}/{shard_total}] COMPLETE")


if __name__ == "__main__":
    main()
