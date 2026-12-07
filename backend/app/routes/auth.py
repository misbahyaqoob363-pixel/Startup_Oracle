# backend/app/routes/auth.py
"""Email/password and Google sign-in.

Accounts live in Supabase when it is configured and in the local SQLite store otherwise, so the
app works on a laptop with no external services. Passwords are stored as salted PBKDF2 hashes;
legacy unsalted SHA-256 hashes are still accepted and upgraded on the next successful login.
"""
import hashlib
import hmac
import logging
import secrets
import string
import time
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app import demo, store
from app.config import supabase
from app.security import ensure_same_user, issue_token, require_user

logger = logging.getLogger("startup_oracle.auth")
router = APIRouter(prefix="/auth", tags=["Authentication"])

VALID_ROLES = {"investor", "team", "entrepreneur"}
PASSWORD_RESET_CODES: Dict[str, Dict[str, Any]] = {}  # email -> {code, expires, attempts}
RESET_CODE_TTL = 15 * 60
RESET_MAX_ATTEMPTS = 5
PBKDF2_ITERATIONS = 240_000


class AuthRequest(BaseModel):
    email: str
    password: str


class GoogleAuthRequest(BaseModel):
    email: str
    name: Optional[str] = None
    access_token: Optional[str] = None


class RoleSelectionRequest(BaseModel):
    email: str
    role: str


class ForgotPasswordRequest(BaseModel):
    email: str
    new_password: Optional[str] = None
    reset_code: Optional[str] = None


# --- Password hashing --------------------------------------------------------

def hash_pw(pw: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), PBKDF2_ITERATIONS).hex()
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt}${digest}"


def verify_pw(pw: str, stored: Optional[str]) -> bool:
    if not stored:
        return False
    if stored.startswith("pbkdf2_sha256$"):
        try:
            _, iterations, salt, digest = stored.split("$", 3)
            candidate = hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), int(iterations)).hex()
            return hmac.compare_digest(candidate, digest)
        except (ValueError, TypeError):
            return False
    # Legacy: unsalted SHA-256 hex digest
    return hmac.compare_digest(hashlib.sha256(pw.encode()).hexdigest(), stored)


def _clean_email(email: str) -> str:
    email_clean = (email or "").strip().lower()
    if "@" not in email_clean or "." not in email_clean.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    return email_clean


# --- Account storage (Supabase when configured, SQLite otherwise) -------------

def _get_account(email: str) -> Optional[Dict[str, Any]]:
    if supabase:
        try:
            res = supabase.table("users").select("id, email, password").eq("email", email).execute()
            if res.data:
                return {"email": res.data[0]["email"], "password_hash": res.data[0].get("password")}
            return None
        except Exception as e:
            logger.warning("Supabase users lookup failed, using local store: %s", e)
    user = store.get_user(email)
    if user and user.get("password_hash") is not None:
        return user
    return None


def _create_account(email: str, password_hash: str) -> None:
    if supabase:
        try:
            res = supabase.table("users").insert({"email": email, "password": password_hash}).execute()
            if res.data:
                return
        except Exception as e:
            logger.warning("Supabase users insert failed, using local store: %s", e)
    store.create_user(email, password_hash)


def _update_password(email: str, password_hash: str) -> None:
    if supabase:
        try:
            supabase.table("users").update({"password": password_hash}).eq("email", email).execute()
            return
        except Exception as e:
            logger.warning("Supabase password update failed, using local store: %s", e)
    store.set_password(email, password_hash)


def _infer_role_from_portals(email_clean: str) -> Optional[str]:
    """Infers a role from registered portal profiles when none was stored."""
    if not supabase:
        return None
    for table, role in (("investors", "investor"), ("team_members", "team")):
        try:
            res = supabase.table(table).select("id").eq("email", email_clean).limit(1).execute()
            if res.data:
                return role
        except Exception:
            continue
    return None


def _resolve_role(email_clean: str) -> Optional[str]:
    role = store.get_role(email_clean) or _infer_role_from_portals(email_clean)
    if role:
        store.set_role(email_clean, role)
    return role


# --- Routes -------------------------------------------------------------------

class DemoRequest(BaseModel):
    role: Optional[str] = "entrepreneur"


@router.post("/demo")
def start_demo(req: DemoRequest):
    """Explore without an account: a private, throwaway demo account pre-loaded with sample data."""
    role = req.role if req.role in VALID_ROLES else "entrepreneur"
    email = demo.create_demo_account(role)
    return {"message": "Demo ready", "email": email, "role": role, "token": issue_token(email), "demo": True}


@router.post("/signup")
def register_user(req: AuthRequest):
    email_clean = _clean_email(req.email)
    if demo.is_demo(email_clean):
        raise HTTPException(status_code=400, detail="That address is reserved for demo sessions.")
    if len(req.password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters.")
    if _get_account(email_clean):
        raise HTTPException(status_code=400, detail="An account with this email already exists. Sign in instead.")
    _create_account(email_clean, hash_pw(req.password))
    return {"message": "Account created", "email": email_clean, "role": _resolve_role(email_clean), "token": issue_token(email_clean)}


@router.post("/login")
def login_user(req: AuthRequest):
    email_clean = _clean_email(req.email)
    if demo.is_demo(email_clean):
        raise HTTPException(status_code=400, detail="Demo sessions can't be signed into. Start a new demo instead.")
    account = _get_account(email_clean)
    if not account:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account uses this email yet. Create one to continue.",
        )
    stored = account.get("password_hash")
    if not verify_pw(req.password, stored):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect password. Try again.")
    if stored and not stored.startswith("pbkdf2_sha256$"):
        _update_password(email_clean, hash_pw(req.password))
    return {"message": "Signed in", "email": email_clean, "role": _resolve_role(email_clean), "token": issue_token(email_clean)}


@router.post("/google")
def google_auth(req: GoogleAuthRequest):
    """Links a Google (Supabase OAuth) session to an account.

    The caller must present the Supabase access token from the OAuth redirect; the email is taken
    from the verified token, never from the request body alone.
    """
    if not supabase:
        raise HTTPException(status_code=503, detail="Google sign-in is not configured on this server.")
    if not req.access_token:
        raise HTTPException(status_code=401, detail="Missing Google session token.")
    try:
        verified = supabase.auth.get_user(req.access_token)
        verified_email = (verified.user.email or "").strip().lower() if verified and verified.user else ""
    except Exception:
        verified_email = ""
    if not verified_email:
        raise HTTPException(status_code=401, detail="Google session could not be verified. Sign in again.")

    is_new = _get_account(verified_email) is None
    if is_new:
        # Random unusable password: this account signs in through Google.
        _create_account(verified_email, hash_pw(secrets.token_hex(24)))
    return {
        "message": "Signed in with Google",
        "email": verified_email,
        "is_new_user": is_new,
        "role": _resolve_role(verified_email),
        "token": issue_token(verified_email),
    }


@router.post("/role")
def set_user_role(req: RoleSelectionRequest, user: str = Depends(require_user)):
    email_clean = ensure_same_user(user, req.email)
    if req.role not in VALID_ROLES:
        raise HTTPException(status_code=400, detail="Role must be investor, team or entrepreneur.")
    store.set_role(email_clean, req.role)
    return {"message": f"Role set to {req.role}", "email": email_clean, "role": req.role}


@router.get("/role")
@router.get("/user-role")
def get_user_role(email: Optional[str] = None, user: str = Depends(require_user)):
    email_clean = ensure_same_user(user, email)
    return {"email": email_clean, "role": _resolve_role(email_clean)}


@router.get("/me")
def whoami(user: str = Depends(require_user)):
    """Validates the session token and returns the account it belongs to."""
    return {"email": user, "role": _resolve_role(user)}


class ProfileRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, max_length=120)
    title: Optional[str] = Field(default=None, max_length=120)
    company: Optional[str] = Field(default=None, max_length=120)
    company_stage: Optional[str] = Field(default=None, max_length=60)
    sector: Optional[str] = Field(default=None, max_length=80)
    city: Optional[str] = Field(default=None, max_length=80)
    country: Optional[str] = Field(default=None, max_length=80)
    linkedin: Optional[str] = Field(default=None, max_length=200)
    website: Optional[str] = Field(default=None, max_length=200)
    phone: Optional[str] = Field(default=None, max_length=40)
    bio: Optional[str] = Field(default=None, max_length=600)
    goal: Optional[str] = Field(default=None, max_length=200)
    onboarded: Optional[bool] = None


def _clean_url(value: Optional[str]) -> Optional[str]:
    v = (value or "").strip()
    if v and not v.startswith(("http://", "https://")):
        v = f"https://{v}"
    return v


@router.get("/profile")
def get_profile(user: str = Depends(require_user)):
    return {"email": user, "role": _resolve_role(user), "profile": store.get_profile(user)}


@router.put("/profile")
def update_profile(req: ProfileRequest, user: str = Depends(require_user)):
    """Merges the given fields into the signed-in user's profile."""
    current = store.get_profile(user)
    updates = {k: (v.strip() if isinstance(v, str) else v) for k, v in req.model_dump(exclude_none=True).items()}
    for key in ("linkedin", "website"):
        if key in updates:
            updates[key] = _clean_url(updates[key])
    profile = store.set_profile(user, {**current, **updates, "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())})
    return {"email": user, "role": _resolve_role(user), "profile": profile}


@router.post("/forgot-password")
def request_password_reset(req: ForgotPasswordRequest):
    email_clean = _clean_email(req.email)
    if not _get_account(email_clean):
        raise HTTPException(status_code=404, detail="No account found with this email.")

    if req.new_password and req.reset_code:
        entry = PASSWORD_RESET_CODES.get(email_clean)
        if not entry or entry["expires"] < time.time() or entry["attempts"] >= RESET_MAX_ATTEMPTS:
            PASSWORD_RESET_CODES.pop(email_clean, None)
            raise HTTPException(status_code=400, detail="That code has expired. Request a new one.")
        if not hmac.compare_digest(req.reset_code.strip(), entry["code"]):
            entry["attempts"] += 1
            raise HTTPException(status_code=400, detail="That code is incorrect. Check it and try again.")
        if len(req.new_password) < 8:
            raise HTTPException(status_code=400, detail="Password must be at least 8 characters.")
        _update_password(email_clean, hash_pw(req.new_password))
        PASSWORD_RESET_CODES.pop(email_clean, None)
        return {"message": "Password updated. You can sign in now."}

    code = "".join(secrets.choice(string.digits) for _ in range(6))
    PASSWORD_RESET_CODES[email_clean] = {"code": code, "expires": time.time() + RESET_CODE_TTL, "attempts": 0}
    # No transactional email provider is wired up yet. The code is written to the server log so an
    # operator can relay it; connect an email service here before launch.
    logger.warning("Password reset code for %s: %s", email_clean, code)
    return {
        "message": "A 6-digit reset code has been issued. Email delivery is not configured on this server yet, so ask an administrator for the code from the server log.",
        "email": email_clean,
        "email_delivery_configured": False,
    }
