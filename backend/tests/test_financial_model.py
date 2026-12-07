# backend/tests/test_financial_model.py
"""The interactive financial model must reproduce the report's numbers and respond sensibly to edits."""
import os
import sys
import tempfile

os.environ.setdefault("ORACLE_DB_PATH", os.path.join(tempfile.mkdtemp(), "test.db"))
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient  # noqa: E402
from app.engine import run_deterministic_financial_engine  # noqa: E402
from app.main import app  # noqa: E402

client = TestClient(app)

BASE = dict(
    unit_price_usd=20.0, variable_cost_fraction=0.4, cac_usd=15.0, monthly_fixed_costs_usd=900.0,
    monthly_growth_rate=0.12, monthly_churn_rate=0.06, starting_customers=40, target_population=200000,
    serviceable_fraction=0.05, achievable_share=0.05,
)


def run_model(**overrides):
    body = {**BASE, "budget_usd": 3000, "industry": "food & consumer services", "industry_success_rate": 0.55,
            "is_pakistan": True, "idea": "lunch subscription", **overrides}
    r = client.post("/predict/model", json=body)
    assert r.status_code == 200, r.text
    return r.json()


def test_engine_exposes_reusable_model_inputs():
    m = run_deterministic_financial_engine(BASE, 3000, {"industry_success_rate": 0.55}, True,
                                           idea="lunch subscription", industry="food & consumer services")
    inputs = m["model_inputs"]
    assert inputs["unit_price_usd"] == 20.0 and inputs["budget_usd"] == 3000
    # Feeding the stored inputs back through the endpoint reproduces the report exactly
    replay = run_model(**{k: inputs[k] for k in BASE})
    assert replay["feasibility_score"] == m["feasibility_score"]
    assert replay["monthly_projection"] == m["monthly_projection"]


def test_model_responds_to_assumption_changes():
    base = run_model()
    cheaper = run_model(cac_usd=5.0)
    assert cheaper["ltv_cac_ratio"] > base["ltv_cac_ratio"]
    pricier = run_model(unit_price_usd=30.0)
    assert pricier["revenue_12m"] > base["revenue_12m"]
    leaky = run_model(monthly_churn_rate=0.25)
    assert leaky["feasibility_score"] <= base["feasibility_score"]


def test_model_rejects_nonsense():
    body = {**BASE, "budget_usd": 3000, "unit_price_usd": -5}
    assert client.post("/predict/model", json=body).status_code == 422
