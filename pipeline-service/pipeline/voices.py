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
    # Further checkpoints for the same language, so a conversation with two
    # speakers in it comes out as two voices rather than one person reading
    # both parts. Stage 2 diarizes; this is what stage 4 does with the result.
    #
    # Every entry is `medium` quality and single-speaker, like the primary.
    # Mixing in a `low` checkpoint would put an audibly worse voice in the
    # middle of a conversation, which is worse than repeating one voice — so
    # languages with no medium alternative simply have none listed.
    alternates: tuple[str, ...] = ()


# Keyed by the two-letter code the backend seeds in Language.code.
# The first id is the language's stock voice, and is what scripts/seed.js
# offers in the catalogue. The alternates are internal to the pipeline.
VOICES: dict[str, Voice] = {
    # es_MX rather than a second es_ES: the only other single-speaker Spanish
    # at this quality. A regional shift between speakers reads as two people,
    # which is the point.
    "ES": Voice("es_ES-davefx-medium", "spa_Latn", "Spanish", ("es_MX-ald-medium",)),
    "FR": Voice("fr_FR-siwis-medium", "fra_Latn", "French", ("fr_FR-tom-medium",)),
    # German's only medium alternatives are multi-speaker checkpoints, which
    # need a speaker id this stage doesn't pass. One voice for now.
    "DE": Voice("de_DE-thorsten-medium", "deu_Latn", "German"),
    "IT": Voice("it_IT-paola-medium", "ita_Latn", "Italian", ("it_IT-serena-medium",)),
    "PT": Voice("pt_BR-faber-medium", "por_Latn", "Portuguese",
                ("pt_BR-cadu-medium", "pt_BR-jeff-medium")),
    "JA": Voice("ja_JA-hi_fi_captain-medium", "jpn_Jpan", "Japanese"),
    "KO": Voice("ko_KR-kss-medium", "kor_Hang", "Korean"),
    "ZH": Voice("zh_CN-huayan-medium", "zho_Hans", "Mandarin Chinese",
                ("zh_CN-chaowen-medium", "zh_CN-xiao_ya-medium")),
    "HI": Voice("hi_IN-pratham-medium", "hin_Deva", "Hindi",
                ("hi_IN-priyamvada-medium", "hi_IN-rohan-medium")),
    "AR": Voice("ar_JO-kareem-medium", "arb_Arab", "Arabic"),
    "NL": Voice("nl_NL-pim-medium", "nld_Latn", "Dutch",
                ("nl_NL-alex-medium", "nl_BE-nathalie-medium")),
    "TR": Voice("tr_TR-dfki-medium", "tur_Latn", "Turkish"),
    "EN": Voice("en_US-lessac-medium", "eng_Latn", "English",
                ("en_US-ryan-medium", "en_US-amy-medium")),
}

# Languages with no second voice: a multi-speaker recording dubbed into one of
# these comes out in a single voice. Named here so the limitation is visible
# rather than discovered.
SINGLE_VOICE = tuple(sorted(c for c, v in VOICES.items() if not v.alternates))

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


def voice_pool(code: str) -> list[str]:
    """Every checkpoint available for a language, stock voice first."""
    voice = resolve(code)
    return [voice.piper, *voice.alternates]


def assign_speakers(speakers, code: str) -> dict[str, str]:
    """Give each diarized speaker a checkpoint of their own.

    Sorted and round-robin, so it is deterministic: the same recording dubbed
    twice assigns the same voice to the same speaker, and a resumed job does
    not change voices halfway through.

    More speakers than voices wraps. Two people sharing a voice is a worse
    result than two voices, but a better one than failing the job — and for
    the languages in SINGLE_VOICE it is the only available outcome.
    """
    pool = voice_pool(code)
    ordered = sorted(set(speakers)) or ["SPEAKER_00"]
    return {speaker: pool[i % len(pool)] for i, speaker in enumerate(ordered)}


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
