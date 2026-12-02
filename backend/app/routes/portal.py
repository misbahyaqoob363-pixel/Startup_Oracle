# backend/app/routes/portal.py
from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone
import uuid
import logging
from supabase import create_client, Client
from app.config import settings

logger = logging.getLogger("startup_oracle.portal")

router = APIRouter(tags=["Portal"])

# Optional Supabase connection for persistent tables
supabase: Optional[Client] = None
try:
    if settings.SUPABASE_URL and (settings.SUPABASE_KEY or settings.SUPABASE_ANON_KEY):
        supabase = create_client(settings.SUPABASE_URL, settings.SUPABASE_KEY or settings.SUPABASE_ANON_KEY)
except Exception as e:
    logger.warning(f"Supabase client initialization note in portal: {e}")
    supabase = None

# In-memory stores
PUBLISHED_STARTUPS: List[Dict[str, Any]] = []
INVESTOR_PROFILES: List[Dict[str, Any]] = []
INVESTOR_WATCHLIST = set()
INVESTOR_MEETING_REQUESTS: List[Dict[str, Any]] = []
TALENT_PROFILES: List[Dict[str, Any]] = []
TEAM_JOIN_REQUESTS: List[Dict[str, Any]] = []

def _is_valid_uuid(val: Optional[str]) -> bool:
    if not val:
        return False
    try:
        uuid.UUID(str(val))
        return True
    except (ValueError, TypeError):
        return False

def register_published_startup(
    name: str,
    score: float,
    city: str,
    industry: str,
    budget: str,
    founder: str = "Founder",
    summary: str = ""
) -> Dict[str, Any]:
    """Registers an analyzed startup into the portal deal-flow & alerts."""
    startup_id = str(uuid.uuid4())
    prob_int = int(round(score * 100))
    summary_text = summary or f"Venture concept in {city} with verified product-market viability."
    entry = {
        "id": startup_id,
        "name": name,
        "title": name,
        "summary": summary_text,
        "founder_name": founder,
        "founder": founder,
        "industry": industry,
        "city": city,
        "success_probability": prob_int,
        "probability": prob_int,
        "investability_score": int(round(score * 95)),
        "score": prob_int,
        "budget_required": budget,
        "budget": budget,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    # Deduplicate by name if analyzed multiple times
    existing_idx = next((i for i, s in enumerate(PUBLISHED_STARTUPS) if s.get("name", "").lower() == name.lower()), None)
    if existing_idx is not None:
        PUBLISHED_STARTUPS[existing_idx] = entry
    else:
        PUBLISHED_STARTUPS.insert(0, entry)
    
    # Persist into Supabase investor_alerts table matching setup_6_tables.sql
    try_supabase_insert("investor_alerts", {
        "id": startup_id,
        "title": name,
        "summary": summary_text,
        "founder_name": founder,
        "industry": industry,
        "city": city,
        "feasibility_score": round(float(score), 2),
        "probability": prob_int,
        "budget_required": budget,
        "is_read": False
    })
    return entry

def try_supabase_insert(table_name: str, row: Dict[str, Any]) -> bool:
    """Safely attempts database insertion into Supabase and logs detailed errors."""
    if not supabase:
        logger.warning(f"Supabase not initialized; skipping insert into {table_name}")
        return False
    try:
        res = supabase.table(table_name).insert(row).execute()
        logger.info(f"Successfully inserted into {table_name}: count={len(res.data) if res.data else 0}")
        return True
    except Exception as e:
        logger.error(f"Supabase insertion failed for {table_name}: {e}")
        return False

# --- Schemas ---
class CreateInvestorProfileRequest(BaseModel):
    business_name: str
    investor_name: str
    firm_type: str
    ticket_size: str
    focus_sectors: List[str]
    location: str
    team: List[str]
    email: str

class MeetingRequest(BaseModel):
    startup_id: Optional[str] = None
    startup_name: Optional[str] = None
    investor_id: Optional[str] = None
    investor_email: Optional[str] = None
    sender_name: Optional[str] = None
    founder_name: Optional[str] = None
    sender_email: Optional[str] = None
    founder_email: Optional[str] = None
    message: str
    preferred_slot: Optional[str] = "Flexible"

class TalentDetailsPayload(BaseModel):
    headline: Optional[str] = "Startup Generalist"
    location: Optional[str] = "Pakistan"
    experience_level: Optional[str] = "Mid-Level"
    availability: Optional[str] = "Part-Time"
    email: Optional[str] = ""
    bio: Optional[str] = ""
    compatibility_score: Optional[int] = 90

class CreateTalentProfileRequest(BaseModel):
    name: str
    primary_skills: List[str]
    headline: Optional[str] = None
    location: Optional[str] = None
    experience_level: Optional[str] = None
    availability: Optional[str] = None
    email: Optional[str] = None
    bio: Optional[str] = ""
    details: Optional[TalentDetailsPayload] = None

# --- Investor Portal Endpoints (Supporting both /portal/investor and /investor prefixes) ---
@router.get("/investor/feed")
@router.get("/portal/investor/feed")
def get_investor_feed():
    try:
        data = []
        from app.config import supabase
        if supabase:
            try:
                response = supabase.table("investors").select("*").execute()
                data = response.data or []
            except Exception as se:
                logger.info(f"Supabase query for investors table: {se}")

        # Combine database entries with in-memory stores (deduplicated by id or email)
        seen_ids = set()
        merged_investors = []
        for inv in (data + INVESTOR_PROFILES):
            inv_id = str(inv.get("id") or inv.get("email") or inv.get("business_name"))
            b_name = (inv.get("business_name") or "").strip().lower()
            if b_name in ("aaaa", "jfsk"):
                continue
            if inv_id and inv_id not in seen_ids:
                seen_ids.add(inv_id)
                merged_investors.append(inv)

        # Combine in-memory alerts with persisted Supabase investor_alerts
        db_alerts = []
        if supabase:
            try:
                alert_res = supabase.table("investor_alerts").select("*").gte("probability", 75).order("created_at", desc=True).limit(50).execute()
                for a in (alert_res.data or []):
                    db_alerts.append({
                        "id": str(a.get("id")),
                        "name": a.get("title", "Startup"),
                        "title": a.get("title", "Startup"),
                        "summary": a.get("summary", ""),
                        "founder_name": a.get("founder_name", "Founder"),
                        "founder": a.get("founder_name", "Founder"),
                        "industry": a.get("industry", "Technology"),
                        "city": a.get("city", "Pakistan"),
                        "success_probability": a.get("probability", 75),
                        "probability": a.get("probability", 75),
                        "investability_score": int(round(float(a.get("feasibility_score", 0.75)) * 95)),
                        "score": a.get("probability", 75),
                        "budget_required": a.get("budget_required", "Bootstrapped"),
                        "budget": a.get("budget_required", "Bootstrapped"),
                        "created_at": a.get("created_at")
                    })
            except Exception as ae:
                logger.info(f"Supabase query for investor_alerts: {ae}")

        # Build high-potential notifications from published startups (feasibility/success >= 75%)
        seen_alert_titles = set()
        high_potential_alerts = []
        for s in (PUBLISHED_STARTUPS + db_alerts):
            if s.get("success_probability", 0) >= 75 or s.get("probability", 0) >= 75:
                t_key = str(s.get("name") or s.get("title") or "").strip().lower()
                if t_key and t_key not in seen_alert_titles:
                    seen_alert_titles.add(t_key)
                    high_potential_alerts.append(s)

        return {
            "success": True,
            "investors": merged_investors,
            "notifications": high_potential_alerts,
            "total_investors": len(merged_investors)
        }
    except Exception as e:
        logger.error(f"Error fetching investor feed: {e}")
        high_potential_alerts = [
            s for s in PUBLISHED_STARTUPS
            if (s.get("success_probability", 0) >= 75 or s.get("probability", 0) >= 75)
        ]
        return {
            "success": True,
            "investors": INVESTOR_PROFILES,
            "notifications": high_potential_alerts,
            "total_investors": len(INVESTOR_PROFILES)
        }

@router.post("/portal/investor/profile/create")
@router.post("/portal/investor/register")
@router.post("/investor/register")
def create_investor_profile(req: CreateInvestorProfileRequest):
    # Enforce strict 1-profile limit per user in backend
    email_clean = req.email.strip().lower()
    if email_clean:
        existing = next((inv for inv in INVESTOR_PROFILES if inv.get("email", "").lower() == email_clean), None)
        if existing:
            return {"message": "You already have a registered investor profile. You can edit or delete it.", "profile": existing}

        if supabase:
            try:
                db_existing = supabase.table("investors").select("*").eq("email", email_clean).execute()
                if db_existing.data and len(db_existing.data) > 0:
                    return {"message": "You already have a registered investor profile. You can edit or delete it.", "profile": db_existing.data[0]}
            except Exception:
                pass

    profile_id = str(uuid.uuid4())
    new_profile = {
        "id": profile_id,
        "business_name": req.business_name,
        "investor_name": req.investor_name,
        "firm_type": req.firm_type,
        "ticket_size": req.ticket_size,
        "focus_sectors": req.focus_sectors,
        "location": req.location,
        "team": req.team,
        "reviews": [{"author": "Community Member", "text": "Verified investor profile.", "rating": 5}],
        "email": email_clean,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    INVESTOR_PROFILES.insert(0, new_profile)

    # Attempt Supabase database persistence for 'investors'
    db_row = {
        "id": profile_id,
        "business_name": req.business_name,
        "investor_name": req.investor_name,
        "firm_type": req.firm_type,
        "ticket_size": req.ticket_size,
        "focus_sectors": req.focus_sectors,
        "location": req.location,
        "team": req.team,
        "email": email_clean,
        "reviews": []
    }
    try_supabase_insert("investors", db_row)

    return {"message": "Investor profile added successfully!", "profile": new_profile}

@router.put("/portal/investor/profile/{profile_id}")
@router.put("/investor/profile/{profile_id}")
def update_investor_profile(profile_id: str, req: CreateInvestorProfileRequest):
    """Updates an existing investor profile."""
    target_idx = next((i for i, inv in enumerate(INVESTOR_PROFILES) if inv.get("id") == profile_id or inv.get("email") == req.email), None)
    updated_profile = {
        "id": profile_id,
        "business_name": req.business_name,
        "investor_name": req.investor_name,
        "firm_type": req.firm_type,
        "ticket_size": req.ticket_size,
        "focus_sectors": req.focus_sectors,
        "location": req.location,
        "team": req.team,
        "reviews": [{"author": "Community Member", "text": "Verified investor profile.", "rating": 5}],
        "email": req.email,
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    if target_idx is not None:
        INVESTOR_PROFILES[target_idx] = updated_profile
    else:
        INVESTOR_PROFILES.insert(0, updated_profile)

    # Database update
    if supabase:
        try:
            update_data = {
                "business_name": req.business_name,
                "investor_name": req.investor_name,
                "firm_type": req.firm_type,
                "ticket_size": req.ticket_size,
                "focus_sectors": req.focus_sectors,
                "location": req.location,
                "team": req.team
            }
            if _is_valid_uuid(profile_id):
                supabase.table("investors").update(update_data).eq("id", profile_id).execute()
            elif req.email:
                supabase.table("investors").update(update_data).eq("email", req.email.strip().lower()).execute()
        except Exception:
            pass

    return {"message": "Investor profile updated successfully!", "profile": updated_profile}

@router.delete("/portal/investor/profile/{profile_id}")
@router.delete("/investor/profile/{profile_id}")
def delete_investor_profile(profile_id: str):
    """Deletes an investor profile."""
    global INVESTOR_PROFILES
    INVESTOR_PROFILES = [inv for inv in INVESTOR_PROFILES if inv.get("id") != profile_id]

    if supabase and _is_valid_uuid(profile_id):
        try:
            supabase.table("investors").delete().eq("id", profile_id).execute()
        except Exception:
            pass

    return {"message": "Investor profile deleted successfully!", "id": profile_id}

@router.post("/portal/investor/connect")
@router.post("/investor/connect")
def connect_with_investor_or_founder(req: MeetingRequest):
    resolved_name = (req.founder_name or req.sender_name or "").strip()
    resolved_email = (req.founder_email or req.sender_email or "").strip().lower()
    resolved_startup = (req.startup_name or req.startup_id or "Startup Venture").strip()
    if not resolved_name or not resolved_email:
        raise HTTPException(status_code=422, detail="founder_name/sender_name and founder_email/sender_email are required.")

    meeting_id = str(uuid.uuid4())
    conn = {
        "id": meeting_id,
        "investor_id": req.investor_id if _is_valid_uuid(req.investor_id) else None,
        "founder_name": resolved_name,
        "founder_email": resolved_email,
        "startup_name": resolved_startup,
        "message": req.message,
        "preferred_slot": req.preferred_slot or "Flexible",
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    INVESTOR_MEETING_REQUESTS.append(conn)

    # Persist directly to Supabase meeting_requests matching setup_6_tables.sql
    db_row = {
        "id": meeting_id,
        "investor_id": req.investor_id if _is_valid_uuid(req.investor_id) else None,
        "founder_name": resolved_name,
        "founder_email": resolved_email,
        "startup_name": resolved_startup,
        "message": req.message,
        "preferred_slot": req.preferred_slot or "Flexible",
        "status": "pending"
    }
    try_supabase_insert("meeting_requests", db_row)

    return {"message": "Connection request sent successfully!", "request": conn}

# --- Team Portal Endpoints (Supporting /portal/team and /team prefixes) ---
@router.get("/portal/team/feed")
@router.get("/team/feed")
def get_team_feed(target_skills: Optional[str] = Query(None, description="Comma-separated target skills to calculate algorithmic compatibility")):
    target_tokens = []
    if target_skills:
        target_tokens = [s.strip().lower() for s in target_skills.split(",") if s.strip()]

    # Fetch from Supabase team_members table
    db_talents = []
    if supabase:
        try:
            res = supabase.table("team_members").select("*").execute()
            if res.data:
                for row in res.data:
                    skills_val = row.get("primary_skills") or row.get("skills") or []
                    if isinstance(skills_val, str):
                        skills_val = [s.strip() for s in skills_val.split(",") if s.strip()]
                    db_talents.append({
                        "id": str(row.get("id")),
                        "name": row.get("name", "Specialist"),
                        "primary_skills": skills_val,
                        "headline": row.get("headline", "Startup Specialist"),
                        "location": row.get("location", "Pakistan"),
                        "experience_level": row.get("experience_level", "Mid-Level"),
                        "availability": row.get("availability", "Part-Time"),
                        "compatibility_score": row.get("compatibility_score", 90),
                        "email": row.get("email", ""),
                        "bio": row.get("bio", ""),
                        "details": {
                            "headline": row.get("headline", "Startup Specialist"),
                            "location": row.get("location", "Pakistan"),
                            "experience_level": row.get("experience_level", "Mid-Level"),
                            "availability": row.get("availability", "Part-Time"),
                            "compatibility_score": row.get("compatibility_score", 90),
                            "email": row.get("email", ""),
                            "bio": row.get("bio", "")
                        }
                    })
        except Exception as e:
            logger.info(f"Supabase query for team_members table note: {e}")

    # Merge database and in-memory entries (deduplicated by id or email)
    combined_talents = []
    seen_ids = set()
    for t in (db_talents + TALENT_PROFILES):
        tid = str(t.get("id") or t.get("email"))
        if tid and tid not in seen_ids:
            seen_ids.add(tid)
            combined_talents.append(t)

    summary_list = []
    for t in combined_talents:
        talent_skills_lower = [s.lower() for s in t.get("primary_skills", [])]
        
        comp_score = 75
        matched_skills = []
        is_recommended_match = False
        
        if target_tokens:
            matches = [token for token in target_tokens if any(token in s or s in token for s in talent_skills_lower)]
            matched_skills = matches
            if matches:
                ratio = len(matches) / max(1, len(target_tokens))
                comp_score = min(98, int(60 + ratio * 38))
                if comp_score >= 75 or len(matches) >= 1:
                    is_recommended_match = True
            else:
                comp_score = 55
                is_recommended_match = False
        else:
            comp_score = t.get("compatibility_score", 90)
            if comp_score >= 80:
                is_recommended_match = True

        details = t.get("details") or {}
        summary_list.append({
            "id": t["id"],
            "name": t["name"],
            "primary_skills": t.get("primary_skills", []),
            "compatibility_score": comp_score,
            "is_recommended_match": is_recommended_match,
            "matched_skills": matched_skills,
            "details": {
                "headline": details.get("headline") or t.get("headline", "Startup Generalist"),
                "location": details.get("location") or t.get("location", "Pakistan"),
                "experience_level": details.get("experience_level") or t.get("experience_level", "Mid-Level"),
                "availability": details.get("availability") or t.get("availability", "Part-Time"),
                "compatibility_score": comp_score,
                "email": details.get("email") or t.get("email", ""),
                "bio": details.get("bio") or t.get("bio", "")
            }
        })

    summary_list.sort(key=lambda x: (x["is_recommended_match"], x["compatibility_score"]), reverse=True)
    return {"talents": summary_list, "total": len(summary_list)}

@router.post("/portal/team/profile/create")
@router.post("/portal/team/register")
@router.post("/team/register")
def create_talent_profile(req: CreateTalentProfileRequest):
    # Enforce strict 1-profile limit per user in backend
    email_clean = (req.email or (req.details.email if req.details else "")).strip().lower()
    if email_clean:
        existing = next((t for t in TALENT_PROFILES if t.get("email", "").lower() == email_clean), None)
        if existing:
            return {"message": "You already have a registered profile. You can edit or delete it.", "profile": existing}

        if supabase:
            try:
                db_existing = supabase.table("team_members").select("*").eq("email", email_clean).execute()
                if db_existing.data and len(db_existing.data) > 0:
                    return {"message": "You already have a registered profile. You can edit or delete it.", "profile": db_existing.data[0]}
            except Exception:
                pass

    talent_id = str(uuid.uuid4())
    
    # Resolve fields from either top-level or details payload
    headline = req.headline or (req.details.headline if req.details else None) or "Startup Generalist"
    location = req.location or (req.details.location if req.details else None) or "Pakistan"
    experience_level = req.experience_level or (req.details.experience_level if req.details else None) or "Mid-Level"
    availability = req.availability or (req.details.availability if req.details else None) or "Part-Time"
    email = email_clean or req.email or (req.details.email if req.details else "")
    bio = req.bio or (req.details.bio if req.details else None) or "Ready to contribute to promising ventures."
    comp_score = (req.details.compatibility_score if req.details and req.details.compatibility_score else 92)

    new_talent = {
        "id": talent_id,
        "name": req.name,
        "primary_skills": req.primary_skills,
        "headline": headline,
        "location": location,
        "experience_level": experience_level,
        "availability": availability,
        "compatibility_score": comp_score,
        "email": email,
        "bio": bio,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "details": {
            "headline": headline,
            "location": location,
            "experience_level": experience_level,
            "availability": availability,
            "compatibility_score": comp_score,
            "email": email,
            "bio": bio
        }
    }
    TALENT_PROFILES.insert(0, new_talent)

    # Persist correctly to 'team_members' (using primary_skills column)
    try_supabase_insert("team_members", {
        "id": talent_id,
        "name": req.name,
        "headline": headline,
        "primary_skills": req.primary_skills,
        "location": location,
        "experience_level": experience_level,
        "availability": availability,
        "email": email,
        "bio": bio,
        "compatibility_score": comp_score
    })

    return {"message": "Skills profile added successfully!", "profile": new_talent}

@router.put("/portal/team/profile/{profile_id}")
@router.put("/team/profile/{profile_id}")
def update_talent_profile(profile_id: str, req: CreateTalentProfileRequest):
    """Updates an existing talent profile."""
    headline = req.headline or (req.details.headline if req.details else None) or "Startup Generalist"
    location = req.location or (req.details.location if req.details else None) or "Pakistan"
    experience_level = req.experience_level or (req.details.experience_level if req.details else None) or "Mid-Level"
    availability = req.availability or (req.details.availability if req.details else None) or "Part-Time"
    email = req.email or (req.details.email if req.details else None) or ""
    bio = req.bio or (req.details.bio if req.details else None) or "Ready to contribute."
    comp_score = (req.details.compatibility_score if req.details and req.details.compatibility_score else 92)

    updated_talent = {
        "id": profile_id,
        "name": req.name,
        "primary_skills": req.primary_skills,
        "headline": headline,
        "location": location,
        "experience_level": experience_level,
        "availability": availability,
        "compatibility_score": comp_score,
        "email": email,
        "bio": bio,
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "details": {
            "headline": headline,
            "location": location,
            "experience_level": experience_level,
            "availability": availability,
            "compatibility_score": comp_score,
            "email": email,
            "bio": bio
        }
    }

    target_idx = next((i for i, t in enumerate(TALENT_PROFILES) if t.get("id") == profile_id or t.get("email") == email), None)
    if target_idx is not None:
        TALENT_PROFILES[target_idx] = updated_talent
    else:
        TALENT_PROFILES.insert(0, updated_talent)

    if supabase:
        try:
            update_data = {
                "name": req.name,
                "primary_skills": req.primary_skills,
                "headline": headline,
                "location": location,
                "experience_level": experience_level,
                "availability": availability,
                "bio": bio
            }
            if _is_valid_uuid(profile_id):
                supabase.table("team_members").update(update_data).eq("id", profile_id).execute()
            elif email:
                supabase.table("team_members").update(update_data).eq("email", email.strip().lower()).execute()
        except Exception as e:
            logger.warning(f"Error updating team_members in Supabase: {e}")

    return {"message": "Profile updated successfully!", "profile": updated_talent}

@router.delete("/portal/team/profile/{profile_id}")
@router.delete("/team/profile/{profile_id}")
def delete_talent_profile(profile_id: str):
    """Deletes a talent profile."""
    global TALENT_PROFILES
    TALENT_PROFILES = [t for t in TALENT_PROFILES if t.get("id") != profile_id]

    if supabase and _is_valid_uuid(profile_id):
        try:
            supabase.table("team_members").delete().eq("id", profile_id).execute()
        except Exception:
            pass

    return {"message": "Profile deleted successfully!", "id": profile_id}

