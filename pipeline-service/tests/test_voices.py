"""The language map.

Every failure this file catches is one that would otherwise surface an hour
into a job, or — worse — at upload time for a language the worker cannot
actually speak.
"""

import re
from pathlib import Path

import pytest

from pipeline import voices

SEED = Path(__file__).resolve().parent.parent.parent / "scripts" / "seed.js"


def test_every_catalogued_language_resolves():
    for code in voices.VOICES:
        assert voices.resolve(code).piper


def test_resolve_is_case_insensitive():
    # The API upper-cases on the way in, but the worker resolves whatever the
    # job document happens to hold.
    assert voices.resolve("es") is voices.resolve("ES")


@pytest.mark.parametrize("code", ["XX", "", None, "E", "ESP"])
def test_unsupported_language_is_refused_by_name(code):
    with pytest.raises(ValueError) as err:
        voices.resolve(code)
    # The message has to name what *is* supported: this is what the worker
    # raises before spending an hour on separation.
    assert "ES" in str(err.value)


def test_voice_url_maps_a_checkpoint_id_to_its_repo_path():
    onnx, cfg = voices.voice_url("es_ES-davefx-medium")
    assert onnx.endswith("/es/es_ES/davefx/medium/es_ES-davefx-medium.onnx")
    assert cfg == onnx + ".json"


def test_every_voice_id_is_shaped_for_the_download_path():
    """A checkpoint id that doesn't split into locale-speaker-quality builds a
    URL that 404s at synthesis time, after four stages have already run."""
    for code, voice in voices.VOICES.items():
        locale, speaker, quality = voice.piper.split("-", 2)
        assert "_" in locale, f"{code}: {voice.piper} has no locale"
        assert speaker and quality, f"{code}: {voice.piper} is incomplete"
        onnx, _ = voices.voice_url(voice.piper)
        assert onnx.startswith("https://huggingface.co/rhasspy/piper-voices/")


def test_every_nllb_token_is_well_formed():
    """NLLB rejects an unknown target token, which fails the translate stage
    for that language only — invisible until someone picks it."""
    for code, voice in voices.VOICES.items():
        assert re.fullmatch(r"[a-z]{3}_[A-Z][a-z]{3}", voice.nllb), f"{code}: {voice.nllb}"


def test_source_token_defaults_to_english():
    assert voices.source_token("fr") == "fra_Latn"
    assert voices.source_token("FR") == "fra_Latn"
    # Whisper can detect a language the map doesn't carry; translation should
    # still run rather than crash on a KeyError.
    assert voices.source_token("cy") == "eng_Latn"
    assert voices.source_token(None) == "eng_Latn"
    assert voices.source_token("") == "eng_Latn"


def _seed_catalog() -> dict[str, str]:
    """The [code, name, piper id] table the seed script writes."""
    block = re.search(r"const CATALOG = \[(.*?)\n\];", SEED.read_text(), re.S)
    assert block, "could not find CATALOG in seed.js"
    return {
        code: piper
        for code, _name, piper in re.findall(
            r'\[\s*"(\w+)",\s*"([^"]+)",\s*"([^"]+)"\s*\]', block.group(1)
        )
    }


def test_seeded_catalog_matches_the_voice_map():
    """seed.js and voices.py are kept in step by hand, and nothing else checks
    it. Drift means the API offers a language at upload that the worker then
    refuses — the user is charged a credit for a job that cannot run."""
    seeded = _seed_catalog()
    assert seeded, "seed.js catalog parsed empty"

    assert set(seeded) == set(voices.VOICES), (
        f"only in seed.js: {sorted(set(seeded) - set(voices.VOICES))}; "
        f"only in voices.py: {sorted(set(voices.VOICES) - set(seeded))}"
    )
    for code, piper in seeded.items():
        assert piper == voices.VOICES[code].piper, (
            f"{code}: seed.js says {piper}, voices.py says {voices.VOICES[code].piper}"
        )


# ── the voice pool, and who gets which voice ──────────────────────────────

def test_the_pool_leads_with_the_stock_voice():
    for code, voice in voices.VOICES.items():
        assert voices.voice_pool(code)[0] == voice.piper, code


def test_no_language_lists_the_same_voice_twice():
    """A duplicate would silently give two speakers the same voice while
    appearing to give them different ones."""
    for code in voices.VOICES:
        pool = voices.voice_pool(code)
        assert len(pool) == len(set(pool)), f"{code}: {pool}"


def test_every_voice_in_every_pool_is_downloadable_and_medium_quality():
    """Mixing a `low` checkpoint into a pool puts an audibly worse voice in
    the middle of a conversation — worse than reusing one voice."""
    for code in voices.VOICES:
        for piper_id in voices.voice_pool(code):
            assert piper_id.endswith("-medium"), f"{code}: {piper_id}"
            onnx, _ = voices.voice_url(piper_id)
            assert onnx.startswith("https://huggingface.co/rhasspy/piper-voices/")


def test_single_voice_languages_are_exactly_those_without_alternates():
    assert set(voices.SINGLE_VOICE) == {
        code for code, v in voices.VOICES.items() if not v.alternates
    }


def test_two_speakers_get_two_voices():
    assigned = voices.assign_speakers(["SPEAKER_00", "SPEAKER_01"], "ES")
    assert len(set(assigned.values())) == 2


def test_speakers_are_assigned_in_a_stable_order():
    """A resumed job must not swap the voices around halfway through, and the
    same recording dubbed twice should sound the same."""
    a = voices.assign_speakers(["SPEAKER_01", "SPEAKER_00"], "EN")
    b = voices.assign_speakers(["SPEAKER_00", "SPEAKER_01"], "EN")
    assert a == b
    assert a["SPEAKER_00"] == voices.VOICES["EN"].piper


def test_more_speakers_than_voices_wraps_rather_than_failing():
    speakers = [f"SPEAKER_{i:02d}" for i in range(7)]
    assigned = voices.assign_speakers(speakers, "EN")
    assert set(assigned) == set(speakers)
    assert set(assigned.values()) == set(voices.voice_pool("EN"))


def test_a_single_voice_language_gives_everyone_the_same_voice():
    """The honest outcome for AR, DE, JA, KO and TR — no second medium
    checkpoint exists to give anyone."""
    assigned = voices.assign_speakers(["SPEAKER_00", "SPEAKER_01"], "TR")
    assert set(assigned.values()) == {voices.VOICES["TR"].piper}


def test_no_diarization_collapses_to_the_stock_voice():
    """Without HF_TOKEN every line is SPEAKER_00, and the result has to be
    exactly the old single-voice behaviour."""
    assert voices.assign_speakers(["SPEAKER_00"], "ES") == {
        "SPEAKER_00": voices.VOICES["ES"].piper
    }
    assert voices.assign_speakers([], "ES") == {"SPEAKER_00": voices.VOICES["ES"].piper}


def test_assigning_for_an_unknown_language_still_refuses():
    with pytest.raises(ValueError):
        voices.assign_speakers(["SPEAKER_00"], "XX")
