"""Stage 5 — the branch that decides what the caller actually receives.

The audio path is the audio module's deliverable, so it is the one tested
hardest: an MP3 out, and the lossless mix left beside it.
"""

import subprocess
from pathlib import Path

import pytest

from pipeline import config
from pipeline.stages import composite

from .conftest import needs_ffmpeg

pytestmark = needs_ffmpeg


def probe(path: Path, entries: str, stream: str = "a:0") -> str:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", stream,
         "-show_entries", entries, "-of", "csv=p=0", str(path)],
        capture_output=True, text=True,
    )
    return out.stdout.strip()


# ── source inspection ─────────────────────────────────────────────────────

def test_an_audio_file_is_not_mistaken_for_a_video(work, tone):
    assert composite.has_video(tone(work / "a.wav")) is False


def test_a_video_file_is_recognised(work, silent_video):
    assert composite.has_video(silent_video(work / "v.mp4")) is True


def test_duration_is_read_from_the_container(work, tone):
    assert composite.duration_of(tone(work / "a.wav", seconds=3.0)) == pytest.approx(3.0, abs=0.15)


def test_an_unreadable_file_fails_loudly(work):
    """The worker calls this before any stage runs, so a bad upload has to
    raise here rather than produce a nonsense timeline later."""
    junk = work / "not-media.txt"
    junk.write_text("this is not audio")
    with pytest.raises(RuntimeError):
        composite.duration_of(junk)


# ── the audio branch ──────────────────────────────────────────────────────

def test_an_audio_source_is_delivered_as_mp3(work, tone):
    source = tone(work / "source.mp3", freq=440)
    vocals = tone(work / "dubbed_vocals.wav", freq=660)
    background = tone(work / "background.wav", freq=220)

    result = composite.run(source, vocals, background, work)

    assert result["kind"] == "audio"
    assert Path(result["output"]).name == "dubbed.mp3"
    assert Path(result["output"]).stat().st_size > 0
    assert probe(Path(result["output"]), "stream=codec_name") == "mp3"


def test_the_lossless_mix_is_kept_beside_the_delivered_file(work, tone):
    """mixed.wav is a fetchable stage artifact. An earlier version renamed it
    into place as the output, so it vanished for every audio job."""
    source = tone(work / "source.mp3")
    vocals = tone(work / "dubbed_vocals.wav", freq=660)

    composite.run(source, vocals, tone(work / "background.wav", freq=220), work)

    assert (work / "mixed.wav").exists()


def test_the_delivered_mp3_is_stereo_at_44100(work, tone):
    source = tone(work / "source.mp3")
    vocals = tone(work / "dubbed_vocals.wav", freq=660)

    result = composite.run(source, vocals, None, work)

    # Probed one at a time: ffprobe emits the fields in its own order, not the
    # order they were asked for.
    out = Path(result["output"])
    assert probe(out, "stream=channels") == "2"
    assert probe(out, "stream=sample_rate") == "44100"


def test_a_missing_background_stem_falls_back_to_the_dubbed_vocal(work, tone):
    """Demucs can leave no usable background on a speech-only source. That is
    not a failure — the dub is simply the vocal alone."""
    source = tone(work / "source.mp3")
    vocals = tone(work / "dubbed_vocals.wav", freq=660)

    result = composite.run(source, vocals, work / "background-that-does-not-exist.wav", work)

    assert Path(result["output"]).exists()
    assert result["kind"] == "audio"


def test_the_bitrate_is_configurable(work, tone, monkeypatch):
    monkeypatch.setattr(config, "AUDIO_BITRATE", "64k")
    source = tone(work / "source.mp3")
    vocals = tone(work / "dubbed_vocals.wav", freq=660)

    result = composite.run(source, vocals, None, work)

    bitrate = int(probe(Path(result["output"]), "stream=bit_rate"))
    assert 55_000 < bitrate < 75_000


# ── the video branch ──────────────────────────────────────────────────────

def test_a_video_source_keeps_its_picture_and_gains_the_dub(work, tone, silent_video):
    source = silent_video(work / "source.mp4")
    vocals = tone(work / "dubbed_vocals.wav", freq=660)

    result = composite.run(source, vocals, tone(work / "background.wav", freq=220), work)

    assert result["kind"] == "video"
    assert Path(result["output"]).name == "dubbed.mp4"
    # The video stream is copied, not re-encoded — that is the whole reason
    # this branch is fast enough to run on a laptop.
    assert probe(Path(result["output"]), "stream=codec_name", stream="v:0") == "h264"
    assert probe(Path(result["output"]), "stream=codec_name") == "aac"
