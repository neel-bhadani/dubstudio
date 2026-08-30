"""Timing: the budget stage 3 hands each line, and the stretch stage 4 applies.

This is where a dub is won or lost. A translated line rarely takes as long to
say as the line it came from, so every line carries a slot and a stretch rate,
and both ends of that calculation are clamped.
"""

import pytest

from pipeline import config
from pipeline.stages.synthesize import _overran, _rate, _speakers_in
from pipeline.stages.translate import _budget


def seg(start, end, **extra):
    return {"start": start, "end": end, **extra}


# ── the budget ────────────────────────────────────────────────────────────

def test_a_line_may_borrow_most_of_the_pause_after_it():
    # 2s of speech, then a 1s pause. The line may take 70% of the pause.
    segments = _budget([seg(0.0, 2.0), seg(3.0, 4.0)])
    assert segments[0]["spoken"] == 2.0
    assert segments[0]["slot"] == pytest.approx(2.7)


def test_borrowed_silence_is_capped_so_lines_do_not_run_together():
    # A 30-second pause does not buy a 21-second slot.
    segments = _budget([seg(0.0, 2.0), seg(32.0, 33.0)])
    assert segments[0]["slot"] == pytest.approx(3.0)  # 2.0 + the 1.0s cap


def test_back_to_back_lines_get_no_slack():
    segments = _budget([seg(0.0, 2.0), seg(2.0, 3.0)])
    assert segments[0]["slot"] == pytest.approx(2.0)


def test_overlapping_lines_do_not_produce_a_negative_budget():
    """Whisper segments can overlap slightly; a negative gap must not shorten
    the slot below the line's own length."""
    segments = _budget([seg(0.0, 2.0), seg(1.5, 3.0)])
    assert segments[0]["slot"] == pytest.approx(2.0)


def test_the_last_line_gets_a_fixed_half_second_of_room():
    segments = _budget([seg(0.0, 2.0)])
    assert segments[0]["slot"] == pytest.approx(2.35)  # 2.0 + 0.7 * 0.5


# ── the stretch ───────────────────────────────────────────────────────────

def test_a_line_that_already_fits_is_not_touched():
    assert _rate(2.0, 2.0) == pytest.approx(1.0)


def test_a_long_line_is_sped_up_to_the_ceiling_and_no_further():
    # Twice as long as its slot would need 2.0x, which is not speech any more.
    assert _rate(4.0, 2.0) == pytest.approx(config.MAX_RATE)


def test_a_short_line_is_slowed_only_to_the_floor():
    assert _rate(1.0, 4.0) == pytest.approx(config.MIN_RATE)


def test_a_moderate_mismatch_passes_through_unclamped():
    rate = _rate(2.2, 2.0)
    assert config.MIN_RATE < rate < config.MAX_RATE
    assert rate == pytest.approx(1.1)


@pytest.mark.parametrize("duration,slot", [(2.0, 0.0), (2.0, -1.0), (0.0, 2.0)])
def test_a_degenerate_budget_does_not_divide_by_zero(duration, slot):
    assert _rate(duration, slot) == 1.0


# ── the overrun signal ────────────────────────────────────────────────────

def test_a_line_needing_more_than_the_ceiling_counts_as_an_overrun():
    assert _overran(4.0, 2.0) is True


def test_a_line_exactly_at_the_ceiling_is_not_an_overrun():
    assert _overran(config.MAX_RATE * 2.0, 2.0) is False


def test_a_comfortable_line_is_not_an_overrun():
    assert _overran(2.0, 2.0) is False
    assert _overran(1.0, 4.0) is False


@pytest.mark.parametrize("duration,slot", [(2.0, 0.0), (0.0, 2.0)])
def test_a_degenerate_budget_is_not_reported_as_an_overrun(duration, slot):
    assert _overran(duration, slot) is False


def test_the_clamp_and_the_overrun_signal_agree():
    """The two are the same threshold seen from either side: anything the
    clamp had to cap is, by definition, a line that overruns."""
    for duration in (0.5, 1.0, 2.0, 2.6, 3.0, 5.0):
        capped = _rate(duration, 2.0) == pytest.approx(config.MAX_RATE)
        assert capped == _overran(duration, 2.0) or duration / 2.0 == config.MAX_RATE


# ── who is in the recording ───────────────────────────────────────────────

def test_the_speaker_list_is_read_from_the_translation():
    assert _speakers_in({"speakers": ["SPEAKER_01", "SPEAKER_00"], "segments": []}) == [
        "SPEAKER_01", "SPEAKER_00"
    ]


def test_speakers_are_recovered_from_the_segments_when_not_listed():
    """A translation.json written before stage 3 recorded a speaker list still
    has to work on resume."""
    translation = {"segments": [
        {"speaker": "SPEAKER_01"}, {"speaker": "SPEAKER_00"}, {"speaker": "SPEAKER_01"},
    ]}
    assert _speakers_in(translation) == ["SPEAKER_00", "SPEAKER_01"]


def test_segments_with_no_speaker_at_all_fall_back_to_one():
    assert _speakers_in({"segments": [{"text": "hello"}]}) == ["SPEAKER_00"]
    assert _speakers_in({"segments": []}) == ["SPEAKER_00"]
