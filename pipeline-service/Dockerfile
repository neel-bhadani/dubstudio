# Python 3.11 on purpose, not something newer: piper-phonemize (pulled in by
# piper-tts) only publishes manylinux wheels up to 3.11, and building it from
# source needs a full C++ toolchain plus espeak-ng headers.
FROM python:3.11-slim-bookworm

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# ffmpeg/ffprobe are called as subprocesses by the synthesize and composite
# stages; libsndfile backs soundfile. Nothing here is a build dependency —
# every wheel installed below is prebuilt.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
        ffmpeg \
        libsndfile1 \
 && rm -rf /var/lib/apt/lists/*

# Same UID as the Go API so both can write the shared artifact store.
RUN groupadd -g 10001 app && useradd -u 10001 -g app -m -s /usr/sbin/nologin app

WORKDIR /app

# Requirements first so the ~1GB torch layer survives source edits.
# The CPU extra-index-url inside requirements.txt is what keeps the CUDA
# wheels (~2.5GB of unusable libraries) out of this image.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY pipeline ./pipeline

# /data is the artifact store shared with the API; /models is the weight cache
# (Whisper, pyannote, HF, Piper voices). Both are mounted at run time; creating
# them here is what sets their ownership on an empty named volume.
RUN mkdir -p /data/jobs /models && chown -R app:app /data /models /app

USER app

ENV DATA_ROOT=/data \
    MODEL_CACHE=/models

# A queue worker, not a server: it claims jobs from Mongo and exposes no port.
# SIGTERM is handled, so docker stop finishes the current stage and releases
# the job back to the queue instead of dropping it.
STOPSIGNAL SIGTERM

CMD ["python", "-m", "pipeline.worker"]
