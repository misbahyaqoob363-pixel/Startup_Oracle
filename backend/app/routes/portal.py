# backend/app/routes/portal.py
"""Investor deal-flow, investor directory, talent network and intro requests.

Everything is persisted in the local SQLite store (app.store) so directories survive restarts, and
mirrored to Supabase tables when Supabase is configured. Profiles are owned by an email address:
edits and deletes must come from that same address.
"""
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator

from app import demo, network, store
from app.config import supabase
from app.security import ensure_same_user, require_user

logger = logging.getLogger("startup_oracle.portal")
router = APIRouter(tags=["Portal"])

LISTING_MIN_SCORE = 75  # Only ideas scoring 75+ can be listed for investors

network.seed()  # simulated investors, talent and sample deals (idempotent)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _is_valid_uuid(val: Optional[str]) -> bool:
    try:
        uuid.UUID(str(val))
        return True
    except (ValueError, TypeError):
        return False


def _clean_email(value: Optional[str]) -> str:
    return (value or "").strip().lower()


def _clean_list(values: List[str], limit: int = 12) -> List[str]:
    seen, out = set(), []
    for v in values or []:
        item = str(v).strip()[:60]
        if item and item.lower() not in seen:
            seen.add(item.lower())
            out.append(item)
    return out[:limit]


def _visible(items: List[Dict[str, Any]], viewer: str, key: str = "email") -> List[Dict[str, Any]]:
    """Hides other demo visitors' sample profiles; each demo account only sees its own."""
    return [i for i in items if not demo.is_demo(_clean_email(i.get(key))) or _clean_email(i.get(key)) == viewer]


def _public_investor(inv: Dict[str, Any], viewer: str) -> Dict[str, Any]:
    """Investor contact details are private: shared with a founder only after the investor accepts their intro."""
    if _clean_email(inv.get("email")) == viewer:
        return inv
    out = {k: v for k, v in inv.items() if k not in ("email", "team_emails")}
    out["contact_hidden"] = True
    return out


def _accepted_for(viewer: str) -> set:
    return {r.get("investor_id") for r in store.portal_list("meeting")
            if _clean_email(r.get("founder_email")) == viewer and r.get("status") == "accepted"}


def _mirror(table: str, op: str, row: Optional[Dict[str, Any]] = None, row_id: Optional[str] = None) -> None:
    """Best-effort Supabase mirror. The local store is the source of truth."""
    if not supabase:
        return
    try:
        if op == "insert":
            supabase.table(table).insert(row).execute()
        elif op == "update" and _is_valid_uuid(row_id):
            supabase.table(table).update(row).eq("id", row_id).execute()
        elif op == "delete" and _is_valid_uuid(row_id):
            supabase.table(table).delete().eq("id", row_id).execute()
    except Exception as e:  # pragma: no cover - depends on remote schema
        logger.info(f"Supabase {op} on {table} skipped: {e}")


def _require_owner(item: Optional[Dict[str, Any]], email: str, what: str) -> Dict[str, Any]:
    if not item:
        raise HTTPException(status_code=404, detail=f"That {what} no longer exists.")
    if not email or _clean_email(item.get("email")) != email:
        raise HTTPException(status_code=403, detail=f"You can only change your own {what}.")
    return item


# --- Investor listings (published startups) --------------------------------

def register_published_startup(
    name: str,
    score: float,
    city: str,
    industry: str,
    budget: str,
    founder: str = "Founder",
    summary: str = "",
    founder_email: str = "",
    tagline: str = "",
    analysis_id: str = "",
) -> Dict[str, Any]:
    """Adds a founder-approved startup to the investor deal flow (one listing per founder + idea)."""
    email = _clean_email(founder_email)
    prob_int = int(round(score * 100))
    existing = next(
        (s for s in store.portal_list("startup", email) if s.get("name", "").lower() == name.lower()
         or (analysis_id and s.get("analysis_id") == analysis_id)),
        None,
    )
    startup_id = existing["id"] if existing else str(uuid.uuid4())
    entry = {
        "id": startup_id,
        "analysis_id": analysis_id,
        "name": name,
        "title": name,
        "tagline": tagline,
        "summary": summary or f"Early-stage venture in {city}.",
        "founder_name": founder,
        "founder": founder,
        "founder_email": email,
        "email": email,
        "industry": industry,
        "city": city,
        "success_probability": prob_int,
        "probability": prob_int,
        "score": prob_int,
        "budget_required": budget,
        "budget": budget,
        "created_at": existing.get("created_at") if existing else _now(),
        "updated_at": _now(),
    }
    store.portal_put("startup", startup_id, email, entry)
    if not existing:
        _mirror("investor_alerts", "insert", {
            "id": startup_id, "title": name, "summary": entry["summary"], "founder_name": founder,
            "industry": industry, "city": city, "feasibility_score": round(float(score), 2),
            "probability": prob_int, "budget_required": budget, "is_read": False,
        })
    return entry


@router.get("/portal/listings")
def my_listings(user: str = Depends(require_user)):
    """The founder's own investor listings."""
    return {"listings": store.portal_list("startup", user)}


@router.delete("/portal/listings/{listing_id}")
def withdraw_listing(listing_id: str, user: str = Depends(require_user)):
    _require_owner(store.portal_get("startup", listing_id), user, "listing")
    store.portal_delete("startup", listing_id)
    _mirror("investor_alerts", "delete", row_id=listing_id)
    return {"success": True, "id": listing_id}


# --- Investor directory -----------------------------------------------------

class InvestorProfileRequest(BaseModel):
    business_name: str = Field(..., min_length=2, max_length=120)
    investor_name: str = Field(..., min_length=2, max_length=120)
    firm_type: str = Field(..., min_length=2, max_length=60)
    ticket_size: str = Field(..., min_length=1, max_length=60)
    focus_sectors: List[str] = Field(default_factory=list)
    location: str = Field(..., min_length=2, max_length=80)
    team: List[str] = Field(default_factory=list)
    email: str = Field(..., min_length=3, max_length=200)
    thesis: Optional[str] = Field(default="", max_length=600)
    website: Optional[str] = Field(default="", max_length=200)
    category: Optional[str] = Field(default="", max_length=40)
    stage: List[str] = Field(default_factory=list)

    @field_validator("focus_sectors", "team", "stage")
    @classmethod
    def _lists(cls, v: List[str]) -> List[str]:
        return _clean_list(v)


# Backwards-compatible name
CreateInvestorProfileRequest = InvestorProfileRequest


def _investor_entry(profile_id: str, req: InvestorProfileRequest, created_at: Optional[str] = None) -> Dict[str, Any]:
    website = (req.website or "").strip()
    if website and not website.startswith(("http://", "https://")):
        website = f"https://{website}"
    return {
        "id": profile_id,
        "business_name": req.business_name.strip(),
        "investor_name": req.investor_name.strip(),
        "firm_type": req.firm_type.strip(),
        "ticket_size": req.ticket_size.strip(),
        "focus_sectors": req.focus_sectors,
        "location": req.location.strip(),
        "team": req.team,
        "thesis": (req.thesis or "").strip(),
        "website": website,
        "category": req.category if req.category in network.CATEGORIES else "generalist",
        "category_label": network.CATEGORIES.get(req.category or "", network.CATEGORIES["generalist"])["label"],
        "stage": req.stage,
        "email": _clean_email(req.email),
        "created_at": created_at or _now(),
        "updated_at": _now(),
    }


@router.get("/investor/feed")
@router.get("/portal/investor/feed")
def get_investor_feed(user: str = Depends(require_user)):
    investors = _visible(store.portal_list("investor"), user)
    listings = _visible([s for s in store.portal_list("startup") if int(s.get("probability") or 0) >= LISTING_MIN_SCORE], user, "founder_email")
    if supabase:
        seen = {_clean_email(i.get("email")) for i in investors} | {i.get("id") for i in investors}
        try:
            for row in supabase.table("investors").select("*").execute().data or []:
                if row.get("id") not in seen and _clean_email(row.get("email")) not in seen:
                    investors.append(row)
        except Exception as e:
            logger.info(f"Supabase investors query skipped: {e}")
    unlocked = _accepted_for(user)
    return {
        "success": True,
        "investors": [i if i.get("id") in unlocked else _public_investor(i, user) for i in investors],
        "notifications": listings,
        "total_investors": len(investors),
    }


@router.post("/portal/investor/profile/create")
@router.post("/portal/investor/register")
@router.post("/investor/register")
def create_investor_profile(req: InvestorProfileRequest, user: str = Depends(require_user)):
    email = ensure_same_user(user, req.email)
    req.email = email
    existing = store.portal_list("investor", email)
    if existing:
        return {"message": "You already have an investor profile. You can edit or delete it.", "profile": existing[0]}
    profile_id = str(uuid.uuid4())
    entry = _investor_entry(profile_id, req)
    store.portal_put("investor", profile_id, email, entry)
    _mirror("investors", "insert", {k: entry[k] for k in (
        "id", "business_name", "investor_name", "firm_type", "ticket_size", "focus_sectors", "location", "team", "email")})
    return {"message": "Investor profile created.", "profile": entry}


@router.put("/portal/investor/profile/{profile_id}")
@router.put("/investor/profile/{profile_id}")
def update_investor_profile(profile_id: str, req: InvestorProfileRequest, user: str = Depends(require_user)):
    req.email = ensure_same_user(user, req.email)
    current = _require_owner(store.portal_get("investor", profile_id), user, "investor profile")
    entry = _investor_entry(profile_id, req, current.get("created_at"))
    store.portal_put("investor", profile_id, entry["email"], entry)
    _mirror("investors", "update", {k: entry[k] for k in (
        "business_name", "investor_name", "firm_type", "ticket_size", "focus_sectors", "location", "team")}, profile_id)
    return {"message": "Investor profile updated.", "profile": entry}


@router.delete("/portal/investor/profile/{profile_id}")
@router.delete("/investor/profile/{profile_id}")
def delete_investor_profile(profile_id: str, user: str = Depends(require_user)):
    _require_owner(store.portal_get("investor", profile_id), user, "investor profile")
    store.portal_delete("investor", profile_id)
    _mirror("investors", "delete", row_id=profile_id)
    return {"message": "Investor profile deleted.", "id": profile_id}


# --- Intro requests -------------------------------------------------------------

class MeetingRequest(BaseModel):
    startup_id: Optional[str] = None
    startup_name: Optional[str] = Field(default=None, max_length=120)
    investor_id: Optional[str] = None
    investor_email: Optional[str] = None
    sender_name: Optional[str] = Field(default=None, max_length=120)
    founder_name: Optional[str] = Field(default=None, max_length=120)
    sender_email: Optional[str] = None
    founder_email: Optional[str] = None
    message: str = Field(..., min_length=10, max_length=1500)
    preferred_slot: Optional[str] = Field(default="Flexible", max_length=80)
    report_share_id: Optional[str] = Field(default=None, max_length=80)


@router.post("/portal/investor/connect")
@router.post("/investor/connect")
def connect_with_investor(req: MeetingRequest, user: str = Depends(require_user)):
    name = (req.founder_name or req.sender_name or "").strip()
    email = ensure_same_user(user, req.founder_email or req.sender_email)
    if not name or not email:
        raise HTTPException(status_code=422, detail="Your name and email are required.")
    investor = store.portal_get("investor", req.investor_id) if req.investor_id else None
    if req.investor_id and not investor and not _is_valid_uuid(req.investor_id):
        raise HTTPException(status_code=404, detail="That investor is no longer listed.")
    request_id = str(uuid.uuid4())
    entry = {
        "id": request_id,
        "investor_id": req.investor_id,
        "investor_email": _clean_email(investor.get("email")) if investor else _clean_email(req.investor_email),
        "founder_name": name,
        "founder_email": email,
        "startup_name": (req.startup_name or "Untitled venture").strip(),
        "message": req.message.strip(),
        "preferred_slot": req.preferred_slot or "Flexible",
        "report_share_id": req.report_share_id,
        "status": "pending",
        "created_at": _now(),
    }
    if investor and investor.get("synthetic"):
        shared = store.get_share(req.report_share_id) if req.report_share_id else None
        facts = network.report_facts(shared or {"name": entry["startup_name"], "metrics": {}})
        result = network.evaluate(investor, facts)
        entry.update({
            "status": "declined" if result["verdict"] == "pass" else "accepted",
            "simulated": True,
            "fit": result["fit"],
            "reply": result["reply"] if shared else result["reply"] + "\n\n(Attach your report next time so we can look at the numbers.)",
            "replied_at": _now(),
        })
    store.portal_put("meeting", request_id, entry["investor_email"], entry)
    _mirror("meeting_requests", "insert", {k: entry[k] for k in (
        "id", "founder_name", "founder_email", "startup_name", "message", "preferred_slot", "status")} | {
        "investor_id": req.investor_id if _is_valid_uuid(req.investor_id) else None})
    return {"message": "Intro request sent.", "request": entry}


@router.get("/portal/investor/requests")
def investor_inbox(user: str = Depends(require_user)):
    """Intro requests addressed to the signed-in investor."""
    return {"requests": store.portal_list("meeting", user)}


@router.get("/portal/requests/sent")
def sent_requests(user: str = Depends(require_user)):
    email = user
    mine = [r for r in store.portal_list("meeting") if _clean_email(r.get("founder_email")) == email]
    # The investor's email is revealed only once they accept.
    return {"requests": [r if r.get("status") == "accepted" else {**r, "investor_email": None, "contact_hidden": True} for r in mine]}


class RequestStatusUpdate(BaseModel):
    email: Optional[str] = None
    status: str = Field(..., pattern="^(pending|accepted|declined)$")


@router.put("/portal/investor/requests/{request_id}")
def update_request_status(request_id: str, req: RequestStatusUpdate, user: str = Depends(require_user)):
    ensure_same_user(user, req.email)
    item = store.portal_get("meeting", request_id)
    if not item:
        raise HTTPException(status_code=404, detail="That request no longer exists.")
    if _clean_email(item.get("investor_email")) != user:
        raise HTTPException(status_code=403, detail="Only the investor this request was sent to can update it.")
    item["status"] = req.status
    item["updated_at"] = _now()
    store.portal_put("meeting", request_id, item["investor_email"], item)
    return {"request": item}


# --- Talent network -----------------------------------------------------------

class TalentDetailsPayload(BaseModel):
    headline: Optional[str] = None
    location: Optional[str] = None
    experience_level: Optional[str] = None
    availability: Optional[str] = None
    email: Optional[str] = ""
    bio: Optional[str] = ""
    compatibility_score: Optional[int] = None


class TalentProfileRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    primary_skills: List[str] = Field(..., min_length=1)
    headline: Optional[str] = Field(default=None, max_length=140)
    location: Optional[str] = Field(default=None, max_length=80)
    experience_level: Optional[str] = Field(default=None, max_length=40)
    availability: Optional[str] = Field(default=None, max_length=40)
    email: Optional[str] = Field(default=None, max_length=200)
    bio: Optional[str] = Field(default="", max_length=800)
    portfolio_url: Optional[str] = Field(default="", max_length=200)
    details: Optional[TalentDetailsPayload] = None

    @field_validator("primary_skills")
    @classmethod
    def _skills(cls, v: List[str]) -> List[str]:
        cleaned = _clean_list(v, limit=15)
        if not cleaned:
            raise ValueError("Add at least one skill.")
        return cleaned


CreateTalentProfileRequest = TalentProfileRequest


def _talent_entry(profile_id: str, req: TalentProfileRequest, created_at: Optional[str] = None) -> Dict[str, Any]:
    d = req.details or TalentDetailsPayload()
    pick = lambda a, b, default: (a or b or default).strip()  # noqa: E731
    portfolio = (req.portfolio_url or "").strip()
    if portfolio and not portfolio.startswith(("http://", "https://")):
        portfolio = f"https://{portfolio}"
    return {
        "id": profile_id,
        "name": req.name.strip(),
        "primary_skills": req.primary_skills,
        "headline": pick(req.headline, d.headline, "Startup generalist"),
        "location": pick(req.location, d.location, "Pakistan"),
        "experience_level": pick(req.experience_level, d.experience_level, "Mid-level"),
        "availability": pick(req.availability, d.availability, "Part-time"),
        "email": _clean_email(req.email or d.email),
        "bio": (req.bio or d.bio or "").strip(),
        "portfolio_url": portfolio,
        "created_at": created_at or _now(),
        "updated_at": _now(),
    }


def _match(talent_skills: List[str], wanted: List[str]) -> List[str]:
    lowered = [s.lower() for s in talent_skills]
    return [w for w in wanted if any(w in s or s in w for s in lowered)]


@router.get("/portal/team/feed")
@router.get("/team/feed")
def get_team_feed(
    target_skills: Optional[str] = Query(None, description="Comma-separated skills to match against"),
    user: str = Depends(require_user),
):
    wanted = [s.strip().lower() for s in (target_skills or "").split(",") if s.strip()]
    talents = _visible(store.portal_list("talent"), user)
    if supabase:
        seen = {t["id"] for t in talents} | {_clean_email(t.get("email")) for t in talents}
        try:
            for row in supabase.table("team_members").select("*").execute().data or []:
                if str(row.get("id")) in seen or _clean_email(row.get("email")) in seen:
                    continue
                skills = row.get("primary_skills") or row.get("skills") or []
                if isinstance(skills, str):
                    skills = [s.strip() for s in skills.split(",") if s.strip()]
                talents.append({**row, "id": str(row.get("id")), "primary_skills": skills})
        except Exception as e:
            logger.info(f"Supabase team_members query skipped: {e}")

    out = []
    for t in talents:
        matched = _match(t.get("primary_skills", []), wanted) if wanted else []
        score = int(round(100 * len(matched) / len(wanted))) if wanted else None
        details = {k: t.get(k, "") for k in ("headline", "location", "experience_level", "availability", "email", "bio")}
        details["compatibility_score"] = score
        out.append({
            "id": t["id"],
            "name": t.get("name", "Member"),
            "primary_skills": t.get("primary_skills", []),
            "portfolio_url": t.get("portfolio_url", ""),
            "created_at": t.get("created_at"),
            "compatibility_score": score,
            "is_recommended_match": bool(matched),
            "matched_skills": matched,
            "details": details,
            "synthetic": bool(t.get("synthetic")),
            "role": t.get("role"),
            "years": t.get("years"),
            "monthly_rate_pkr": t.get("monthly_rate_pkr"),
            "equity": t.get("equity"),
        })
    if wanted:
        out.sort(key=lambda x: (x["compatibility_score"] or 0), reverse=True)
    return {"talents": out, "total": len(out)}


@router.post("/portal/team/profile/create")
@router.post("/portal/team/register")
@router.post("/team/register")
def create_talent_profile(req: TalentProfileRequest, user: str = Depends(require_user)):
    req.email = ensure_same_user(user, req.email or (req.details.email if req.details else ""))
    entry = _talent_entry(str(uuid.uuid4()), req)
    if not entry["email"]:
        raise HTTPException(status_code=422, detail="An email is required so founders can reach you.")
    existing = store.portal_list("talent", entry["email"])
    if existing:
        return {"message": "You already have a profile. You can edit or delete it.", "profile": existing[0]}
    store.portal_put("talent", entry["id"], entry["email"], entry)
    _mirror("team_members", "insert", {k: entry[k] for k in (
        "id", "name", "headline", "primary_skills", "location", "experience_level", "availability", "email", "bio")})
    return {"message": "Profile created.", "profile": entry}


@router.put("/portal/team/profile/{profile_id}")
@router.put("/team/profile/{profile_id}")
def update_talent_profile(profile_id: str, req: TalentProfileRequest, user: str = Depends(require_user)):
    req.email = ensure_same_user(user, req.email or (req.details.email if req.details else ""))
    current = _require_owner(store.portal_get("talent", profile_id), user, "profile")
    entry = _talent_entry(profile_id, req, current.get("created_at"))
    store.portal_put("talent", profile_id, entry["email"], entry)
    _mirror("team_members", "update", {k: entry[k] for k in (
        "name", "primary_skills", "headline", "location", "experience_level", "availability", "bio")}, profile_id)
    return {"message": "Profile updated.", "profile": entry}


@router.delete("/portal/team/profile/{profile_id}")
@router.delete("/team/profile/{profile_id}")
def delete_talent_profile(profile_id: str, user: str = Depends(require_user)):
    _require_owner(store.portal_get("talent", profile_id), user, "profile")
    store.portal_delete("talent", profile_id)
    _mirror("team_members", "delete", row_id=profile_id)
    return {"message": "Profile deleted.", "id": profile_id}


# --- Fit scoring, pitch simulation and team planning -----------------------------

class ReportPayload(BaseModel):
    report: Dict[str, Any]
    ask_usd: Optional[float] = Field(default=None, ge=0, le=1_000_000_000)


class EvaluateRequest(ReportPayload):
    investor_id: str = Field(..., min_length=1, max_length=80)


def _check_report(report: Dict[str, Any]) -> Dict[str, Any]:
    if not isinstance(report, dict) or not isinstance(report.get("metrics"), dict):
        raise HTTPException(status_code=422, detail="Attach a full report (with its metrics) to score investor fit.")
    return report


@router.post("/portal/investor/matches")
def investor_matches(req: ReportPayload, user: str = Depends(require_user)):
    """Ranks every investor in the directory by how well they fit this report."""
    facts = network.report_facts(_check_report(req.report), req.ask_usd)
    investors = _visible(store.portal_list("investor"), user)
    by_id = {i["id"]: _public_investor(i, user) for i in investors}
    ranked = [r | {"investor": by_id[r["investor_id"]]} for r in network.rank(investors, facts) if r["investor_id"] in by_id]
    return {
        "ask_usd": round(facts["ask_usd"]),
        "score": round(facts["score"]),
        "sector": facts["sector"],
        "matches": ranked,
    }


@router.post("/portal/investor/evaluate")
def evaluate_pitch(req: EvaluateRequest, user: str = Depends(require_user)):
    """Simulates how one investor would respond to this report: fit, questions and indicative terms."""
    investor = store.portal_get("investor", req.investor_id)
    if not investor:
        raise HTTPException(status_code=404, detail="That investor is no longer listed.")
    investor = network.normalize_investor(investor)
    facts = network.report_facts(_check_report(req.report), req.ask_usd)
    return network.evaluate(investor, facts) | {"investor": _public_investor(investor, user)}


@router.post("/portal/team/plan")
def plan_team(req: ReportPayload, user: str = Depends(require_user)):
    """Recommends the first hires for this report, matched against the talent network."""
    return network.team_plan(_check_report(req.report), _visible(store.portal_list("talent"), user))


@router.get("/portal/network/meta")
def network_meta(user: str = Depends(require_user)):
    return {"investor_categories": network.CATEGORIES}
