# backend/app/security.py
"""Signed session tokens.

Sign-in returns a token (email + expiry, HMAC-SHA256 signed). Endpoints that read or change a
user's data take the email from the verified token, never from the request alone.
Secret: SESSION_SECRET env var, or a random secret generated once and kept in backend/data/.
"""
import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from typing import Optional

from fastapi import Header, HTTPException, status

from app import store

TOKEN_TTL_SECONDS = 30 * 24 * 3600


def _load_secret() -> bytes:
    env = os.getenv("SESSION_SECRET")
    if env:
        return env.encode()
    path = os.path.join(os.path.dirname(store.DB_PATH), "session_secret")
    try:
        with open(path, "r", encoding="utf-8") as f:
            value = f.read().strip()
            if value:
                return value.encode()
    except FileNotFoundError:
        pass
    value = secrets.token_hex(32)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(value)
    return value.encode()


_SECRET = _load_secret()


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def issue_token(email: str) -> str:
    payload = _b64(json.dumps({"e": email.strip().lower(), "x": int(time.time()) + TOKEN_TTL_SECONDS}).encode())
    sig = _b64(hmac.new(_SECRET, payload.encode(), hashlib.sha256).digest())
    return f"{payload}.{sig}"


def verify_token(token: Optional[str]) -> Optional[str]:
    if not token or "." not in token:
        return None
    payload, sig = token.rsplit(".", 1)
    expected = _b64(hmac.new(_SECRET, payload.encode(), hashlib.sha256).digest())
    if not hmac.compare_digest(sig, expected):
        return None
    try:
        data = json.loads(_unb64(payload))
    except (ValueError, TypeError):
        return None
    if int(data.get("x", 0)) < time.time():
        return None
    return str(data.get("e") or "") or None


def _from_header(authorization: Optional[str]) -> Optional[str]:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    return verify_token(authorization[7:].strip())


def optional_user(authorization: Optional[str] = Header(default=None)) -> Optional[str]:
    """The signed-in user's email, or None."""
    return _from_header(authorization)


def require_user(authorization: Optional[str] = Header(default=None)) -> str:
    email = _from_header(authorization)
    if not email:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Your session has expired. Sign in again.")
    return email


def ensure_same_user(authed_email: str, claimed_email: Optional[str]) -> str:
    """Rejects requests that act on someone else's email. Returns the authed email."""
    claimed = (claimed_email or "").strip().lower()
    if claimed and claimed != authed_email:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only access your own account's data.")
    return authed_email
