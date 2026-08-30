"""Stage 3 — translate each segment and work out its timing budget.

This stage was entirely missing from the previous pipeline: it transcribed
and then fed the *untranslated* text to TTS, so nothing was ever actually
dubbed.

Translation is only half the job. A sentence in Spanish is not the same
length as the English it came from, so each segment also carries the slot
it has to land in. Stage 4 uses that budget to decide how hard to stretch.
"""

import logging
from pathlib import Path

from .. import config, models, voices

log = logging.getLogger(__name__)

# NLLB is a 600M encoder-decoder; batching more than a handful of segments
# at a time on 4 CPU cores just lengthens the tail latency.
BATCH = 4


def _model():
    from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

    tokenizer = AutoTokenizer.from_pretrained(
        config.NLLB_MODEL, cache_dir=str(config.HF_CACHE)
    )
    model = AutoModelForSeq2SeqLM.from_pretrained(
        config.NLLB_MODEL, cache_dir=str(config.HF_CACHE)
    )
    model.eval()
    return tokenizer, model


def _budget(segments: list[dict]) -> list[dict]:
    """Attach the time each segment may occupy.

    A segment may borrow the silence that follows it — if the speaker pauses
    for a second before the next line, the dub can spill into that pause
    instead of being squashed. That slack is usually the difference between
    natural pacing and chipmunked speech.
    """
    for i, seg in enumerate(segments):
        spoken = seg["end"] - seg["start"]
        if i + 1 < len(segments):
            gap = max(0.0, segments[i + 1]["start"] - seg["end"])
        else:
            gap = 0.5
        # Leave a beat of the gap intact so lines don't run together.
        seg["slot"] = round(spoken + min(gap * 0.7, 1.0), 3)
        seg["spoken"] = round(spoken, 3)
    return segments


def run(transcript: dict, target: str, workdir: Path) -> dict:
    import torch

    voice = voices.resolve(target)
    src_token = voices.source_token(transcript["language"])

    segments = [dict(s) for s in transcript["segments"]]

    # Same language in and out — nothing to translate, but the segments
    # still need their timing budget for synthesis.
    if src_token == voice.nllb:
        log.info("source and target are both %s; skipping translation", src_token)
        for seg in segments:
            seg["translated"] = seg["text"]
        return {
            "target": target,
            "source_language": transcript["language"],
            "translated": False,
            "segments": _budget(segments),
        }

    tokenizer, model = models.get("nllb", _model)
    tokenizer.src_lang = src_token
    bos = tokenizer.convert_tokens_to_ids(voice.nllb)

    log.info("translating %d segments %s -> %s", len(segments), src_token, voice.nllb)

    for i in range(0, len(segments), BATCH):
        chunk = segments[i : i + BATCH]
        encoded = tokenizer(
            [s["text"] for s in chunk],
            return_tensors="pt",
            padding=True,
            truncation=True,
            max_length=512,
        )
        with torch.inference_mode():
            generated = model.generate(
                **encoded,
                forced_bos_token_id=bos,
                max_length=512,
                num_beams=1,
            )
        for seg, out in zip(chunk, tokenizer.batch_decode(generated, skip_special_tokens=True)):
            seg["translated"] = out.strip()

    return {
        "target": target,
        "source_language": transcript["language"],
        "translated": True,
        # Carried through from stage 2 rather than re-derived downstream, so
        # the file stage 4 reads says plainly who is in the recording.
        "speakers": sorted({s.get("speaker") or "SPEAKER_00" for s in segments}),
        "segments": _budget(segments),
    }
