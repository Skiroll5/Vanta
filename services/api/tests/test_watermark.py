"""The watermark logic, without a GPU or a database: every claim the README makes about it, as a test.

  payload   the 16-bit header survives a round trip, and the checksum catches any single flipped bit
  clock     a leak that was sped up or trimmed is put back on the master's timeline; noise is not
  tag vote  a watermarked leak's video tag stands out; random checksum passes do not, and the vote says why
  codebook  127 codes per course, any two differ in at least 6 positions, the same seed gives the same codes
  verdict   the right person is named on clean evidence, and nobody is named when the evidence is too thin
            or the leaker is not on the list
"""
from types import SimpleNamespace

import numpy as np
import pytest
from core import attribute, clock, payload
from core.config import LOCK_FRACTION, SEGMENT_SEC

from codebook import CODES_PER_COURSE, MIN_DISTANCE, code_for, course_codes, lexicode, variant
from verdict import verdict

# --- payload -------------------------------------------------------------------------------------------


@pytest.mark.parametrize("variant_b", [False, True])
def test_header_round_trip(variant_b):
    for position in range(16):
        for tag in range(16):
            bits = payload.encode(position, tag, variant_b)
            assert len(bits) == 16
            assert payload.decode_header(bits) == payload.Header(position, tag, True)


def test_checksum_catches_any_single_flipped_bit():
    bits = payload.encode(position=5, tag=11, variant_b=False)
    for i in range(11):  # position, tag and checksum bits; the last 5 are the variant, not checked
        flipped = bits.copy()
        flipped[i] ^= 1
        assert not payload.decode_header(flipped).crc_ok


def test_variant_score_sign():
    header = [0.5] * 11
    assert payload.variant_score(header + [0.9] * 5) > 0   # variant bits read as 1: variant B
    assert payload.variant_score(header + [0.1] * 5) < 0   # read as 0: variant A


# --- clock ---------------------------------------------------------------------------------------------


def leak_windows(rate, offset, seconds=60, step=0.5):
    """(times, positions) of the windows of a leak played at `rate`, starting `offset` s into the master."""
    t = np.arange(0, seconds, step)
    positions = (np.floor((offset + rate * t) / SEGMENT_SEC) % 16).astype(int)
    return t, positions


@pytest.mark.parametrize("rate, offset", [(1.0, 13.0), (1.1, 7.0), (0.8, 20.5)])
def test_clock_recovers_speed_and_start(rate, offset):
    t, positions = leak_windows(rate, offset)
    fit = clock.fit(t, positions)
    assert fit.locked
    assert fit.rate == pytest.approx(rate, abs=0.01)
    # every window clearly inside a segment is put back at the right code position
    assert all(fit.position(x) == p for x, p in zip(t, positions, strict=True) if fit.interior(x))


def test_clock_does_not_lock_on_noise():
    rng = np.random.default_rng(0)
    t = np.arange(0, 60, 0.5)
    fit = clock.fit(t, rng.integers(0, 16, len(t)))
    assert not fit.locked
    assert fit.matches < LOCK_FRACTION * len(t)


def test_clock_needs_a_few_windows():
    assert not clock.fit([0.5, 1.0], [0, 0]).locked


# --- tag vote ------------------------------------------------------------------------------------------


def windows_with_tags(tags):
    """Windows whose checksum passed, carrying these video tags (all vote_tag looks at)."""
    return [SimpleNamespace(crc_ok=True, header=SimpleNamespace(tag=t)) for t in tags]


def test_tag_vote_finds_the_watermark():
    rng = np.random.default_rng(1)
    vote = attribute.vote_tag(windows_with_tags([7] * 40 + list(rng.integers(0, 16, 20))))
    assert vote["tag"] == vote["best_tag"] == 7
    assert vote["votes"] >= vote["needed"] and vote["valid"] == 60


def test_tag_vote_ignores_chance_and_says_why():
    rng = np.random.default_rng(2)  # what a recording without a watermark gives: random tags
    vote = attribute.vote_tag(windows_with_tags(rng.integers(0, 16, 60)))
    assert vote["tag"] is None and vote["best_tag"] is not None
    assert vote["votes"] < vote["needed"] and vote["valid"] == 60
    assert attribute.vote_tag([])["tag"] is None


# --- codebook ------------------------------------------------------------------------------------------


def test_codebook_size():
    assert len(lexicode()) == 128
    assert CODES_PER_COURSE == 127
    assert 0 not in course_codes("course-a")  # nobody gets the all-A stream


def test_any_two_codes_are_far_apart():
    words = course_codes("course-a")
    for i, a in enumerate(words):
        for b in words[i + 1:]:
            assert (a ^ b).bit_count() >= MIN_DISTANCE


def test_codes_are_fixed_per_course_and_shuffled_between_courses():
    assert course_codes("course-a") == course_codes("course-a")
    assert course_codes("course-a") != course_codes("course-b")
    assert sorted(course_codes("course-a")) == sorted(course_codes("course-b"))  # same table, other order


def test_code_bits_and_variant():
    word = course_codes("course-a")[3]
    code = code_for("course-a", 3)
    assert int("".join(map(str, code)), 2) == word  # first bit = most significant
    assert [variant(code, k) for k in range(16)] == [variant(code, k + 16) for k in range(16)]
    assert all(variant(code, k) == "AB"[code[k]] for k in range(16))


# --- verdict -------------------------------------------------------------------------------------------

COURSE = "course-a"
PEOPLE = [f"person{i}" for i in range(10)]
CODES = np.array([code_for(COURSE, i) for i in range(10)])


def evidence_from(code, strength=4.0):
    """llr as Modal would measure it from a clean leak of this code: + for B, - for A."""
    return (2 * np.array(code) - 1) * strength


def test_names_the_right_person():
    result = verdict(evidence_from(CODES[3]), range(16), CODES, PEOPLE)
    assert result["verdict"] == "IDENTIFIED"
    assert result["student"] == "person3"
    assert result["match"] == [16, 16]


def test_too_few_positions_observed():
    # Only 2 positions seen: fewer than K_MIN (3) can tell the best code from the runner-up
    result = verdict(evidence_from(CODES[3]), [0, 1], CODES, PEOPLE)
    assert result["verdict"] == "INCONCLUSIVE"


def test_leaker_not_on_the_list():
    # The leaker's code (index 50) is not among the candidates, as for a recording of another course's
    # lecture that carries the same tag. The closest code still differs in at least 6 of 16 positions,
    # below the 80% match, so nobody is named.
    result = verdict(evidence_from(code_for(COURSE, 50)), range(16), CODES, PEOPLE)
    assert result["verdict"] == "INCONCLUSIVE"
    assert result["match"][0] <= 16 - MIN_DISTANCE


def test_single_candidate_must_match_on_its_own():
    one = CODES[:1]
    assert verdict(evidence_from(CODES[0]), range(16), one, PEOPLE[:1])["verdict"] == "IDENTIFIED"
    assert verdict(evidence_from(CODES[1]), range(16), one, PEOPLE[:1])["verdict"] == "INCONCLUSIVE"
