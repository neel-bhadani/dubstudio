# Lip-sync evaluation

`musetalk_kaggle.ipynb` runs MuseTalk on a Kaggle GPU to answer one question
before any money or integration work is spent:

> Does MuseTalk produce lip-sync good enough to ship, **on our footage**?

This is deliberately a throwaway experiment, not a service. Nothing in the
pipeline depends on it. Kaggle gives 30 GPU-hours/week free, which is far more
than this needs.

## Why lip-sync isn't in `pipeline-service/`

MuseTalk and LatentSync are CUDA-only and want 6–10 GB of VRAM. The dev laptop
is an i5-10210U with Intel integrated graphics, so there is no local path at
all — see the *What this does not do* section of `../pipeline-service/README.md`.

If the notebook returns a **go**, lip-sync becomes a sixth stage that shells
out to a serverless GPU (Modal / RunPod) — the worker's staged, checkpointed
design already accommodates that without restructuring.

## Running it

1. **Prepare a sample.** With a finished job:

   ```bash
   python3 scripts/make_lipsync_sample.py data/jobs/<job-id>
   ```

   Or from any video, if you have no completed jobs yet:

   ```bash
   python3 scripts/make_lipsync_sample.py _archive/uploads/<file>.mp4 --start 30
   ```

   Needs `ffmpeg` locally (`sudo apt-get install -y ffmpeg`). Writes
   `lipsync-sample/` containing `clip.mp4` and, when available,
   `dubbed_vocals.wav`.

   You can skip this entirely — the notebook will clip a raw upload itself, and
   falls back to a public sample if nothing is attached.

2. **Upload `lipsync-sample/`** to kaggle.com/datasets as a new Dataset.

3. **Create a notebook** from `musetalk_kaggle.ipynb`, then in Settings:
   - **Accelerator → GPU T4 x2** (or P100)
   - **Internet → On** — off by default, and needs a phone-verified account.
     Nothing works without it.
   - **Add Input →** your dataset

4. **Run all.** Budget 40–60 minutes; most of it is the `mmcv` build.

## Choosing the audio

The notebook takes its driving audio from the first of these that applies:

| Priority | Source | What it tests |
|---|---|---|
| 1 | attached `dubbed_vocals.wav` | the real thing — actual Piper output and timing stretch |
| 2 | generated in-notebook | full `transcribe → translate → synthesize` using the same voice map as `pipeline/voices.py` (with `large-v3`, affordable on a GPU) |
| 3 | the clip's own audio | baseline. If a face can't be re-synced to its *own* audio, nothing downstream helps |

Set `TARGET_LANG` in cell 7 to pick the dub language.

## Known failure point

`mmcv` (via mmpose, for DWPose landmarks) has prebuilt wheels only for older
torch versions. On Kaggle's torch it usually falls back to a source build of
15–30 minutes, and sometimes fails outright.

If it fails, **do not spend an hour on it.** The question doesn't require you
to build mmcv yourself:

- Run MuseTalk's official HuggingFace Space on the same clip — same weights,
  same quality, no setup.
- Or evaluate **LatentSync**, which needs no mmlab stack at all. If it clears
  the bar, prefer it: one less fragile dependency in production.

Either way, score the result against the rubric in the notebook's last cell.

## Scoring

The final cell has the full rubric. The short version:

- **Blur or a visible seam** at the mouth or jawline → **no-go**. Users read it
  as fake instantly and no downstream work fixes it.
- **Clean image but poor phoneme timing** → try LatentSync. Different failure
  mode, plausibly a different outcome.
- **Clean and well-timed through head movement** → go; wrap it as a Modal
  function and add the stage.

Test the **worst** footage you realistically expect, not the best. That clip is
what decides whether this ships.
