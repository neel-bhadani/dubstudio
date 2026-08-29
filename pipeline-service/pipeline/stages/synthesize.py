"""Stage 4 — speak the translated lines and lay them back on the timeline.

Piper: fast enough to be practical on a 4-core CPU, free, and covers all
twelve target languages. What it does not do is clone the original speaker,
so each language gets a fixed preset voice.

The interesting part isn't the TTS call, it's the fitting. A translated line
rarely takes the same time as the original, so each clip is nudged toward
its slot and then placed at the timestamp it belongs to.
"""

import logging
import subprocess
import urllib.request
from pathlib import Path

import numpy as np
import soundfile as sf

from .. import config, models, voices

log = logging.getLogger(__name__)


def _ensure_voice(piper_id: str) -> Path:
    """Download the onnx voice and its config on first use."""
    config.PIPER_VOICES.mkdir(parents=True, exist_ok=True)
    onnx = config.PIPER_VOICES / f"{piper_id}.onnx"
    cfg = config.PIPER_VOICES / f"{piper_id}.onnx.json"

    onnx_url, cfg_url = voices.voice_url(piper_id)
    for path, url in ((onnx, onnx_url), (cfg, cfg_url)):
        if path.exists() and path.stat().st_size > 0:
            continue
        log.info("downloading piper voice: %s", path.name)
        tmp = path.with_suffix(path.suffix + ".part")
        urllib.request.urlretrieve(url, tmp)
        tmp.rename(path)
    return onnx


def _voice(piper_id: str):
    from piper.voice import PiperVoice

    return PiperVoice.load(str(_ensure_voice(piper_id)))


def _speak(voice, text: str, dest: Path) -> float:
    """Render `text` to `dest`, returning its duration in seconds."""
    import wave

    # synthesize_wav, not synthesize: since piper-tts 1.3 `synthesize` returns
    # an iterable of AudioChunk and takes a SynthesisConfig as its second
    # argument. Passing a Wave_write there is silently accepted and the
    # generator is never consumed, so nothing is written and the file only
    # fails on close with "# channels not specified".
    with wave.open(str(dest), "wb") as wav:
        voice.synthesize_wav(text, wav)
    info = sf.info(str(dest))
    return info.duration


def _fit(src: Path, dest: Path, rate: float) -> Path:
    """Time-stretch `src` by `rate` without shifting its pitch.

    atempo only accepts 0.5-2.0 per instance, but we clamp well inside that
    long before we get here — past about 1.3x the result stops sounding
    like a person talking.
    """
    if abs(rate - 1.0) < 0.02:
        return src

    proc = subprocess.run(
        ["ffmpeg", "-y", "-i", str(src), "-filter:a", f"atempo={rate:.4f}", str(dest)],
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        log.warning("time-stretch failed, using unstretched clip: %s", proc.stderr[-500:])
        return src
    return dest


def run(translation: dict, workdir: Path, total_duration: float) -> dict:
    voice_spec = voices.resolve(translation["target"])
    voice = models.get(f"piper:{voice_spec.piper}", lambda: _voice(voice_spec.piper))

    clips_dir = workdir / "clips"
    clips_dir.mkdir(parents=True, exist_ok=True)

    sample_rate = voice.config.sample_rate
    timeline = np.zeros(int(total_duration * sample_rate) + sample_rate, dtype=np.float32)

    placed, overruns = 0, 0

    for seg in translation["segments"]:
        text = (seg.get("translated") or "").strip()
        if not text:
            continue

        raw = clips_dir / f"{seg['id']:04d}.wav"
        duration = _speak(voice, text, raw)
        if duration <= 0:
            continue

        slot = seg.get("slot") or duration
        rate = min(max(duration / slot, config.MIN_RATE), config.MAX_RATE)
        clip_path = _fit(raw, clips_dir / f"{seg['id']:04d}.fit.wav", rate)

        audio, sr = sf.read(str(clip_path), dtype="float32", always_2d=False)
        if audio.ndim > 1:
            audio = audio.mean(axis=1)
        if sr != sample_rate:
            # Piper clips all share one rate; a mismatch means atempo
            # rewrote it, so fall back to the clip's own rate.
            sample_rate = sr

        start = int(seg["start"] * sample_rate)
        end = start + len(audio)
        if end > len(timeline):
            timeline = np.pad(timeline, (0, end - len(timeline)))
        # Sum rather than overwrite so an overrun blends instead of clipping
        # the head off the next line.
        timeline[start:end] += audio

        seg["synth_duration"] = round(duration, 3)
        seg["rate"] = round(rate, 3)
        if duration / slot > config.MAX_RATE:
            overruns += 1
        placed += 1

    if placed == 0:
        raise RuntimeError("no segments were synthesized")

    peak = float(np.abs(timeline).max())
    if peak > 1.0:
        timeline /= peak

    dubbed = workdir / "dubbed_vocals.wav"
    sf.write(str(dubbed), timeline, sample_rate)

    log.info("synthesized %d segments (%d overran their slot)", placed, overruns)
    return {
        "vocals": str(dubbed),
        "voice": voice_spec.piper,
        "segments_placed": placed,
        "overruns": overruns,
        "sample_rate": sample_rate,
    }
