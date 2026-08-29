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
| 4 | synthesize | Piper | `translation.json` | `dubbed_vocals.wav` |
| 5 | composite | FFmpeg | dubbed + background | `output.mp4` |

Stage 3 did not exist before — the old pipeline transcribed and passed the
*untranslated* text to voice cloning, so nothing was ever dubbed.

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
