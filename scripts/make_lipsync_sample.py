#!/usr/bin/env python3
"""Package a lip-sync test sample for the Kaggle notebook.

Point it at a finished job directory and it pulls out the two files
notebooks/musetalk_kaggle.ipynb looks for — the source video and the dubbed
vocal track — trimmed to the same window so they line up.

    python3 scripts/make_lipsync_sample.py data/jobs/<job-id>
    python3 scripts/make_lipsync_sample.py some_video.mp4 --start 30 --seconds 20

The output directory is what you upload to Kaggle as a Dataset. Keep it short:
MuseTalk runtime scales linearly with clip length, and 15 seconds is plenty to
judge quality.
"""

import argparse
import shutil
import subprocess
import sys
from pathlib import Path


def need_ffmpeg() -> None:
    missing = [t for t in ("ffmpeg", "ffprobe") if shutil.which(t) is None]
    if missing:
        sys.exit(
            f"{', '.join(missing)} not found. Install it first:\n"
            "    sudo apt-get install -y ffmpeg"
        )


def run(cmd: list[str]) -> None:
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        sys.exit(f"{cmd[0]} failed:\n{proc.stderr[-2000:]}")


def resolve_inputs(target: Path) -> tuple[Path, Path | None]:
    """Return (source video, dubbed vocals) for a job dir or a bare video."""
    if target.is_file():
        return target, None

    if not target.is_dir():
        sys.exit(f"no such file or directory: {target}")

    # A job directory as the worker lays it out. The source keeps whatever
    # extension it was uploaded with, so match on stem rather than name.
    sources = [
        p for p in target.iterdir()
        if p.stem == "source" and p.suffix.lower() in {".mp4", ".mov", ".mkv", ".webm"}
    ]
    if not sources:
        sys.exit(
            f"{target} has no source video. Expected source.mp4 (or .mov/.mkv/.webm)\n"
            "alongside dubbed_vocals.wav — is this a completed job directory?"
        )

    dubbed = target / "dubbed_vocals.wav"
    if not dubbed.exists():
        print(f"warning: {dubbed.name} missing — the notebook will generate a dub instead")
        dubbed = None
    return sources[0], dubbed


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("target", type=Path, help="a job directory, or any video file")
    ap.add_argument("--start", type=float, default=0.0, help="seconds into the source")
    ap.add_argument("--seconds", type=float, default=15.0, help="clip length")
    ap.add_argument("-o", "--out", type=Path, default=Path("lipsync-sample"),
                    help="output directory to upload as a Kaggle Dataset")
    args = ap.parse_args()

    need_ffmpeg()
    source, dubbed = resolve_inputs(args.target)
    args.out.mkdir(parents=True, exist_ok=True)

    # 25fps and a 720p cap match what the notebook expects; doing it here
    # means uploading megabytes instead of gigabytes.
    clip = args.out / "clip.mp4"
    run([
        "ffmpeg", "-y", "-loglevel", "error",
        "-ss", str(args.start), "-t", str(args.seconds), "-i", str(source),
        "-r", "25", "-vf", "scale=-2:'min(720,ih)'",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
        "-c:a", "aac", "-ar", "16000", "-ac", "1",
        str(clip),
    ])
    print(f"wrote {clip}  ({clip.stat().st_size / 1e6:.1f} MB)")

    if dubbed:
        # Same window as the video, or the mouth will sync to the wrong words.
        wav = args.out / "dubbed_vocals.wav"
        run([
            "ffmpeg", "-y", "-loglevel", "error",
            "-ss", str(args.start), "-t", str(args.seconds), "-i", str(dubbed),
            "-ar", "16000", "-ac", "1", str(wav),
        ])
        print(f"wrote {wav}  ({wav.stat().st_size / 1e6:.1f} MB)")

    print(f"\nUpload {args.out}/ to kaggle.com/datasets, then attach it to the notebook.")


if __name__ == "__main__":
    main()
