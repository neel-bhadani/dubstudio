import os
import shutil
import asyncio
import tempfile
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.responses import FileResponse
from starlette.background import BackgroundTask

app = FastAPI(title="DubStudio Lip Sync Service")

WAV2LIP_DIR = "wav2lip_src"
CHECKPOINT_PATH = "checkpoints/wav2lip_gan.pth"
checkpoint_ready = os.path.exists(CHECKPOINT_PATH)


@app.get("/health")
async def health():
    return {"status": "ok", "checkpoint_loaded": checkpoint_ready}


@app.post("/lipsync")
async def lipsync(video: UploadFile = File(...), audio: UploadFile = File(...)):
    if not checkpoint_ready:
        raise HTTPException(status_code=503, detail="wav2lip_gan.pth missing — mount it into /app/checkpoints")

    work_dir = tempfile.mkdtemp()
    video_path = os.path.join(work_dir, "input.mp4")
    audio_path = os.path.join(work_dir, "input.wav")
    output_path = os.path.join(work_dir, "output.mp4")

    with open(video_path, "wb") as f:
        f.write(await video.read())
    with open(audio_path, "wb") as f:
        f.write(await audio.read())

    try:
        synced = await _run_wav2lip(video_path, audio_path, output_path)
        if not synced:
            # graceful degradation: no face detected — mux the dubbed audio
            # over the original video without touching any pixels
            await _mux_audio_passthrough(video_path, audio_path, output_path)
        return FileResponse(
            output_path,
            media_type="video/mp4",
            filename="lipsynced.mp4",
            background=BackgroundTask(shutil.rmtree, work_dir, ignore_errors=True),
        )
    except Exception as e:
        shutil.rmtree(work_dir, ignore_errors=True)
        raise HTTPException(status_code=500, detail=f"Lip sync failed: {str(e)}")


async def _run_wav2lip(video_path: str, audio_path: str, output_path: str) -> bool:
    """Runs Wav2Lip's inference.py as a subprocess. Returns False instead of
    raising when no face is detected, so the caller can fall back to
    passthrough rather than failing the whole segment."""
    cmd = [
        "python", "inference.py",
        "--checkpoint_path", os.path.abspath(CHECKPOINT_PATH),
        "--face", os.path.abspath(video_path),
        "--audio", os.path.abspath(audio_path),
        "--outfile", os.path.abspath(output_path),
    ]
    proc = await asyncio.create_subprocess_exec(
        *cmd, cwd=WAV2LIP_DIR,
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
    )
    stdout, stderr = await proc.communicate()

    if proc.returncode != 0:
        stderr_text = stderr.decode(errors="ignore")
        if "Face not detected" in stderr_text or "No faces detected" in stderr_text:
            return False
        raise RuntimeError(stderr_text[-2000:])
    return True


async def _mux_audio_passthrough(video_path: str, audio_path: str, output_path: str):
    cmd = [
        "ffmpeg", "-y",
        "-i", video_path, "-i", audio_path,
        "-c:v", "copy", "-map", "0:v:0", "-map", "1:a:0",
        "-shortest", output_path,
    ]
    proc = await asyncio.create_subprocess_exec(
        *cmd, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
    )
    _, stderr = await proc.communicate()
    if proc.returncode != 0:
        raise RuntimeError(stderr.decode(errors="ignore")[-2000:])