"""Read mono 16 kHz float PCM from stdin. Never download models or send media."""
import os
import sys
import json

os.environ["CT2_USE_MKL"] = "0"
os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["OMP_NUM_THREADS"] = "3"
import numpy as np
from faster_whisper import WhisperModel
from opencc import OpenCC

audio = np.frombuffer(sys.stdin.buffer.read(), dtype="<f4").copy()
# Audio and the editor share a 40 ms clock. Preserve a short natural breath on each side.
level = np.sqrt(np.mean(audio[:len(audio)//640*640].reshape(-1,640)**2, axis=1))
threshold = max(0.0012, min(0.012, float(np.percentile(level,90))*0.06)) if len(level) else 0.0012
quiet = level < threshold
edges = np.flatnonzero(np.diff(np.r_[False, quiet, False])).reshape(-1,2)
pauses = [[int(a+3),int(b-4)] for a,b in edges if b-a >= 18]
words = []
if np.count_nonzero(~quiet) >= 4:
    model = WhisperModel(sys.argv[1], device="cpu", compute_type="int8",
                         cpu_threads=4, local_files_only=True)
    language = sys.argv[2]
    simplify = OpenCC("t2s")
    segments, _ = model.transcribe(audio, language=None if language == "auto" else language,
                                  beam_size=3, word_timestamps=True, vad_filter=False,
                                  condition_on_previous_text=False, temperature=0)
    for segment in segments:
        if segment.no_speech_prob > .75 and segment.avg_logprob < -.7:
            continue
        for w in segment.words or []:
            a = max(0,round(float(w.start)*25))
            b = min(len(level),max(a+1,round(float(w.end)*25)))
            text = simplify.convert(w.word)
            if not text.strip() or b<=a or not np.any(~quiet[a:b]):
                continue
            # Whisper may attach a quiet gap to the following word. Keep its voiced extent.
            active = np.flatnonzero(~quiet[a:b])
            if len(active):
                if b - a - active[-1] > 8:
                    b = a + int(active[-1]) + 2
                if active[0] > 7:
                    a += int(active[0]) - 1
            if words and a < words[-1][1]:
                a = words[-1][1]
                if a >= b:
                    words[-1][2] += text
                    continue
            words.append([a,b,text])
print(json.dumps({"words": words, "pauses": pauses},ensure_ascii=True))
