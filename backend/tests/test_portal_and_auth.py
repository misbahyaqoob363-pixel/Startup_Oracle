# backend/tests/test_portal_and_auth.py
"""API tests for accounts, session tokens, ownership rules and founder-consented listings."""
import os
import sys
import tempfile
import uuid

os.environ.setdefault("ORACLE_DB_PATH", os.path.join(tempfile.mkdtemp(), "test.db"))
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient  # noqa: E402
from app import store  # noqa: E402
from app.main import app  # noqa: E402
from app.security import issue_token, verify_token  # noqa: E402

client = TestClient(app)


def auth(email: str) -> dict:
    return {"Authorization": f"Bearer {issue_token(email)}"}


def unique(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}@x.com"


def test_signup_login_and_password_rules():
    email = unique("a")
    assert client.post("/auth/signup", json={"email": email, "password": "short"}).status_code in (400, 422)
    r = client.post("/auth/signup", json={"email": email, "password": "longenough1"})
    assert r.status_code == 200 and verify_token(r.json()["token"]) == email
    assert client.post("/auth/login", json={"email": email, "password": "wrongpassword"}).status_code in (400, 401)
    r = client.post("/auth/login", json={"email": email, "password": "longenough1"})
    assert r.status_code == 200 and client.get("/auth/me", headers={"Authorization": f"Bearer {r.json()['token']}"}).json()["email"] == email


def test_tokens_cannot_be_forged():
    token = issue_token("alice@x.com")
    payload, sig = token.rsplit(".", 1)
    assert verify_token(payload + "." + sig[:-2] + "AA") is None
    assert client.get("/auth/me", headers={"Authorization": "Bearer junk"}).status_code == 401


def test_google_login_requires_verified_token():
    r = client.post("/auth/google", json={"email": "victim@x.com"})
    assert r.status_code in (400, 401, 422, 503)


def test_reports_are_private():
    owner, other = unique("owner"), unique("other")
    store.save_report(owner, "r1", {"analysis_id": "r1", "name": "Secret idea", "feasibility_score": 0.8, "metrics": {}})
    assert client.get("/predict/user-reports").status_code == 401
    assert client.get(f"/predict/user-reports?email={owner}", headers=auth(other)).status_code == 403
    mine = client.get("/predict/user-reports", headers=auth(owner)).json()["reports"]
    assert [r["name"] for r in mine] == ["Secret idea"]
    assert client.post("/predict/delete-report", json={"analysis_id": "r1"}, headers=auth(other)).status_code == 404
    assert client.get("/predict/user-reports", headers=auth(owner)).json()["reports"]


def test_share_links_can_only_be_revoked_by_owner():
    owner, other = unique("sharer"), unique("stranger")
    report = {"analysis_id": "s1", "name": "Shared idea", "metrics": {}}
    share_id = client.post("/predict/share", json={"is_public": True, "report_data": report}, headers=auth(owner)).json()["share_id"]
    client.post("/predict/share", json={"is_public": False, "share_id": share_id}, headers=auth(other))
    assert client.get(f"/predict/share/{share_id}").status_code == 200
    client.post("/predict/share", json={"is_public": False, "share_id": share_id}, headers=auth(owner))
    assert client.get(f"/predict/share/{share_id}").status_code == 404


def _investor(email: str, name: str = "Alpha Capital") -> dict:
    return {
        "business_name": name, "investor_name": "Sara", "firm_type": "Angel", "ticket_size": "$10k–$50k",
        "focus_sectors": ["Fintech", "fintech", "Agritech"], "location": "Karachi", "team": [], "email": email,
    }


def test_investor_profile_ownership():
    inv, mallory = unique("inv"), unique("mallory")
    created = client.post("/portal/investor/register", json=_investor(inv), headers=auth(inv)).json()["profile"]
    assert created["focus_sectors"] == ["Fintech", "Agritech"]  # de-duplicated
    # Creating a profile under someone else's email is refused
    assert client.post("/portal/investor/register", json=_investor(inv), headers=auth(mallory)).status_code == 403
    # A second profile for the same account returns the existing one
    assert client.post("/portal/investor/register", json=_investor(inv), headers=auth(inv)).json()["profile"]["id"] == created["id"]
    # Someone else cannot edit or delete it
    assert client.put(f"/portal/investor/profile/{created['id']}", json=_investor(mallory, "Hijack"), headers=auth(mallory)).status_code == 403
    assert client.delete(f"/portal/investor/profile/{created['id']}", headers=auth(mallory)).status_code == 403
    # The owner can
    upd = client.put(f"/portal/investor/profile/{created['id']}", json=_investor(inv, "Alpha II"), headers=auth(inv))
    assert upd.json()["profile"]["business_name"] == "Alpha II"
    assert any(i["id"] == created["id"] for i in client.get("/portal/investor/feed", headers=auth(mallory)).json()["investors"])
    assert client.delete(f"/portal/investor/profile/{created['id']}", headers=auth(inv)).status_code == 200


def test_intro_request_inbox():
    inv, founder = unique("inbox"), unique("ali")
    profile = client.post("/portal/investor/register", json=_investor(inv), headers=auth(inv)).json()["profile"]
    r = client.post("/portal/investor/connect", headers=auth(founder), json={
        "investor_id": profile["id"], "founder_name": "Ali", "founder_email": founder,
        "startup_name": "TiffinBox", "message": "Would love 20 minutes to walk you through our traction.",
    })
    assert r.status_code == 200
    inbox = client.get("/portal/investor/requests", headers=auth(inv)).json()["requests"]
    assert inbox and inbox[0]["startup_name"] == "TiffinBox"
    rid = inbox[0]["id"]
    assert client.put(f"/portal/investor/requests/{rid}", json={"status": "accepted"}, headers=auth(founder)).status_code == 403
    assert client.put(f"/portal/investor/requests/{rid}", json={"status": "accepted"}, headers=auth(inv)).json()["request"]["status"] == "accepted"
    assert client.get("/portal/requests/sent", headers=auth(founder)).json()["requests"][0]["status"] == "accepted"


def test_talent_matching_is_honest():
    hina = unique("hina")
    client.post("/portal/team/register", json={"name": "Hina", "primary_skills": ["React", "Node.js"], "email": hina}, headers=auth(hina))
    feed = client.get("/portal/team/feed", headers=auth(hina)).json()["talents"]
    me = next(t for t in feed if t["details"]["email"] == hina)
    assert me["compatibility_score"] is None  # no fabricated score without a target
    matched = client.get("/portal/team/feed?target_skills=react,marketing", headers=auth(hina)).json()["talents"]
    me = next(t for t in matched if t["details"]["email"] == hina)
    assert me["compatibility_score"] == 50 and me["matched_skills"] == ["react"]


def test_listing_requires_saved_high_score_report():
    founder, other = unique("lister"), unique("someone")
    store.save_report(founder, "low1", {"analysis_id": "low1", "name": "LowIdea", "feasibility_score": 0.5, "metrics": {}})
    store.save_report(founder, "hi1", {"analysis_id": "hi1", "name": "HighIdea", "feasibility_score": 0.82, "metrics": {}, "target_location": "Lahore"})
    body = lambda rid: {"report": {"analysis_id": rid, "feasibility_score": 0.99}, "founder_name": "Ali"}  # noqa: E731
    assert client.post("/predict/publish", json=body("low1"), headers=auth(founder)).status_code == 400  # client score ignored
    assert client.post("/predict/publish", json=body("hi1"), headers=auth(other)).status_code == 404
    r = client.post("/predict/publish", json=body("hi1"), headers=auth(founder))
    assert r.status_code == 200
    listing = r.json()["listing"]
    assert listing["founder_email"] == founder and listing["probability"] == 82
    assert client.delete(f"/portal/listings/{listing['id']}", headers=auth(other)).status_code == 403
    assert client.get("/portal/listings", headers=auth(founder)).json()["listings"][0]["name"] == "HighIdea"
    assert client.delete(f"/portal/listings/{listing['id']}", headers=auth(founder)).status_code == 200
