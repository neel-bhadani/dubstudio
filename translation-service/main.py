import os
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import List, Optional
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

app = FastAPI(title="DubStudio Translation Service")

MODEL_NAME = "facebook/nllb-200-distilled-600M"
tokenizer = None
model = None

# Maps simple language codes (as already used elsewhere in your app, e.g. job.language)
# to NLLB's Flores-200 codes. Add more as you support more target languages.
LANGUAGE_MAP = {
    "en": "eng_Latn",
    "hi": "hin_Deva",
    "ar": "arb_Arab",
    "es": "spa_Latn",
    "fr": "fra_Latn",
    "de": "deu_Latn",
    "pt": "por_Latn",
    "ru": "rus_Cyrl",
    "ja": "jpn_Jpan",
    "zh": "zho_Hans",
}


@app.on_event("startup")
def load_model():
    global tokenizer, model
    tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME)
    model = AutoModelForSeq2SeqLM.from_pretrained(MODEL_NAME)


class Segment(BaseModel):
    speaker: str
    start: float
    end: float
    text: str


class TranslateRequest(BaseModel):
    segments: List[Segment]
    source_language: Optional[str] = "en"
    target_language: str


def to_nllb_code(simple_code: str) -> str:
    code = LANGUAGE_MAP.get(simple_code.lower())
    if not code:
        raise HTTPException(status_code=400, detail=f"Unsupported language code: {simple_code}")
    return code


@app.post("/translate")
async def translate(req: TranslateRequest):
    if model is None:
        raise HTTPException(status_code=503, detail="Translation model not loaded")

    src_code = to_nllb_code(req.source_language)
    tgt_code = to_nllb_code(req.target_language)

    tokenizer.src_lang = src_code
    translated_segments = []

    for seg in req.segments:
        if not seg.text.strip():
            translated_segments.append({**seg.dict(), "translated_text": ""})
            continue

        inputs = tokenizer(seg.text, return_tensors="pt")
        forced_bos_token_id = tokenizer.convert_tokens_to_ids(tgt_code)
        generated = model.generate(**inputs, forced_bos_token_id=forced_bos_token_id, max_length=256)
        translated_text = tokenizer.batch_decode(generated, skip_special_tokens=True)[0]

        translated_segments.append({**seg.dict(), "translated_text": translated_text})

    return {
        "source_language": req.source_language,
        "target_language": req.target_language,
        "segments": translated_segments,
    }


@app.get("/health")
async def health():
    return {"status": "ok", "model_loaded": model is not None}