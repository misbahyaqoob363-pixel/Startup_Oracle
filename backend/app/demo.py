# backend/app/demo.py
"""Explore-the-demo sessions: a private, throwaway account per visitor, pre-loaded with sample data.

Each visitor gets their own account so nobody's demo changes what another visitor sees. Demo accounts
have no password (they can't be signed into again) and are removed after DEMO_TTL_HOURS.
"""
import copy
import json
import os
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

from app import store

DEMO_DOMAIN = "demo.startup-oracle.local"
DEMO_TTL_HOURS = 24
_FIXTURE = os.path.join(os.path.dirname(__file__), "demo_reports.json")

PROFILES: Dict[str, Dict[str, Any]] = {
    "entrepreneur": {
        "full_name": "Demo Founder", "title": "Founder & CEO", "company": "ColdLink", "company_stage": "Building an MVP",
        "sector": "Agriculture & AgriTech", "city": "Lahore", "country": "Pakistan",
        "bio": "Exploring three ideas before committing savings to one.",
        "goal": "Which of my three ideas should I build first?",
    },
    "investor": {
        "full_name": "Demo Investor", "title": "Partner", "company": "Demo Ventures", "sector": "Apps & SaaS",
        "city": "Karachi", "country": "Pakistan", "bio": "Pre-seed and seed cheques into software for Pakistan's SMEs.",
    },
    "team": {
        "full_name": "Demo Talent", "title": "Product designer", "company": "", "sector": "UI/UX Design, Figma, User Research",
        "city": "Islamabad", "country": "Pakistan", "bio": "Five years designing mobile-first products for first-time internet users.",
    },
}


def is_demo(email: str) -> bool:
    return (email or "").lower().endswith("@" + DEMO_DOMAIN)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def _sample_reports() -> List[Dict[str, Any]]:
    try:
        with open(_FIXTURE, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return []


def _seed_reports(email: str) -> List[Dict[str, Any]]:
    out = []
    for i, base in enumerate(_sample_reports()):
        rep = copy.deepcopy(base)
        rid = uuid.uuid4().hex[:12]
        rep["analysis_id"] = rid
        rep["created_at"] = _iso(_now() - timedelta(hours=2 + i * 26))
        store.save_report(email, rid, rep)
        out.append(rep)
    return out


def _seed_investor(email: str) -> None:
    pid = str(uuid.uuid4())
    store.portal_put("investor", pid, email, {
        "id": pid, "business_name": "Demo Ventures", "investor_name": "Demo Investor", "firm_type": "Angel syndicate",
        "ticket_size": "$10k – $50k", "focus_sectors": ["Technology", "Healthcare & Wellness", "Agriculture & AgriTech"],
        "location": "Karachi, Pakistan", "team": ["Demo Investor"], "email": email, "website": "",
        "thesis": "Pre-seed and seed cheques into software for Pakistan's SMEs. We like founders who sell before they build.",
        "category": "apps", "category_label": "Apps & SaaS", "stage": ["Pre-seed", "Seed"],
        "created_at": _iso(_now()), "updated_at": _iso(_now()), "demo": True,
    })
    # A small inbox so the investor workspace has something to act on.
    founders = [("Sara Khan", "AppointHub"), ("Bilal Ahmed", "ColdLink"), ("Ayesha Noor", "TiffinBox")]
    reports = {r["name"]: r for r in _sample_reports()}
    for i, (name, startup) in enumerate(founders):
        share_id = None
        if startup in reports:
            share_id = uuid.uuid4().hex[:12]
            store.save_share(share_id, None, reports[startup], owner=email)
        rid = str(uuid.uuid4())
        store.portal_put("meeting", rid, email, {
            "id": rid, "investor_id": pid, "investor_email": email, "founder_name": name,
            "founder_email": f"founder{i + 1}@{DEMO_DOMAIN}", "startup_name": startup,
            "message": f"Hi! I'm building {startup}. The full report with financials and risks is attached. Would you have 20 minutes this week?",
            "preferred_slot": "Flexible", "report_share_id": share_id, "status": "pending",
            "created_at": _iso(_now() - timedelta(hours=3 + i * 9)), "sample": True,
        })


def _seed_talent(email: str) -> None:
    pid = str(uuid.uuid4())
    store.portal_put("talent", pid, email, {
        "id": pid, "name": "Demo Talent", "primary_skills": ["UI/UX Design", "Figma", "User Research", "Prototyping"],
        "headline": "Product designer · mobile-first, Urdu-first", "location": "Islamabad, Pakistan",
        "experience_level": "Mid-level", "availability": "Full-time", "email": email,
        "bio": PROFILES["team"]["bio"], "portfolio_url": "", "created_at": _iso(_now()), "updated_at": _iso(_now()), "demo": True,
    })


def create_demo_account(role: str) -> str:
    """Creates and seeds a fresh demo account for the role; returns its email."""
    purge_expired()
    email = f"demo-{secrets.token_hex(5)}@{DEMO_DOMAIN}"
    store.create_user(email, None, name=PROFILES[role]["full_name"])
    store.set_role(email, role)
    store.set_profile(email, {**PROFILES[role], "onboarded": True, "demo": True, "updated_at": _iso(_now())})
    _seed_reports(email)  # every role can open sample reports
    if role == "investor":
        _seed_investor(email)
    elif role == "team":
        _seed_talent(email)
    return email


def purge_expired() -> int:
    """Deletes demo accounts (and everything they own) older than DEMO_TTL_HOURS."""
    cutoff = _iso(_now() - timedelta(hours=DEMO_TTL_HOURS))
    return store.purge_users_like(f"demo-%@{DEMO_DOMAIN}", cutoff)
