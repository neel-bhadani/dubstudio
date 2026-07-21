import os
import tempfile
from fastapi import FastAPI, UploadFile, File, HTTPException
import whisper
from pyannote.audio import Pipeline

app = FastAPI(title="DubStudio Speech Understanding Service")

HF_TOKEN = os.getenv("HF_TOKEN")

whisper_model = None
diarization_pipeline = None


@app.on_event("startup")
def load_models():
    global whisper_model, diarization_pipeline
    whisper_model = whisper.load_model("base")

    if not HF_TOKEN:
        print("Warning: HF_TOKEN not set — diarization will not work")
        return

    diarization_pipeline = Pipeline.from_pretrained(
        "pyannote/speaker-diarization-3.1",
        use_auth_token=HF_TOKEN,
    )


@app.post("/transcribe-diarize")
async def transcribe_diarize(file: UploadFile = File(...)):
    if whisper_model is None:
        raise HTTPException(status_code=503, detail="Whisper model not loaded")
    if diarization_pipeline is None:
        raise HTTPException(status_code=503, detail="Diarization pipeline not loaded (check HF_TOKEN)")

    audio_bytes = await file.read()
    if len(audio_bytes) == 0:
        raise HTTPException(status_code=400, detail="Empty file")

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp.write(audio_bytes)
        tmp_path = tmp.name

    try:
        # 1. Diarization — who spoke when
        diarization = diarization_pipeline(tmp_path)
        speaker_segments = [
            {"speaker": speaker, "start": round(turn.start, 2), "end": round(turn.end, 2)}
            for turn, _, speaker in diarization.itertracks(yield_label=True)
        ]

        # 2. Transcription — what was said, with word-level timestamps
        transcription = whisper_model.transcribe(tmp_path, word_timestamps=False)
        transcript_segments = [
            {"start": round(seg["start"], 2), "end": round(seg["end"], 2), "text": seg["text"].strip()}
            for seg in transcription["segments"]
        ]

        # 3. Merge: assign each transcript segment to whichever speaker overlaps it most
        merged = []
        for seg in transcript_segments:
            best_speaker = None
            best_overlap = 0
            for sp in speaker_segments:
                overlap = min(seg["end"], sp["end"]) - max(seg["start"], sp["start"])
                if overlap > best_overlap:
                    best_overlap = overlap
                    best_speaker = sp["speaker"]
            merged.append({
                "speaker": best_speaker or "UNKNOWN",
                "start": seg["start"],
                "end": seg["end"],
                "text": seg["text"],
            })

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Processing failed: {str(e)}")
    finally:
        os.remove(tmp_path)

    return {
        "language": transcription.get("language", "unknown"),
        "segments": merged,
    }


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "whisper_loaded": whisper_model is not None,
        "diarization_loaded": diarization_pipeline is not None,
    }