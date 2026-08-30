"""Stage 5 — mix the dub back under the original background and remux.

Two paths: if the upload was a video we keep the original video stream
untouched and swap the audio, which is both faster and lossless. If it was
audio-only we encode the mixed track to MP3, which is what the audio module
hands back to the browser.
"""

import logging
import subprocess
from pathlib import Path

from .. import config

log = logging.getLogger(__name__)


def has_video(source: Path) -> bool:
    proc = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0",
         "-show_entries", "stream=codec_type", "-of", "csv=p=0", str(source)],
        capture_output=True, text=True,
    )
    return proc.returncode == 0 and "video" in proc.stdout


def duration_of(source: Path) -> float:
    proc = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", str(source)],
        capture_output=True, text=True,
    )
    if proc.returncode != 0 or not proc.stdout.strip():
        raise RuntimeError(f"could not read duration of {source}")
    return float(proc.stdout.strip())


def _mix(vocals: Path, background: Path | None, dest: Path) -> Path:
    """Lay the dubbed vocal over the original background bed."""
    if background is None or not Path(background).exists():
        log.info("no background stem; using the dubbed vocal alone")
        cmd = ["ffmpeg", "-y", "-i", str(vocals), "-ar", "44100", "-ac", "2", str(dest)]
    else:
        cmd = [
            "ffmpeg", "-y",
            "-i", str(vocals),
            "-i", str(background),
            "-filter_complex",
            f"[1:a]volume={config.BACKGROUND_GAIN}[bg];"
            "[0:a][bg]amix=inputs=2:duration=longest:dropout_transition=0,"
            "alimiter=limit=0.95[out]",
            "-map", "[out]", "-ar", "44100", "-ac", "2",
            str(dest),
        ]

    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"audio mix failed: {proc.stderr[-2000:]}")
    return dest


def _encode_mp3(mixed: Path, dest: Path) -> Path:
    """Write the delivered MP3. Cheap next to everything upstream of it —
    encoding a whole episode costs a few seconds against Demucs' hour."""
    cmd = [
        "ffmpeg", "-y", "-i", str(mixed),
        "-c:a", "libmp3lame", "-b:a", config.AUDIO_BITRATE,
        "-ar", "44100", "-ac", "2",
        str(dest),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"mp3 encode failed: {proc.stderr[-2000:]}")
    return dest


def run(source: Path, vocals: Path, background: Path | None, workdir: Path) -> dict:
    mixed = _mix(Path(vocals), background, workdir / "mixed.wav")

    if not has_video(source):
        final = _encode_mp3(mixed, workdir / "dubbed.mp3")
        # mixed.wav stays where it is rather than being renamed away: it is a
        # stage artifact the UI can fetch, and the lossless version of what
        # the MP3 beside it was made from.
        return {"output": str(final), "kind": "audio"}

    final = workdir / "dubbed.mp4"
    cmd = [
        "ffmpeg", "-y",
        "-i", str(source),
        "-i", str(mixed),
        "-map", "0:v:0", "-map", "1:a:0",
        # Copying the video stream is the whole point — re-encoding it on a
        # 15W laptop would dominate the runtime of the entire pipeline.
        "-c:v", "copy",
        "-c:a", "aac", "-b:a", "192k",
        "-shortest",
        str(final),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)

    if proc.returncode != 0:
        # Some containers won't take a straight copy; re-encode as a fallback.
        log.warning("stream copy failed, re-encoding video: %s", proc.stderr[-500:])
        cmd = [
            "ffmpeg", "-y",
            "-i", str(source), "-i", str(mixed),
            "-map", "0:v:0", "-map", "1:a:0",
            "-c:v", "libx264", "-preset", config.VIDEO_PRESET, "-crf", config.VIDEO_CRF,
            "-c:a", "aac", "-b:a", "192k", "-shortest",
            str(final),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True)
        if proc.returncode != 0:
            raise RuntimeError(f"composite failed: {proc.stderr[-2000:]}")

    return {"output": str(final), "kind": "video"}
