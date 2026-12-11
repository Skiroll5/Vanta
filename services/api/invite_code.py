import re
import secrets

# 31 characters, no look-alikes (no 0/O, 1/I/L).
ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def generate_invite_code() -> str:
    """Stored as 8 characters (K7M2QX9P); the web app shows it as K7M2-QX9P."""
    return "".join(secrets.choice(ALPHABET) for _ in range(8))


def normalize_invite_code(text: str) -> str:
    """Accepts 'k7m2-qx9p', ' K7M2 QX9P ' and so on: keeps only letters and digits."""
    return re.sub(r"[^A-Z0-9]", "", text.upper())
