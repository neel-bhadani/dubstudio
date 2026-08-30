"""Stage 4 — speak the translated lines and lay them back on the timeline.

Piper: fast enough to be practical on a 4-core CPU, free, and covers all
twelve target languages. What it does not do is clone the original speaker —
so speakers are told apart rather than reproduced: stage 2's diarization
labels each line, and each label gets a different preset voice from the
language's pool. Two people in the room come out as two voices.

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


def _load(piper_id: str):
    """A voice from the cache, built on first use.

    A pool of three medium checkpoints is roughly 190MB resident — small
    beside the stages either side of this one, and dropped with everything
    else between jobs.
    """
    return models.get(f"piper:{piper_id}", lambda: _voice(piper_id))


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


def _rate(duration: float, slot: float) -> float:
    """How hard to stretch a clip so it lands in its slot.

    Clamped at both ends: past about 1.3x the result stops sounding like a
    person, and below about 0.85x it drags. A line needing more than the
    ceiling is left to overrun rather than made unlistenable — see _overran.
    """
    if slot <= 0 or duration <= 0:
        return 1.0
    return min(max(duration / slot, config.MIN_RATE), config.MAX_RATE)


def _overran(duration: float, slot: float) -> bool:
    """Whether a line needed more stretch than the ceiling allows, and so
    spills past its slot into the next one.

    The count of these is the only quality measure the pipeline produces on
    its own: a dub where many lines overran is one that will sound rushed and
    run together, and it is worth seeing without listening to the whole thing.
    """
    return slot > 0 and duration > 0 and duration / slot > config.MAX_RATE


def _fit(src: Path, dest: Path, rate: float, timeline_rate: int, clip_rate: int) -> Path:
    """Time-stretch `src` by `rate` without shifting its pitch, and land it on
    the timeline's sample rate.

    atempo only accepts 0.5-2.0 per instance, but we clamp well inside that
    long before we get here — past about 1.3x the result stops sounding
    like a person talking.

    The resample matters now that a job can use several voices: mixing
    checkpoints at different rates onto one timeline would play some speakers
    at the wrong pitch and speed.
    """
    stretch = abs(rate - 1.0) >= 0.02
    resample = clip_rate != timeline_rate
    if not stretch and not resample:
        return src

    cmd = ["ffmpeg", "-y", "-i", str(src)]
    if stretch:
        cmd += ["-filter:a", f"atempo={rate:.4f}"]
    cmd += ["-ar", str(timeline_rate), str(dest)]

    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        log.warning("time-stretch failed, using unstretched clip: %s", proc.stderr[-500:])
        return src
    return dest


def _speakers_in(translation: dict) -> list[str]:
    """Who is in this recording, however the translation names them.

    Falls back to reading the segments so a translation.json written before
    stage 3 recorded a speaker list still works on resume.
    """
    listed = translation.get("speakers")
    if listed:
        return list(listed)
    found = sorted({s.get("speaker") or "SPEAKER_00" for s in translation["segments"]})
    return found or ["SPEAKER_00"]


def run(translation: dict, workdir: Path, total_duration: float) -> dict:
    target = translation["target"]
    voice_spec = voices.resolve(target)

    # One voice per diarized speaker. Stage 2 does the labelling; without it
    # every line carries SPEAKER_00 and this collapses to the stock voice,
    # which is exactly the old behaviour.
    assignment = voices.assign_speakers(_speakers_in(translation), target)
    log.info("voices: %s", ", ".join(f"{k}={v}" for k, v in sorted(assignment.items())))

    clips_dir = workdir / "clips"
    clips_dir.mkdir(parents=True, exist_ok=True)

    # The timeline is laid out at the stock voice's rate and every clip is
    # brought onto it, rather than the rate drifting to whatever the last
    # clip happened to be.
    sample_rate = _load(voice_spec.piper).config.sample_rate
    timeline = np.zeros(int(total_duration * sample_rate) + sample_rate, dtype=np.float32)

    placed, overruns = 0, 0

    for seg in translation["segments"]:
        text = (seg.get("translated") or "").strip()
        if not text:
            continue

        piper_id = assignment.get(seg.get("speaker") or "SPEAKER_00", voice_spec.piper)
        voice = _load(piper_id)

        raw = clips_dir / f"{seg['id']:04d}.wav"
        duration = _speak(voice, text, raw)
        if duration <= 0:
            continue

        slot = seg.get("slot") or duration
        rate = _rate(duration, slot)
        clip_path = _fit(raw, clips_dir / f"{seg['id']:04d}.fit.wav", rate,
                         sample_rate, voice.config.sample_rate)

        audio, sr = sf.read(str(clip_path), dtype="float32", always_2d=False)
        if audio.ndim > 1:
            audio = audio.mean(axis=1)
        if sr != sample_rate:
            # _fit resamples, so this should not happen. Dropping the line is
            # better than laying it down at the wrong pitch and speed.
            log.warning("clip %s came back at %dHz, expected %d — skipped",
                        seg["id"], sr, sample_rate)
            continue

        seg["voice"] = piper_id
        start = int(seg["start"] * sample_rate)
        end = start + len(audio)
        if end > len(timeline):
            timeline = np.pad(timeline, (0, end - len(timeline)))
        # Sum rather than overwrite so an overrun blends instead of clipping
        # the head off the next line.
        timeline[start:end] += audio

        seg["synth_duration"] = round(duration, 3)
        seg["rate"] = round(rate, 3)
        if _overran(duration, slot):
            overruns += 1
        placed += 1

    if placed == 0:
        raise RuntimeError("no segments were synthesized")

    peak = float(np.abs(timeline).max())
    if peak > 1.0:
        timeline /= peak

    dubbed = workdir / "dubbed_vocals.wav"
    sf.write(str(dubbed), timeline, sample_rate)

    log.info("synthesized %d segments in %d voice(s) (%d overran their slot)",
             placed, len(set(assignment.values())), overruns)
    return {
        "vocals": str(dubbed),
        "voice": voice_spec.piper,
        "voices": assignment,
        "segments_placed": placed,
        "overruns": overruns,
        "sample_rate": sample_rate,
    }
