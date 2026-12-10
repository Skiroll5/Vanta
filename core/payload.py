"""The 16-bit watermark header shared by the audio and video carriers.

    | 4 bits position | 4 bits tag | 3 bits crc | 5 bits variant |

`position` = segment_index mod 16, `tag` = video bucket, `crc` protects position+tag,
`variant` is 00000 for A and 11111 for B (majority decoded). See ARCHITECTURE.md section 3.2.
"""
from dataclasses import dataclass

POS_BITS, TAG_BITS, CRC_BITS, VAR_BITS = 4, 4, 3, 5
PAYLOAD_BITS = POS_BITS + TAG_BITS + CRC_BITS + VAR_BITS  # 16
_CRC_POLY = 0b1011  # x^3 + x + 1


def crc3(header8: int) -> int:
    """CRC-3 of an 8-bit header (position<<4 | tag)."""
    reg = header8 << CRC_BITS
    for shift in range(POS_BITS + TAG_BITS - 1, -1, -1):
        if reg & (1 << (shift + CRC_BITS)):
            reg ^= _CRC_POLY << shift
    return reg & 0b111


def _bits(value: int, n: int) -> list[int]:
    return [(value >> i) & 1 for i in range(n - 1, -1, -1)]


def _int(bits) -> int:
    out = 0
    for b in bits:
        out = (out << 1) | int(b)
    return out


def encode(position: int, tag: int, variant_b: bool) -> list[int]:
    """Return the 16 payload bits for one segment of variant A (False) or B (True)."""
    header = ((position % 16) << TAG_BITS) | (tag % 16)
    return (_bits(header >> TAG_BITS, POS_BITS) + _bits(header & 0xF, TAG_BITS)
            + _bits(crc3(header), CRC_BITS) + [int(variant_b)] * VAR_BITS)


@dataclass
class Header:
    position: int
    tag: int
    crc_ok: bool


def decode_header(bits) -> Header:
    """Read position, tag and checksum status from 16 (hard) bits."""
    position = _int(bits[:POS_BITS])
    tag = _int(bits[POS_BITS:POS_BITS + TAG_BITS])
    crc = _int(bits[POS_BITS + TAG_BITS:POS_BITS + TAG_BITS + CRC_BITS])
    return Header(position, tag, crc == crc3((position << TAG_BITS) | tag))


def variant_score(probs) -> float:
    """Soft evidence that the window is variant B (positive) or A (negative).

    `probs` are the 16 per-bit probabilities of being 1. Sum of logits of the variant bits.
    """
    import math
    total = 0.0
    for p in probs[PAYLOAD_BITS - VAR_BITS:]:
        p = min(max(float(p), 1e-4), 1 - 1e-4)
        total += math.log(p / (1 - p))
    return total
