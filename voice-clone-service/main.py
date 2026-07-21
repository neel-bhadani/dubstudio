import os
import tempfile
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.responses import FileResponse
from openvoice import se_extractor
from openvoice.api import ToneColorConverter
from melo.api import TTS

app = FastAPI(title="DubStudio Voice Cloning Service")

CKPT_CONVERTER = "checkpoints_v2/converter"
tone_color_converter = None
base_speaker_models = {}

# MeloTTS only natively supports these languages — Hindi/Arabic are NOT included.
SUPPORTED_LANGUAGES = ["EN", "ES", "FR", "ZH", "JP", "KR"]


@app.on_event("startup")
def load_models():
    global tone_color_converter, base_speaker_models
    tone_color_converter = ToneColorConverter(f"{CKPT_CONVERTER}/config.json", device="cpu")
    tone_color_converter.load_ckpt(f"{CKPT_CONVERTER}/checkpoint.pth")

    # Load only English at startup to keep things fast; others load on first use
    base_speaker_models["EN"] = TTS(language="EN", device="cpu")
    print(f"Voice cloning service ready. Supported languages: {SUPPORTED_LANGUAGES}")


@app.post("/clone-voice")
async def clone_voice(
    reference_audio: UploadFile = File(...),
    text: str = Form(...),
    language: str = Form("EN"),
):
    if tone_color_converter is None:
        raise HTTPException(status_code=503, detail="Models not loaded")

    lang_key = language.upper()
    if lang_key not in SUPPORTED_LANGUAGES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported language: {language}. Supported: {SUPPORTED_LANGUAGES}"
        )

    if lang_key not in base_speaker_models:
        base_speaker_models[lang_key] = TTS(language=lang_key, device="cpu")
    tts_model = base_speaker_models[lang_key]

    ref_bytes = await reference_audio.read()
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as ref_tmp:
        ref_tmp.write(ref_bytes)
        ref_path = ref_tmp.name

    base_output_path = tempfile.mktemp(suffix=".wav")
    final_output_path = tempfile.mktemp(suffix=".wav")

    try:
        target_se, _ = se_extractor.get_se(ref_path, tone_color_converter, vad=True)

        speaker_ids = tts_model.hps.data.spk2id
        speaker_key = list(speaker_ids.keys())[0]
        tts_model.tts_to_file(text, speaker_ids[speaker_key], base_output_path, speed=1.0)

        source_se = torch_load_source_se(lang_key)
        tone_color_converter.convert(
            audio_src_path=base_output_path,
            src_se=source_se,
            tgt_se=target_se,
            output_path=final_output_path,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Voice cloning failed: {str(e)}")
    finally:
        os.remove(ref_path)
        if os.path.exists(base_output_path):
            os.remove(base_output_path)

    return FileResponse(final_output_path, media_type="audio/wav", filename="cloned_speech.wav")


def torch_load_source_se(lang_key):
    import os
    import torch

    lang_lower = lang_key.lower()
    candidates = [
        f"checkpoints_v2/base_speakers/ses/{lang_lower}.pth",
        f"checkpoints_v2/base_speakers/ses/{lang_lower}-default.pth",
    ]

    for path in candidates:
        if os.path.exists(path):
            return torch.load(path, map_location="cpu")

    raise FileNotFoundError(
        f"No base speaker embedding found for '{lang_key}'. Tried: {candidates}"
    )


@app.get("/health")
async def health():
    return {"status": "ok", "model_loaded": tone_color_converter is not None, "supported_languages": SUPPORTED_LANGUAGES}