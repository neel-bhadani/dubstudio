"""Stage 2 — transcribe the vocal stem and attribute segments to speakers.

faster-whisper (CTranslate2, int8) rather than openai-whisper: same weights,
several times quicker on CPU and a fraction of the memory. Diarization is
optional because pyannote needs a HuggingFace token and single-speaker
content doesn't benefit from it.
"""

import logging
from pathlib import Path

from .. import config, models

log = logging.getLogger(__name__)


def _whisper():
    from faster_whisper import WhisperModel

    return WhisperModel(
        config.WHISPER_MODEL,
        device=config.DEVICE,
        compute_type=config.WHISPER_COMPUTE,
        cpu_threads=config.THREADS,
        download_root=str(config.WHISPER_CACHE),
    )


def _diarizer():
    from pyannote.audio import Pipeline

    # `token`, not `use_auth_token`: pyannote.audio 4.x renamed the argument,
    # and passing the old name raises TypeError — which the caller swallows as
    # "diarization failed", so every segment silently collapses onto one
    # speaker instead of the run failing loudly.
    return Pipeline.from_pretrained(
        "pyannote/speaker-diarization-3.1",
        token=config.HF_TOKEN or None,
    )


def _assign_speakers(segments: list[dict], diarization) -> list[dict]:
    """Label each segment with whichever speaker turn overlaps it most."""
    turns = [
        (turn.start, turn.end, speaker)
        for turn, _, speaker in diarization.itertracks(yield_label=True)
    ]
    for seg in segments:
        best, best_overlap = None, 0.0
        for start, end, speaker in turns:
            overlap = min(seg["end"], end) - max(seg["start"], start)
            if overlap > best_overlap:
                best, best_overlap = speaker, overlap
        seg["speaker"] = best or "SPEAKER_00"
    return segments


def run(vocals: Path, workdir: Path, language: str | None = None) -> dict:
    model = models.get("whisper", _whisper)

    segments_iter, info = model.transcribe(
        str(vocals),
        language=language,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 500},
        beam_size=1,  # greedy: on this CPU beam search costs far more than it earns
    )

    segments = [
        {
            "id": i,
            "start": round(s.start, 3),
            "end": round(s.end, 3),
            "text": s.text.strip(),
            "speaker": "SPEAKER_00",
        }
        for i, s in enumerate(segments_iter)
        if s.text.strip()
    ]

    if not segments:
        raise RuntimeError("no speech detected in the vocal stem")

    log.info(
        "transcribed %d segments, detected language=%s", len(segments), info.language
    )

    if config.DIARIZE and config.HF_TOKEN:
        try:
            diarization = models.get("diarizer", _diarizer)(str(vocals))
            segments = _assign_speakers(segments, diarization)
            models.release("diarizer")
        except Exception as exc:
            # Diarization is an enhancement — a failure here shouldn't cost
            # us a perfectly good transcript.
            log.warning("diarization failed, using a single speaker: %s", exc)
    elif config.DIARIZE:
        log.info("diarization skipped: no HF_TOKEN set")

    return {
        "language": info.language,
        "duration": round(info.duration, 3),
        "segments": segments,
        "speakers": sorted({s["speaker"] for s in segments}),
    }
