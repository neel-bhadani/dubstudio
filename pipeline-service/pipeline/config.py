"""Pipeline configuration.

Defaults are tuned for CPU-only inference on a 4-core / 12GB machine.
Everything here can be overridden by environment variable.
"""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROJECT_ROOT = ROOT.parent

# Shared model cache, carried over from the old services so Whisper and
# pyannote weights don't need re-downloading.
MODEL_CACHE = Path(os.getenv("MODEL_CACHE", PROJECT_ROOT / "models"))
WHISPER_CACHE = MODEL_CACHE / "whisper"
TORCH_CACHE = MODEL_CACHE / "torch"
HF_CACHE = MODEL_CACHE / "huggingface"
PIPER_VOICES = MODEL_CACHE / "piper"

# The artifact store, shared with the Go API. Both sides derive every path
# from here; media is never copied between locations and never sent over HTTP.
DATA_ROOT = Path(os.getenv("DATA_ROOT", PROJECT_ROOT / "data"))
JOBS_DIR = DATA_ROOT / "jobs"

# Must point at the same database the API writes to.
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/dubstudio")

DEVICE = os.getenv("DEVICE", "cpu")
THREADS = int(os.getenv("THREADS", "4"))

# --- Stage 1: separation -----------------------------------------------
# htdemucs is the quality default but is ~10-20x realtime on this CPU.
# Segment length is what keeps peak RSS under control.
DEMUCS_MODEL = os.getenv("DEMUCS_MODEL", "htdemucs")
DEMUCS_SEGMENT = int(os.getenv("DEMUCS_SEGMENT", "7"))

# --- Stage 2: transcription --------------------------------------------
# int8 on CTranslate2. large-v3 is not viable here; small is the ceiling
# for anything resembling interactive turnaround.
WHISPER_MODEL = os.getenv("WHISPER_MODEL", "small")
WHISPER_COMPUTE = os.getenv("WHISPER_COMPUTE", "int8")
DIARIZE = os.getenv("DIARIZE", "true").lower() == "true"
HF_TOKEN = os.getenv("HF_TOKEN", "")

# --- Stage 3: translation ----------------------------------------------
NLLB_MODEL = os.getenv("NLLB_MODEL", "facebook/nllb-200-distilled-600M")

# --- Stage 4: synthesis ------------------------------------------------
# Piper. Fast on CPU, free, no cloning. See voices.py for the language map.
PIPER_QUALITY = os.getenv("PIPER_QUALITY", "medium")

# How far we let a dubbed segment be time-stretched to fit its slot before
# giving up and letting it overrun. Beyond ~1.3x speech starts to sound
# chipmunked; below ~0.8x it drags.
MIN_RATE = float(os.getenv("MIN_RATE", "0.85"))
MAX_RATE = float(os.getenv("MAX_RATE", "1.30"))

# --- Stage 5: composite -------------------------------------------------
VIDEO_PRESET = os.getenv("VIDEO_PRESET", "veryfast")
VIDEO_CRF = os.getenv("VIDEO_CRF", "23")
# Level the original background bed sits at under the dubbed vocal.
BACKGROUND_GAIN = float(os.getenv("BACKGROUND_GAIN", "0.8"))
# An audio-only job ends as an MP3, because that is what the audio module
# promises its callers. 192k stereo is transparent enough for speech over a
# music bed and roughly a tenth the size of the WAV it comes from.
AUDIO_BITRATE = os.getenv("AUDIO_BITRATE", "192k")


def ensure_dirs():
    for d in (MODEL_CACHE, WHISPER_CACHE, TORCH_CACHE, HF_CACHE, PIPER_VOICES, JOBS_DIR):
        d.mkdir(parents=True, exist_ok=True)


def apply_env():
    """Point the ML libraries at our shared cache and pin thread counts."""
    os.environ.setdefault("HF_HOME", str(HF_CACHE))
    os.environ.setdefault("TORCH_HOME", str(TORCH_CACHE))
    os.environ.setdefault("PYANNOTE_CACHE", str(TORCH_CACHE / "pyannote"))
    # Oversubscribing threads on a 4-core part makes CPU inference slower,
    # not faster.
    os.environ.setdefault("OMP_NUM_THREADS", str(THREADS))
    os.environ.setdefault("MKL_NUM_THREADS", str(THREADS))
