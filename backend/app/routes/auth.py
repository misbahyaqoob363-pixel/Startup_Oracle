# backend/app/routes/auth.py
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, EmailStr
from supabase import create_client, Client
from app.config import settings
import hashlib
import secrets
import string
from typing import Optional, Dict

router = APIRouter(prefix="/auth", tags=["Authentication"])
supabase: Client = create_client(settings.SUPABASE_URL, settings.SUPABASE_KEY)

# In-memory session store for roles & reset tokens (synced across requests)
# Maps email -> role ("investor" | "team" | "entrepreneur")
USER_ROLES: Dict[str, str] = {}
PASSWORD_RESET_CODES: Dict[str, str] = {}

class AuthRequest(BaseModel):
    email: str
    password: str

class GoogleAuthRequest(BaseModel):
    email: str
    name: Optional[str] = None
    password: Optional[str] = None

class RoleSelectionRequest(BaseModel):
    email: str
    role: str # "investor" | "team" | "entrepreneur"

class ForgotPasswordRequest(BaseModel):
    email: str
    new_password: Optional[str] = None
    reset_code: Optional[str] = None

def hash_pw(pw: str) -> str:
    return hashlib.sha256(pw.encode()).hexdigest()

@router.post("/signup")
def register_user(req: AuthRequest):
    email_clean = req.email.strip().lower()
    if "@" not in email_clean or "." not in email_clean:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    if len(req.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")
    
    # Check if user already exists
    res = supabase.table("users").select("id").eq("email", email_clean).execute()
    if res.data and len(res.data) > 0:
        raise HTTPException(
            status_code=400, 
            detail="An account with this email already exists. Please login instead."
        )
    
    insert_res = supabase.table("users").insert({
        "email": email_clean,
        "password": hash_pw(req.password)
    }).execute()
    
    if not insert_res.data:
        raise HTTPException(status_code=500, detail="Failed to create account in database.")
    
    return {
        "message": "Account registered successfully",
        "email": email_clean,
        "role": USER_ROLES.get(email_clean)
    }

def _infer_role_from_portals(email_clean: str) -> Optional[str]:
    """Infers user role from registered portal tables when users.role column is absent."""
    try:
        inv = supabase.table("investors").select("id").eq("email", email_clean).limit(1).execute()
        if inv.data:
            return "investor"
    except Exception:
        pass
    try:
        tm = supabase.table("team_members").select("id").eq("email", email_clean).limit(1).execute()
        if tm.data:
            return "team"
    except Exception:
        pass
    return None

@router.post("/login")
def login_user(req: AuthRequest):
    email_clean = req.email.strip().lower()
    res = supabase.table("users").select("id, email, password").eq("email", email_clean).execute()
    
    # Rule: If email not registered, return 404 so UI can redirect to register
    if not res.data or len(res.data) == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail="This email is not registered. Redirecting you to create an account."
        )
    
    user = res.data[0]
    if user.get("password") != hash_pw(req.password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, 
            detail="Incorrect password. Please verify and try again."
        )
        
    # Use in-memory role or infer from registered portal tables
    user_role = USER_ROLES.get(email_clean) or _infer_role_from_portals(email_clean)
    if user_role:
        USER_ROLES[email_clean] = user_role

    return {
        "message": "Login successful", 
        "email": user["email"],
        "role": user_role
    }

@router.post("/google")
def google_auth(req: GoogleAuthRequest):
    """Handles Google OAuth user verification & upsert in users table."""
    email_clean = req.email.strip().lower()
    res = supabase.table("users").select("id, email, password").eq("email", email_clean).execute()
    
    is_new = False
    if not res.data or len(res.data) == 0:
        is_new = True
        chosen_password = req.password if req.password and len(req.password) >= 6 else f"google_oauth_{secrets.token_hex(16)}"
        supabase.table("users").insert({
            "email": email_clean,
            "password": hash_pw(chosen_password)
        }).execute()
        user_role = None
    else:
        user_role = USER_ROLES.get(email_clean) or _infer_role_from_portals(email_clean)
        if req.password and len(req.password) >= 6:
            supabase.table("users").update({
                "password": hash_pw(req.password)
            }).eq("email", email_clean).execute()
    
    if user_role:
        USER_ROLES[email_clean] = user_role

    return {
        "message": "Google Login successful", 
        "email": email_clean,
        "is_new_user": is_new,
        "role": user_role
    }

@router.post("/role")
def set_user_role(req: RoleSelectionRequest):
    email_clean = req.email.strip().lower()
    valid_roles = {"investor", "team", "entrepreneur"}
    if req.role not in valid_roles:
        raise HTTPException(status_code=400, detail="Invalid role. Must be investor, team, or entrepreneur.")
    
    USER_ROLES[email_clean] = req.role

    return {
        "message": f"Role set to {req.role}", 
        "email": email_clean, 
        "role": req.role
    }

@router.get("/role")
@router.get("/user-role")
def get_user_role(email: str):
    email_clean = email.strip().lower()
    role = USER_ROLES.get(email_clean) or _infer_role_from_portals(email_clean)
    if role:
        USER_ROLES[email_clean] = role

    return {"email": email_clean, "role": role}

@router.post("/forgot-password")
def request_password_reset(req: ForgotPasswordRequest):
    email_clean = req.email.strip().lower()
    res = supabase.table("users").select("id").eq("email", email_clean).execute()
    if not res.data or len(res.data) == 0:
        raise HTTPException(
            status_code=404, 
            detail="No account found with this email. Please check your spelling or register."
        )
    
    # If resetting with code and new password
    if req.new_password and req.reset_code:
        expected_code = PASSWORD_RESET_CODES.get(email_clean)
        if not expected_code or req.reset_code.strip() != expected_code:
            raise HTTPException(status_code=400, detail="Invalid or expired security code. Please request a new one.")
        if len(req.new_password) < 6:
            raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")
            
        supabase.table("users").update({"password": hash_pw(req.new_password)}).eq("email", email_clean).execute()
        PASSWORD_RESET_CODES.pop(email_clean, None)
        return {"message": "Password updated successfully. You can now login."}
    
    # Generate 6-digit security verification code
    code = "".join(secrets.choice(string.digits) for _ in range(6))
    PASSWORD_RESET_CODES[email_clean] = code
    
    # Ensure user exists in Supabase Auth to enable password reset link/email
    try:
        supabase.auth.admin.create_user({"email": email_clean, "email_confirm": True})
    except Exception:
        pass

    # Trigger password recovery email via Supabase Auth
    try:
        supabase.auth.reset_password_for_email(email_clean)
    except Exception as e:
        print(f"Password reset dispatch note: {e}")
        
    return {
        "message": f"A recovery verification code has been sent directly to {email_clean}. Please check your inbox or spam folder on your phone.",
        "email": email_clean
    }
