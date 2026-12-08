# backend/tests/test_network.py
"""Simulated investor/talent network: seeding, fit scoring, pitch simulation, team plans and profiles."""
import os
import sys
import tempfile
import uuid

os.environ.setdefault("ORACLE_DB_PATH", os.path.join(tempfile.mkdtemp(), "test.db"))
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient  # noqa: E402
from app import network  # noqa: E402
from app.engine import run_deterministic_financial_engine  # noqa: E402
from app.main import app  # noqa: E402
from app.security import issue_token  # noqa: E402

client = TestClient(app)


def auth(email: str) -> dict:
    return {"Authorization": f"Bearer {issue_token(email)}"}


def make_report(sector="Health & Medical", price=25.0, cac=35.0, churn=0.04, name="ClinicQ"):
    assumptions = dict(unit_price_usd=price, variable_cost_fraction=0.25, cac_usd=cac, monthly_fixed_costs_usd=330.0,
                       monthly_growth_rate=0.1, monthly_churn_rate=churn, starting_customers=14, target_population=100000,
                       serviceable_fraction=0.05, achievable_share=0.05)
    metrics = dict(run_deterministic_financial_engine(assumptions, 1260, {"industry_success_rate": 0.69}, True,
                                                      idea="clinic queue app", industry=sector.lower()))
    return {"name": name, "detected_sector": sector, "target_location": "Islamabad, Pakistan",
            "feasibility_score": metrics["feasibility_score"], "metrics": metrics,
            "risks": [{"title": "Clinics slow to adopt software", "severity": "High"}],
            "input": {"idea": "An appointment and live-queue app for private clinics", "industry": sector, "location": "Islamabad"}}


def test_network_is_seeded_and_labelled():
    email = f"f-{uuid.uuid4().hex[:6]}@x.com"
    feed = client.get("/portal/investor/feed", headers=auth(email)).json()
    synthetic = [i for i in feed["investors"] if i.get("synthetic")]
    assert len(synthetic) >= 15
    assert {i["category"] for i in synthetic} >= {"apps", "capital_markets", "fintech", "impact", "credit"}
    assert any(d.get("synthetic") for d in feed["notifications"])
    talents = client.get("/portal/team/feed", headers=auth(email)).json()["talents"]
    assert sum(1 for t in talents if t.get("synthetic")) >= 15


def test_matches_rank_sector_specialists_above_out_of_thesis_funds():
    email = f"f-{uuid.uuid4().hex[:6]}@x.com"
    r = client.post("/portal/investor/matches", json={"report": make_report(), "ask_usd": 300000}, headers=auth(email))
    assert r.status_code == 200, r.text
    matches = r.json()["matches"]
    fit = {m["investor_id"]: m["fit"] for m in matches}
    assert fit["syn-inv-18"] > fit["syn-inv-04"]  # healthcare VC beats a fintech-only quant fund
    assert [m["fit"] for m in matches] == sorted((m["fit"] for m in matches), reverse=True)


def test_evaluation_is_deterministic_and_responds_to_economics():
    email = f"f-{uuid.uuid4().hex[:6]}@x.com"
    good = make_report()
    bad = make_report(price=6.0, cac=80.0, churn=0.2)
    body = lambda rep: {"report": rep, "investor_id": "syn-inv-18", "ask_usd": 300000}  # noqa: E731
    a = client.post("/portal/investor/evaluate", json=body(good), headers=auth(email)).json()
    b = client.post("/portal/investor/evaluate", json=body(good), headers=auth(email)).json()
    c = client.post("/portal/investor/evaluate", json=body(bad), headers=auth(email)).json()
    assert a["fit"] == b["fit"] and a["questions"] == b["questions"]
    assert c["fit"] < a["fit"]
    assert a["questions"] and a["reply"]
    if a["terms"]:
        assert a["terms"]["amount_usd"] > 0


def test_evaluate_requires_a_report_and_auth():
    assert client.post("/portal/investor/evaluate", json={"report": {}, "investor_id": "syn-inv-01"}).status_code == 401
    email = f"f-{uuid.uuid4().hex[:6]}@x.com"
    r = client.post("/portal/investor/evaluate", json={"report": {"name": "x"}, "investor_id": "syn-inv-01"}, headers=auth(email))
    assert r.status_code == 422


def test_synthetic_investors_reply_to_intro_requests():
    email = f"f-{uuid.uuid4().hex[:6]}@x.com"
    share = client.post("/predict/share", json={"is_public": True, "report_data": make_report()}, headers=auth(email))
    share_id = share.json().get("share_id") if share.status_code == 200 else None
    r = client.post("/portal/investor/connect", headers=auth(email), json={
        "investor_id": "syn-inv-18", "founder_name": "Test Founder", "founder_email": email,
        "startup_name": "ClinicQ", "message": "Would love 20 minutes to walk you through ClinicQ.", "report_share_id": share_id})
    assert r.status_code == 200, r.text
    req = r.json()["request"]
    assert req["simulated"] and req["status"] in ("accepted", "declined") and req["reply"]


def test_team_plan_matches_roles_and_splits_equity():
    email = f"f-{uuid.uuid4().hex[:6]}@x.com"
    r = client.post("/portal/team/plan", json={"report": make_report()}, headers=auth(email))
    assert r.status_code == 200, r.text
    plan = r.json()
    assert len(plan["roles"]) == 4
    assert any(c["synthetic"] for role in plan["roles"] for c in role["candidates"])
    assert abs(sum(e["pct"] for e in plan["equity"]) - 100) < 0.01


def test_profile_round_trip_and_privacy():
    email = f"p-{uuid.uuid4().hex[:6]}@x.com"
    assert client.get("/auth/profile").status_code == 401
    r = client.put("/auth/profile", headers=auth(email), json={"full_name": "Sara Khan", "company": "ClinicQ", "linkedin": "linkedin.com/in/sara"})
    assert r.status_code == 200
    prof = client.get("/auth/profile", headers=auth(email)).json()["profile"]
    assert prof["full_name"] == "Sara Khan" and prof["linkedin"].startswith("https://")
    # Partial updates merge
    client.put("/auth/profile", headers=auth(email), json={"city": "Lahore"})
    prof = client.get("/auth/profile", headers=auth(email)).json()["profile"]
    assert prof["company"] == "ClinicQ" and prof["city"] == "Lahore"
    other = client.get("/auth/profile", headers=auth(f"o-{uuid.uuid4().hex[:6]}@x.com")).json()["profile"]
    assert other == {}


def test_families_detects_sectors():
    assert "health" in network.families_of("Health & Medical")
    assert "fintech" in network.families_of("Fintech & Finance")


def test_member_investor_category_and_cheque_band_drive_scoring():
    email = f"i-{uuid.uuid4().hex[:6]}@x.com"
    r = client.post("/portal/investor/register", headers=auth(email), json={
        "business_name": "Test Capital", "investor_name": "Test Investor", "firm_type": "Venture capital",
        "ticket_size": "$250k – $1M", "focus_sectors": ["Healthcare & Wellness"], "location": "Karachi",
        "email": email, "category": "capital_markets", "stage": ["Seed", "Series A"]})
    assert r.status_code == 200, r.text
    feed = client.get("/portal/investor/feed", headers=auth(email)).json()["investors"]
    mine = next(i for i in feed if i["email"] == email)
    assert mine["category"] == "capital_markets" and mine["category_label"] == "Capital markets"
    assert mine["stage"] == ["Seed", "Series A"]
    norm = network.normalize_investor(mine)
    assert (norm["ticket_min_usd"], norm["ticket_max_usd"]) == (250_000, 1_000_000)
    # Unknown categories fall back to generalist
    assert network.normalize_investor({**mine, "category": "nope"})["category"] == "generalist"


def test_investor_contact_is_hidden_until_accepted():
    founder = f"f-{uuid.uuid4().hex[:6]}@x.com"
    inv_email = f"i-{uuid.uuid4().hex[:6]}@x.com"
    client.post("/portal/investor/register", headers=auth(inv_email), json={
        "business_name": "Quiet Capital", "investor_name": "Q Investor", "firm_type": "Angel investor",
        "ticket_size": "$10k – $50k", "focus_sectors": ["Technology"], "location": "Lahore", "email": inv_email})
    feed = client.get("/portal/investor/feed", headers=auth(founder)).json()["investors"]
    inv = next(i for i in feed if i.get("business_name") == "Quiet Capital")
    assert "email" not in inv and inv["contact_hidden"]
    # The investor still sees their own email
    own = client.get("/portal/investor/feed", headers=auth(inv_email)).json()["investors"]
    assert any(i.get("email") == inv_email for i in own)
    r = client.post("/portal/investor/connect", headers=auth(founder), json={
        "investor_id": inv["id"], "founder_name": "F", "founder_email": founder, "startup_name": "X", "message": "Hello there, quick intro?"})
    req_id = r.json()["request"]["id"]
    sent = client.get("/portal/requests/sent", headers=auth(founder)).json()["requests"]
    assert sent[0]["investor_email"] is None
    client.put(f"/portal/investor/requests/{req_id}", headers=auth(inv_email), json={"status": "accepted"})
    sent = client.get("/portal/requests/sent", headers=auth(founder)).json()["requests"]
    assert sent[0]["investor_email"] == inv_email
    feed = client.get("/portal/investor/feed", headers=auth(founder)).json()["investors"]
    assert next(i for i in feed if i["id"] == inv["id"])["email"] == inv_email
    # Matches never expose contact details
    m = client.post("/portal/investor/matches", headers=auth(f"o-{uuid.uuid4().hex[:6]}@x.com"), json={"report": make_report()}).json()
    assert all("email" not in x["investor"] for x in m["matches"])


def test_demo_sessions_are_private_and_seeded():
    r = client.post("/auth/demo", json={"role": "entrepreneur"})
    assert r.status_code == 200, r.text
    d = r.json()
    h = {"Authorization": f"Bearer {d['token']}"}
    reports = client.get(f"/predict/user-reports?email={d['email']}", headers=h).json()
    items = reports.get("reports", reports) if isinstance(reports, dict) else reports
    assert len(items) >= 3
    assert client.get("/auth/profile", headers=h).json()["profile"]["onboarded"]
    inv = client.post("/auth/demo", json={"role": "investor"}).json()
    hi = {"Authorization": f"Bearer {inv['token']}"}
    assert len(client.get("/portal/investor/requests", headers=hi).json()["requests"]) == 3
    # Another visitor never sees the demo investor's profile
    feed = client.get("/portal/investor/feed", headers=auth(f"o-{uuid.uuid4().hex[:6]}@x.com")).json()["investors"]
    assert not any(i.get("business_name") == "Demo Ventures" for i in feed)
    # Demo addresses can't be signed into or registered
    assert client.post("/auth/login", json={"email": d["email"], "password": "whatever123"}).status_code == 400
    assert client.post("/auth/signup", json={"email": d["email"], "password": "whatever123"}).status_code == 400


def test_health_reports_each_component():
    d = client.get("/health").json()
    assert d["status"] == "ok"
    assert d["checks"]["database"]["status"] == "ok"
    assert set(d["checks"]) >= {"api", "database", "llm", "live_research", "supabase", "network"}
