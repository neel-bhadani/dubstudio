"""Language -> Piper voice and NLLB code mapping.

Voice IDs below were verified against the rhasspy/piper-voices repo tree;
every one of them resolves to a `medium` quality checkpoint. Note that the
VOICES.md in the piper repo is out of date and omits ja/ko — the model repo
does carry both.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Voice:
    piper: str  # rhasspy/piper-voices checkpoint id
    nllb: str  # NLLB-200 target language token
    name: str


# Keyed by the two-letter code the backend seeds in Language.code.
VOICES: dict[str, Voice] = {
    "ES": Voice("es_ES-davefx-medium", "spa_Latn", "Spanish"),
    "FR": Voice("fr_FR-siwis-medium", "fra_Latn", "French"),
    "DE": Voice("de_DE-thorsten-medium", "deu_Latn", "German"),
    "IT": Voice("it_IT-paola-medium", "ita_Latn", "Italian"),
    "PT": Voice("pt_BR-faber-medium", "por_Latn", "Portuguese"),
    "JA": Voice("ja_JA-hi_fi_captain-medium", "jpn_Jpan", "Japanese"),
    "KO": Voice("ko_KR-kss-medium", "kor_Hang", "Korean"),
    "ZH": Voice("zh_CN-huayan-medium", "zho_Hans", "Mandarin Chinese"),
    "HI": Voice("hi_IN-pratham-medium", "hin_Deva", "Hindi"),
    "AR": Voice("ar_JO-kareem-medium", "arb_Arab", "Arabic"),
    "NL": Voice("nl_NL-pim-medium", "nld_Latn", "Dutch"),
    "TR": Voice("tr_TR-dfki-medium", "tur_Latn", "Turkish"),
    "EN": Voice("en_US-lessac-medium", "eng_Latn", "English"),
}

# Whisper's detected language is lowercase ISO-639-1; map it to an NLLB
# source token so translation knows what it's reading.
NLLB_SOURCE: dict[str, str] = {
    "en": "eng_Latn",
    "es": "spa_Latn",
    "fr": "fra_Latn",
    "de": "deu_Latn",
    "it": "ita_Latn",
    "pt": "por_Latn",
    "ja": "jpn_Jpan",
    "ko": "kor_Hang",
    "zh": "zho_Hans",
    "hi": "hin_Deva",
    "ar": "arb_Arab",
    "nl": "nld_Latn",
    "tr": "tur_Latn",
    "ru": "rus_Cyrl",
    "pl": "pol_Latn",
    "id": "ind_Latn",
    "vi": "vie_Latn",
}


def resolve(code: str) -> Voice:
    key = (code or "").upper()
    if key not in VOICES:
        raise ValueError(
            f"Unsupported target language {code!r}. Supported: {sorted(VOICES)}"
        )
    return VOICES[key]


def source_token(whisper_lang: str) -> str:
    """NLLB source token for a Whisper-detected language, defaulting to English."""
    return NLLB_SOURCE.get((whisper_lang or "en").lower(), "eng_Latn")


def voice_url(piper_id: str) -> tuple[str, str]:
    """(onnx_url, config_url) on the HF piper-voices repo for a voice id.

    `es_ES-davefx-medium` lives at `es/es_ES/davefx/medium/<id>.onnx`.
    """
    locale, speaker, quality = piper_id.split("-", 2)
    lang = locale.split("_")[0]
    base = (
        "https://huggingface.co/rhasspy/piper-voices/resolve/main/"
        f"{lang}/{locale}/{speaker}/{quality}/{piper_id}"
    )
    return f"{base}.onnx", f"{base}.onnx.json"
