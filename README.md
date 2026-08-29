# DubStudio

Dubs video into twelve languages: separates speech from the background,
transcribes it, translates it, speaks the translation, and lays it back under
the original music and effects.

Built to run on a laptop. That constraint drives most of the design decisions
below.

## Architecture

```
web ──HTTP──▶ api ──insert──▶ mongo ◀──claim── worker
               │                                 │
               └────────▶ artifacts volume ◀─────┘
```

The API and the worker never talk to each other. Work is handed over through a
document in the `episodes` collection; media is handed over through a shared
filesystem. Nothing large is ever sent over HTTP between them — an earlier
design POSTed every upload to three services in turn, at up to 4GB a time.

| Service | Stack | Role |
|---|---|---|
| `web` | React + Vite, served by nginx | UI |
| `api` | Go | auth, billing, job creation, artifact streaming |
| `worker` | Python | the five-stage dubbing pipeline |
| `mongo` | MongoDB 7 | job queue and application data |

## The pipeline

| # | Stage | Tool | Writes |
|---|---|---|---|
| 1 | separate | Demucs `htdemucs` | `vocals.wav`, `background.wav` |
| 2 | transcribe | faster-whisper `small` int8, + pyannote 3.1 | `transcript.json` |
| 3 | translate | NLLB-200-distilled-600M | `translation.json` |
| 4 | synthesize | Piper | `dubbed_vocals.wav` |
| 5 | composite | FFmpeg | `output.mp4` |

Stages checkpoint individually and a job carries a 90-second lease, so a
crashed worker resumes from its last completed stage rather than re-running an
hour of separation. A stage that fails, fails the job.

One job and one resident model at a time — peak memory is the largest single
stage, not the sum.

See [`pipeline-service/README.md`](pipeline-service/README.md) for the details.

## Status

Working: the pipeline worker, the frontend, the queue contract, Docker
composition.

**Not yet written: the Go API.** `backend/` was the Express implementation and
has been removed; its replacement is in progress. Until it lands `docker
compose up` cannot build the `api` service, though `mongo`, `worker` and `web`
are fine.

Deliberately absent, both CUDA-bound and out of reach on Intel integrated
graphics:

- **Voice cloning.** Piper uses a fixed preset voice per language.
- **Lip-sync.** See [`notebooks/`](notebooks/) — a Kaggle notebook that decides
  whether MuseTalk is worth integrating before any GPU spend.

Both are treated as absent stages rather than broken ones, so adding a GPU
later means implementing a stage, not restructuring.

## Running it

```bash
cp .env.example .env      # set JWT_SECRET at minimum
docker compose up
```

`HF_TOKEN` is needed only for speaker diarization; without it that step is
skipped rather than failing. Billing and mail degrade to disabled and to
logging links respectively when unconfigured.

To run the worker natively instead — worth it on a memory-tight machine, since
Docker Desktop on WSL2 costs 1–2GB the models would otherwise get:

```bash
sudo apt-get install -y python3-venv python3-pip ffmpeg
cd pipeline-service
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
MONGO_URI=mongodb://localhost:27017/dubstudio DATA_ROOT=../data \
  .venv/bin/python -m pipeline.worker
```

`DATA_ROOT` and `MONGO_URI` must match the API's, or the worker claims jobs
whose files it cannot find.

## Languages

ES, FR, DE, IT, PT, JA, KO, ZH, HI, AR, NL, TR, EN — see
`pipeline-service/pipeline/voices.py` for the voice and NLLB token map.

## Repository layout

```
frontend/         React app
pipeline-service/ Python queue worker — the five stages
notebooks/        Lip-sync evaluation (Kaggle GPU)
scripts/          check_contract.py, make_lipsync_sample.py
docs/             RESTRUCTURING.md — the phased migration plan
models/           ML weights, gitignored, fetched on first run
```
