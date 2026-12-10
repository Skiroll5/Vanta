"""Student codes: 16 bits each, any two codes differ in at least 6 positions.

Built as a lexicode: walk all 16-bit words in order and keep a word if it is far enough from every
kept word (128 words). Word 0 (all A) is reserved for staff, so students get the other 127.
Deterministic, so the forensic step rebuilds the identical table. Each course shuffles the student
table with a secret permutation (seeded from WATERMARK_SEED and the course id), so without the seed
nobody can work out which code a student has. Only this API holds the seed.
"""
import hashlib
import hmac
import random
from functools import cache

from config import WATERMARK_SEED

CODE_LEN = 16
MIN_DISTANCE = 6


@cache  # built once (a fraction of a second), then reused
def lexicode() -> list[int]:
    chosen: list[int] = []
    for word in range(1 << CODE_LEN):
        if all((word ^ c).bit_count() >= MIN_DISTANCE for c in chosen):
            chosen.append(word)
    return chosen


@cache
def course_codes(course_id) -> list[int]:
    """The lexicode without the staff word, shuffled for this course; a student's code_index picks a row."""
    key = hmac.new(WATERMARK_SEED.encode(), str(course_id).encode(), hashlib.sha256).digest()
    words = lexicode()[1:]  # skip word 0: no student may ever get the staff stream
    random.Random(int.from_bytes(key, "big")).shuffle(words)
    return words


def code_for(course_id, code_index: int) -> list[int]:
    """The 16 code bits (first bit = most significant) of the student with this index in the course."""
    word = course_codes(course_id)[code_index]
    return [(word >> (CODE_LEN - 1 - b)) & 1 for b in range(CODE_LEN)]


STAFF_CODE = [0] * CODE_LEN  # word 0 of the lexicode: teachers and admins always get variant A
STUDENT_CODES = len(lexicode()) - 1  # codes available per course (127)


def variant(code: list[int], k: int) -> str:
    """Segment k is served as A (bit 0) or B (bit 1); the pattern repeats every 16 segments."""
    return "AB"[code[k % CODE_LEN]]
