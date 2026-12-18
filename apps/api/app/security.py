import base64
import hashlib
import hmac
import secrets
import struct
import time
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

from .config import get_settings

_ph = PasswordHasher()
ALGO = "HS256"


def hash_password(p: str) -> str:
    return _ph.hash(p)


def verify_password(hashed: str, p: str) -> bool:
    try:
        return _ph.verify(hashed, p)
    except (VerifyMismatchError, InvalidHashError):
        return False


def create_access_token(user_id: str) -> str:
    s = get_settings()
    now = datetime.now(timezone.utc)
    exp = now + timedelta(minutes=s.access_token_minutes)
    return jwt.encode({"sub": user_id, "exp": exp, "iat": int(now.timestamp()), "typ": "access"}, s.secret_key,
                      algorithm=ALGO)


def decode_access_token(token: str) -> tuple[str, int] | None:
    """(identifiant, date d'émission en secondes) d'un jeton d'accès valide, sinon None."""
    try:
        data = jwt.decode(token, get_settings().secret_key, algorithms=[ALGO])
    except jwt.PyJWTError:
        return None
    return (data["sub"], int(data.get("iat", 0))) if data.get("typ") == "access" else None


# --- Double authentification : codes à 6 chiffres toutes les 30 s (RFC 6238), compatibles Google Authenticator
def totp_new_secret() -> str:
    return base64.b32encode(secrets.token_bytes(20)).decode()


def _totp_at(secret: str, step: int) -> str:
    digest = hmac.new(base64.b32decode(secret), struct.pack(">Q", step), hashlib.sha1).digest()
    o = digest[-1] & 0x0F
    return f"{(struct.unpack('>I', digest[o:o + 4])[0] & 0x7FFFFFFF) % 1_000_000:06d}"


def totp_match(secret: str, code: str, now: float | None = None) -> int | None:
    """Pas de temps (période de 30 s) du code s'il est valide, à une période près (décalage d'horloge), sinon None."""
    code = (code or "").replace(" ", "")
    step = int((now if now is not None else time.time()) // 30)
    for s in (step, step - 1, step + 1):
        if hmac.compare_digest(_totp_at(secret, s), code):
            return s
    return None


def new_opaque_token() -> tuple[str, str]:
    raw = secrets.token_urlsafe(48)
    return raw, hash_token(raw)


def hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()
