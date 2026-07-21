import os
import tempfile
from fastapi import FastAPI, UploadFile, File, HTTPException
import demucs.separate

app = FastAPI(title="DubStudio Audio Separation Service")

OUTPUT_DIR = "/app/output"
os.makedirs(OUTPUT_DIR, exist_ok=True)


@app.post("/separate")
async def separate_audio(file: UploadFile = File(...)):
    audio_bytes = await file.read()
    if len(audio_bytes) == 0:
        raise HTTPException(status_code=400, detail="Empty file")

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp.write(audio_bytes)
        tmp_path = tmp.name

    try:
        demucs.separate.main(["--two-stems", "vocals", "-o", OUTPUT_DIR, tmp_path])
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Separation failed: {str(e)}")
    finally:
        os.remove(tmp_path)

    base_name = os.path.splitext(os.path.basename(tmp_path))[0]
    vocals_path = f"{OUTPUT_DIR}/htdemucs/{base_name}/vocals.wav"
    background_path = f"{OUTPUT_DIR}/htdemucs/{base_name}/no_vocals.wav"

    if not os.path.exists(vocals_path):
        raise HTTPException(status_code=500, detail="Separation produced no output")

    return {"vocals_path": vocals_path, "background_path": background_path}


@app.get("/health")
async def health():
    return {"status": "ok"}