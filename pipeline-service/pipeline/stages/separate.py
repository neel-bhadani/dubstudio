"""Stage 1 — split the source audio into vocals and background.

The background stem is what makes the final dub sound like the original
production rather than a voiceover: music and effects survive, only the
speech is replaced.
"""

import logging
import shutil
import subprocess
from pathlib import Path

from .. import config

log = logging.getLogger(__name__)


def extract_audio(source: Path, dest: Path) -> Path:
    """Pull a 44.1k stereo wav out of whatever container was uploaded."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg", "-y", "-i", str(source),
        "-vn", "-ac", "2", "-ar", "44100",
        "-c:a", "pcm_s16le", str(dest),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"audio extraction failed: {proc.stderr[-2000:]}")
    return dest


def run(audio: Path, workdir: Path) -> dict:
    """Separate `audio` into vocals/background wavs inside `workdir`.

    Runs demucs as a subprocess rather than in-process on purpose: it frees
    every byte the model used the moment it exits, which matters more here
    than the startup cost.
    """
    out_dir = workdir / "separated"
    out_dir.mkdir(parents=True, exist_ok=True)

    cmd = [
        "python", "-m", "demucs.separate",
        "-n", config.DEMUCS_MODEL,
        "--two-stems", "vocals",
        "--segment", str(config.DEMUCS_SEGMENT),
        "-d", config.DEVICE,
        "-j", str(config.THREADS),
        "-o", str(out_dir),
        str(audio),
    ]
    log.info("separating: %s", " ".join(cmd))
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"demucs failed: {proc.stderr[-2000:]}")

    stem_dir = out_dir / config.DEMUCS_MODEL / audio.stem
    vocals = stem_dir / "vocals.wav"
    background = stem_dir / "no_vocals.wav"

    if not vocals.exists():
        raise RuntimeError(f"demucs produced no vocals stem in {stem_dir}")

    # Flatten into the workdir so later stages don't care how demucs nests.
    final_vocals = workdir / "vocals.wav"
    final_background = workdir / "background.wav"
    shutil.move(str(vocals), final_vocals)
    if background.exists():
        shutil.move(str(background), final_background)
    shutil.rmtree(out_dir, ignore_errors=True)

    return {
        "vocals": str(final_vocals),
        "background": str(final_background) if final_background.exists() else None,
    }
