# DubStudio Pipeline Worker

A queue worker, not a web service. It claims jobs from MongoDB, runs five
stages in sequence, and checkpoints each one so a crash resumes instead of
restarting.

Replaces the six model servers (`ml-`, `audio-`, `speech-`, `translation-`,
`voice-clone-`, `lipsync-`, `mocaplens-service`), which together needed ~13GB
of resident models — more than this machine has.

## How work arrives

The API never calls this process. It writes the upload into the job's
directory and inserts a `queued` document; the worker claims it.

```
Go API ──insert──▶ MongoDB ◀──claim── Python worker
   │                                        │
   └────────▶ data/jobs/{id}/ ◀─────────────┘
                 shared filesystem
```

**Media never crosses HTTP.** Both sides derive every path from the job
directory, so the same bytes are never copied or re-uploaded. The old design
POSTed each file to three services in turn, at up to 4GB per upload.

## Durability

A claim writes a lease that expires in 90 seconds; the worker renews every 30.
If the worker dies, the lease lapses and the API's reaper returns the job to
the queue. Completed stages keep their checkpoints, so it resumes from where
it stopped rather than re-running an hour of separation.

A stage that fails, fails the job — it does not log and continue. The previous
pipeline caught every stage's exception and still wrote `status: 'complete'`.

## Stages

| # | Stage | Tool | Reads | Writes |
|---|---|---|---|---|
| 1 | separate | Demucs `htdemucs` | `source.*` | `vocals.wav`, `background.wav` |
| 2 | transcribe | faster-whisper `small` int8 (+ pyannote) | `vocals.wav` | `transcript.json` |
| 3 | translate | NLLB-200-distilled-600M | `transcript.json` | `translation.json` |
| 4 | synthesize | Piper, one voice per speaker | `translation.json` | `dubbed_vocals.wav` |
| 5 | composite | FFmpeg | dubbed + background | `mixed.wav`, then `dubbed.mp4` or `dubbed.mp3` |

Stage 3 did not exist before — the old pipeline transcribed and passed the
*untranslated* text to voice cloning, so nothing was ever dubbed.

Stage 5 branches on the source. A video keeps its original video stream and
only has the audio swapped — a stream copy, because re-encoding video on a 15W
laptop would cost more than every other stage put together. An audio-only
source is encoded to MP3 at `AUDIO_BITRATE` instead, which is what the audio
module hands back. Either way `mixed.wav` stays on disk as the lossless
version of what was delivered.

## Setup

```bash
sudo apt-get install -y python3-venv python3-pip ffmpeg

cd pipeline-service
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

MONGO_URI=mongodb://localhost:27017/dubstudio \
DATA_ROOT=../data \
.venv/bin/python -m pipeline.worker
```

Run it natively rather than in Docker — Docker Desktop costs 1-2GB on WSL2,
which is 1-2GB the models don't get.

`DATA_ROOT` and `MONGO_URI` **must match the API's**, or the worker will claim
jobs whose files it cannot find.

## Tests

```bash
pip install -r requirements.txt -r requirements-dev.txt
pytest
```

Two groups need something the machine may not have, and skip rather than fail
without it: the composite tests need ffmpeg on PATH, and the queue and resume
tests need a MongoDB.

```bash
MONGO_TEST_URI=mongodb://localhost:27017 pytest
```

A full run reports no skips. What the suite is actually for:

| Area | What would otherwise go unnoticed |
|---|---|
| voice map | A checkpoint id or NLLB token that only fails an hour into a job, and drift between `voices.py` and `scripts/seed.js` — which offers a language at upload the worker then refuses |
| timing | The stretch clamp and the overrun signal disagreeing, or a degenerate slot dividing by zero |
| composite | The audio branch delivering something other than an MP3, or discarding the lossless mix |
| queue | The atomic claim letting two workers win, a lapsed lease not returning its job, an exhausted job cycling forever |
| resume | A restarted worker redoing a stage it had already checkpointed — the claim this design rests on |

## Configuration

| Variable | Default | Notes |
|---|---|---|
| `MONGO_URI` | `mongodb://localhost:27017/dubstudio` | must include a database name |
| `DATA_ROOT` | `../data` | shared artifact store |
| `WHISPER_MODEL` | `small` | `large-v3` is not viable on CPU here |
| `WHISPER_COMPUTE` | `int8` | |
| `DEMUCS_SEGMENT` | `7` | lower it if separation runs out of memory |
| `THREADS` | `4` | match physical cores, not threads |
| `DIARIZE` | `true` | needs `HF_TOKEN`; skipped without one |
| `MIN_RATE` / `MAX_RATE` | `0.85` / `1.30` | time-stretch limits for fitting dubs to their slot |
| `BACKGROUND_GAIN` | `0.8` | level of the original music bed under the dub |

## Keeping both sides in step

The job document is shared with the Go API and nothing at compile time
catches a change to one side:

```bash
python3 scripts/check_contract.py
```

Run it after touching `store.py` or the Go queue.

## What this does not do

- **No voice cloning.** Piper uses a fixed preset voice per language.
- **No lip-sync.** MuseTalk and its alternatives require CUDA.

Both are GPU-bound. The pipeline treats them as absent stages rather than
broken ones, so adding a GPU later means implementing a stage, not
restructuring.

## Languages

All 12 seeded targets: ES, FR, DE, IT, PT, JA, KO, ZH, HI, AR, NL, TR (plus
EN). Voice IDs verified against the `rhasspy/piper-voices` repo tree — the
`VOICES.md` in the Piper repo is stale and wrongly omits Japanese and Korean.
