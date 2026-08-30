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
| 5 | composite | FFmpeg | `dubbed.mp4`, or `dubbed.mp3` from an audio-only upload |

Stages checkpoint individually and a job carries a 90-second lease, so a
crashed worker resumes from its last completed stage rather than re-running an
hour of separation. A stage that fails, fails the job.

One job and one resident model at a time — peak memory is the largest single
stage, not the sum.

See [`pipeline-service/README.md`](pipeline-service/README.md) for the details.

## The two modules

Video and audio are the same five stages, the same queue and the same worker.
What comes out is decided by what went in: stage 5 sees no video stream in an
MP3 and writes an MP3 back, keeping the original music and effects under the
new voice.

They differ only at the API. `/api/jobs` takes one file and one language and
is what the video flow uses. `/api/dub` is the audio module's door onto the
same jobs:

| | |
|---|---|
| `POST /api/dub/audio` | one MP3, one or more target languages — a job per language |
| `GET /api/dub/status/{job_id}` | stage, progress and queue position, shaped for polling |
| `GET /api/dub/download/{job_id}` | the finished MP3, named after the job |

Each language is a separate job and a separate credit, but the batch is priced
before anything is written: ask for five languages with three credits left and
you get a 402 with nothing queued, rather than three dubs you didn't ask for.

In the UI, `/audio-dub` is the MP3 flow — drop a file, tick languages, watch
each job's progress, play or download the result — and `/video-dub` is the
existing upload wizard.

## Operations

`GET /api/health` reports whether a worker is actually running:

```json
"workers": { "online": 1, "busy": 1, "known": 1, "lastSeenAt": "..." }
```

This exists because the failure it catches is otherwise silent. With no worker
running, an upload is still accepted, a credit is still charged, and the job
sits queued forever while the UI reports it as "next up". A queued job now
also carries `workerOnline`, so the page can say plainly that nothing is
processing rather than implying it is about to start.

The worker announces itself every 15 seconds when idle and on every heartbeat
while working; the API stops believing it after 90 seconds. A clean shutdown
removes the record immediately rather than waiting that out.
`scripts/check_contract.py` checks the two sides still agree on the collection,
the status values and that margin.

Finished jobs give up their working files after `ARTIFACT_RETENTION` (7 days by
default). The separated stems, per-line clips and uncompressed mix are the bulk
of a job's footprint and nothing reads them once it is done; the delivered dub,
the original upload and the transcript are kept. Failed jobs are never swept —
their checkpoints are worthless without the artifacts they name.

When a job reaches a terminal state the owner is notified in-app, since the
worker writes the outcome straight to Mongo and never calls the API.

## Status

All four services build and run. Register, login, plan selection and upload
work against the live API, and the worker claims a queued job and runs its
stages — verified on a 20-second clip with `language=ES`. The audio module's
three endpoints are covered by the route suite.

The pipeline has a test suite of its own now — the voice map, the timing
arithmetic, the composite branch, the queue's claim-and-lease behaviour, and
the resume-from-checkpoint path that everything else here rests on. See
[`pipeline-service/README.md`](pipeline-service/README.md#tests).

The Go API replaced the Express one in `backend/`. Its tests pass (models,
auth, routes, ws) and it seeds nothing on boot — run `scripts/seed.js` once, or
uploads are rejected with *"That language isn't available for dubbing."*

Deliberately absent, both CUDA-bound and out of reach on Intel integrated
graphics:

- **Voice cloning.** Speakers are told apart, not reproduced: diarization
  labels each line and each speaker gets a different preset voice from the
  language's pool. Nobody sounds like the original speaker.
- **Lip-sync.** See [`notebooks/`](notebooks/) — a Kaggle notebook that decides
  whether MuseTalk is worth integrating before any GPU spend.

Both are treated as absent stages rather than broken ones, so adding a GPU
later means implementing a stage, not restructuring.

## Running it

```bash
cp .env.example .env      # set JWT_SECRET at minimum
docker compose up -d

# Seed the catalog. The API validates every upload against it, so job
# creation returns 400 until this has run at least once. Idempotent.
docker compose exec -T mongo mongosh dubstudio --quiet < scripts/seed.js
```

That brings up `web` on :3000, `api` on :5000, and mongo on :27017. A new
account starts with no plan, so pick one before uploading — the UI does this,
or `POST /api/billing/change-plan` with `{"planKey":"starter"}`.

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

Most carry two or three interchangeable voices, so a recording with several
speakers in it comes out with several voices. **AR, DE, JA, KO and TR have
only one**: Piper publishes no second single-speaker checkpoint at the same
quality, and dropping to a `low` one would put an audibly worse voice in the
middle of a conversation. A multi-speaker recording dubbed into those five
comes out in a single voice.

Speaker separation needs `HF_TOKEN`. Without it every line is attributed to
one speaker, and every language behaves like the five above.

## Repository layout

```
frontend/         React app
pipeline-service/ Python queue worker — the five stages
notebooks/        Lip-sync evaluation (Kaggle GPU)
scripts/          check_contract.py, make_lipsync_sample.py
docs/             RESTRUCTURING.md — the phased migration plan
models/           ML weights, gitignored, fetched on first run
```
