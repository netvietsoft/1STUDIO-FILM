import json
import subprocess
from pathlib import Path
from faster_whisper import WhisperModel

root = Path(r"E:\1studio\PROJECTS\yt-ai-filmmaking-distill")
wav = root / "audio" / "18_taoprompts_9Y784B8T4to_16k.wav"
subs = root / "subtitles"
tmp = subs / "_tmp18"
tmp.mkdir(exist_ok=True)

model_dir = list(Path(r"E:\ProgramFile\whisper-models\models--Systran--faster-whisper-base\snapshots").iterdir())[0]
model = WhisperModel(str(model_dir), device="cpu", compute_type="int8", cpu_threads=4)

dur = float(
    subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(wav)]
    ).decode().strip()
)

segs = []
for i, off in enumerate(range(0, int(dur), 300)):
    cw = tmp / f"c{i}.wav"
    subprocess.run(
        ["ffmpeg", "-y", "-ss", str(off), "-t", "300", "-i", str(wav), "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", str(cw)],
        capture_output=True,
    )
    it, _ = model.transcribe(
        str(cw),
        language="en",
        beam_size=1,
        best_of=1,
        vad_filter=True,
        condition_on_previous_text=False,
        no_repeat_ngram_size=4,
    )
    for s in it:
        t = (s.text or "").strip()
        if t:
            segs.append({"start": round(s.start + off, 2), "end": round(s.end + off, 2), "text": t})
    cw.unlink(missing_ok=True)
    print(f"[CHUNK {i}] off={off}s total_segs={len(segs)}", flush=True)


def fmt(sec):
    ms = int(round(sec * 1000))
    return f"{ms // 3600000:02d}:{(ms % 3600000) // 60000:02d}:{(ms % 60000) // 1000:02d},{ms % 1000:03d}"


stem = "18_taoprompts_9Y784B8T4to"
srt_lines = [f"{i}\n{fmt(s['start'])} --> {fmt(s['end'])}\n{s['text']}\n" for i, s in enumerate(segs, 1)]
txt_lines = ["# @taoprompts | [9Y784B8T4to] Kling 4.0 vs Seedance 2.5 vs WAN 3.0 | Full Comparison", ""] + [
    f"[{s['start']:07.2f}s] {s['text']}" for s in segs
]
(subs / f"{stem}.srt").write_text("\n".join(srt_lines), encoding="utf-8")
(subs / f"{stem}.txt").write_text("\n".join(txt_lines), encoding="utf-8")
(subs / f"{stem}.json").write_text(
    json.dumps(
        {
            "index": 18,
            "channel": "taoprompts",
            "id": "9Y784B8T4to",
            "stem": stem,
            "title": "Kling 4.0 vs Seedance 2.5 vs WAN 3.0 | Full Comparison",
            "language": "en",
            "segment_count": len(segs),
            "full_text": " ".join(s["text"] for s in segs),
            "segments": segs,
        },
        indent=2,
    ),
    encoding="utf-8",
)
print("DONE #18:", len(segs), "segs")
