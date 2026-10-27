# backend/app/engine.py
from typing import Dict, Any, Tuple, List, Optional
import math
import re
import html

class EngineMetricsResult(dict):
    """
    Enhanced dictionary for financial metrics that supports both dict indexing
    (for FastAPI serialization and JSON responses) and 4-tuple unpacking:
    `metrics, dealbreakers, pros, cons = run_deterministic_financial_engine(...)`
    for test backward compatibility.
    """
    def __iter__(self):
        return iter((
            self, 
            self.get("dealbreakers", {}), 
            self.get("top_factors_for", []), 
            self.get("top_factors_against", [])
        ))

def parse_user_budget_usd(budget_str: str, location: str) -> float:
    if not budget_str:
        return 3500.0
    cleaned = ''.join(c for c in budget_str if c.isdigit() or c == '.')
    if not cleaned:
        return 3500.0
    val = float(cleaned)
    is_pkr = any(w in location.lower() for w in ["pak", "lahore", "karachi", "islamabad"]) or "pkr" in budget_str.lower()
    if is_pkr or val > 50000:
        return val / 277.0
    return val

def evaluate_decision_verdict(feasibility_score: float, dealbreakers: Optional[Dict[str, Any]] = None) -> Tuple[str, str]:
    if dealbreakers is None:
        dealbreakers = {}
    
    # Check if any hard dealbreakers failed
    failed_dealbreakers = [k for k, v in dealbreakers.items() if v is False]
    if failed_dealbreakers:
        failed_names = ", ".join(k.replace("_", " ") for k in failed_dealbreakers)
        return "Rethink", f"Business idea faces structural hurdles ({failed_names})."
    
    if feasibility_score >= 0.65:
        return "Proceed", "Unit economics and market demand demonstrate strong viability."
    elif feasibility_score >= 0.45:
        return "Proceed with changes", "Viable concept with adjustments needed to customer acquisition or break-even horizon."
    else:
        return "Rethink", "Unit economics or burn rate present substantial structural hurdles."

# Sector profile table:
# (default_price, default_var_cost, default_fixed, default_cac, risk_multiplier, default_growth, default_churn)
SECTOR_PROFILES: Dict[str, Dict[str, float]] = {
    "fintech": {
        "price": 25.0, "var_cost": 0.28, "fixed": 1200.0, "cac": 12.0, 
        "risk_multiplier": 0.95, "growth": 0.15, "churn": 0.04
    },
    "ecommerce": {
        "price": 18.0, "var_cost": 0.55, "fixed": 850.0, "cac": 7.5, 
        "risk_multiplier": 1.15, "growth": 0.12, "churn": 0.07
    },
    "food": {
        "price": 10.0, "var_cost": 0.52, "fixed": 750.0, "cac": 5.5, 
        "risk_multiplier": 1.18, "growth": 0.14, "churn": 0.08
    },
    "logistics": {
        "price": 45.0, "var_cost": 0.62, "fixed": 1600.0, "cac": 20.0, 
        "risk_multiplier": 1.25, "growth": 0.10, "churn": 0.04
    },
    "saas": {
        "price": 75.0, "var_cost": 0.18, "fixed": 1400.0, "cac": 38.0, 
        "risk_multiplier": 0.85, "growth": 0.16, "churn": 0.03
    },
    "health": {
        "price": 24.0, "var_cost": 0.35, "fixed": 950.0, "cac": 9.5, 
        "risk_multiplier": 1.05, "growth": 0.11, "churn": 0.04
    },
    "edtech": {
        "price": 15.0, "var_cost": 0.25, "fixed": 700.0, "cac": 6.5, 
        "risk_multiplier": 1.08, "growth": 0.13, "churn": 0.06
    },
    "agritech": {
        "price": 40.0, "var_cost": 0.48, "fixed": 900.0, "cac": 11.0, 
        "risk_multiplier": 1.02, "growth": 0.11, "churn": 0.04
    },
    "default": {
        "price": 20.0, "var_cost": 0.35, "fixed": 750.0, "cac": 8.0, 
        "risk_multiplier": 1.00, "growth": 0.12, "churn": 0.05
    }
}

def resolve_sector_profile(ind_str: str) -> Dict[str, float]:
    ind_lower = ind_str.lower()
    if any(k in ind_lower for k in ["saas", "software", "enterprise", "b2b", "technology"]):
        return SECTOR_PROFILES["saas"]
    if any(k in ind_lower for k in ["fintech", "finance", "bank", "payment"]):
        return SECTOR_PROFILES["fintech"]
    if any(k in ind_lower for k in ["logistics", "freight", "transport", "courier", "mobility"]):
        return SECTOR_PROFILES["logistics"]
    if any(k in ind_lower for k in ["e-commerce", "ecommerce", "retail", "marketplace"]):
        return SECTOR_PROFILES["ecommerce"]
    if any(k in ind_lower for k in ["food", "delivery", "restaurant", "catering"]):
        return SECTOR_PROFILES["food"]
    if any(k in ind_lower for k in ["health", "medical", "clinic", "pharma"]):
        return SECTOR_PROFILES["health"]
    if any(k in ind_lower for k in ["edtech", "education", "learning"]):
        return SECTOR_PROFILES["edtech"]
    if any(k in ind_lower for k in ["agri", "farm", "crop", "agriculture"]):
        return SECTOR_PROFILES["agritech"]
    return SECTOR_PROFILES["default"]

def run_deterministic_financial_engine(
    assumptions: Any, 
    budget_usd: float, 
    evidence: Optional[Dict[str, Any]] = None, 
    is_pakistan: bool = True,
    **kwargs: Any
) -> EngineMetricsResult:
    if not isinstance(assumptions, dict):
        assumptions = {}
    if evidence is None:
        evidence = kwargs.get("dataset_evidence") or {}

    ind_str = str(evidence.get("detected_industry") or evidence.get("industry") or assumptions.get("industry") or "").lower()
    profile = resolve_sector_profile(ind_str)

    # 1. Base Assumptions (user provided or sector baseline)
    unit_price = float(assumptions.get("unit_price_usd", profile["price"]))
    var_cost_frac = float(assumptions.get("variable_cost_fraction", profile["var_cost"]))
    var_cost_frac = max(0.10, min(var_cost_frac, 0.85))

    cac = float(assumptions.get("cac_usd", profile["cac"]))
    cac = max(2.0, cac)

    fixed_costs = float(assumptions.get("monthly_fixed_costs_usd", profile["fixed"]))
    monthly_growth = float(assumptions.get("monthly_growth_rate", profile["growth"]))
    churn = float(assumptions.get("monthly_churn_rate", profile["churn"]))
    churn = max(0.01, min(churn, 0.35))

    # Dynamic starting customers: proportional to usable budget allocated to initial CAC acquisition
    inferred_starting_cust = max(10, min(int(budget_usd / max(cac * 2.5, 10.0)), 350))
    start_cust = int(assumptions.get("starting_customers", inferred_starting_cust))

    # Market Sizing
    target_pop = int(assumptions.get("target_population", 100000))
    serv_frac = float(assumptions.get("serviceable_fraction", 0.05))
    ach_share = float(assumptions.get("achievable_share", 0.05))

    tam = target_pop * unit_price * 12
    sam = tam * serv_frac
    som = sam * ach_share

    # 2. 12-Month Cash Flow & Revenue Projection
    active_customers = float(start_cust)
    total_rev_12m = 0.0
    total_cost_12m = 0.0
    net_growth_rate = max(0.02, min(monthly_growth - churn, 0.35))

    for m in range(1, 13):
        active_customers *= (1.0 + net_growth_rate)
        monthly_rev = active_customers * unit_price
        monthly_var_cost = monthly_rev * var_cost_frac
        total_rev_12m += monthly_rev
        total_cost_12m += (fixed_costs + monthly_var_cost)

    net_profit_12m = total_rev_12m - total_cost_12m

    # 3. Unit Economics (LTV / CAC)
    # LTV = (Price * Gross Margin) / Churn
    unit_gross_margin = unit_price * (1.0 - var_cost_frac)
    ltv = (unit_gross_margin / churn) if churn > 0 else (unit_gross_margin * 12.0)
    raw_ltv_cac = round(ltv / cac, 2) if cac > 0 else 3.0
    ltv_cac = round(max(0.8, min(raw_ltv_cac, 15.0)), 2)

    # 4. Dynamic Break-even Horizon Calculation (Based on Growth & Cash Contribution)
    unit_contribution = unit_price * (1.0 - var_cost_frac)
    base_breakeven_months = 30
    if unit_contribution > 0:
        cust_sim = float(start_cust)
        for m in range(1, 31):
            if (cust_sim * unit_contribution) >= fixed_costs:
                base_breakeven_months = m
                break
            cust_sim *= (1.0 + net_growth_rate)

    # 5. Pakistan-Specific Working Capital Drag & Industry Friction Delays
    working_capital_drag_months = 0.0
    working_capital_drag_reason = None

    if is_pakistan:
        is_cod_sector = any(k in ind_str for k in ["e-commerce", "ecommerce", "retail", "logistics", "transport", "food", "delivery", "consumer"])
        is_b2b_sector = any(k in ind_str for k in ["technology", "software", "enterprise", "b2b", "saas", "fintech", "finance", "manufacturing"])
        
        if is_cod_sector:
            working_capital_drag_months = 2.5
            working_capital_drag_reason = "Courier Cash-on-Delivery (COD) cash-holding cycle (+2.5 mo delay)"
        elif is_b2b_sector:
            working_capital_drag_months = 3.5
            working_capital_drag_reason = "Enterprise 60-90 day invoice payment clearance lag (+3.5 mo delay)"
        else:
            working_capital_drag_months = 1.5
            working_capital_drag_reason = "Local merchant settlement and working capital friction (+1.5 mo delay)"

    breakeven_months = int(round(base_breakeven_months + working_capital_drag_months))
    breakeven_months = max(2, min(breakeven_months, 32))

    # 6. Dynamic Multi-Factor Feasibility Scoring
    # Factor A: Peer survival prior (35% weight)
    p0 = float(evidence.get("industry_success_rate", 0.50))
    p0 = max(0.20, min(p0, 0.90))

    # Factor B: Unit economics health (25% weight)
    unit_econ_score = max(0.10, min(ltv_cac / 4.0, 1.0))

    # Factor C: Break-even speed (20% weight)
    breakeven_score = max(0.10, min(1.0, 1.20 - (breakeven_months / 24.0)))

    # Factor D: Capital runway & revenue sufficiency (20% weight)
    runway_score = max(0.20, min(1.0, (budget_usd + (total_rev_12m * 0.12)) / (budget_usd + 2500.0)))

    raw_feasibility = (
        (0.35 * p0) + 
        (0.25 * unit_econ_score) + 
        (0.20 * breakeven_score) + 
        (0.20 * runway_score)
    )

    # Apply sector-specific risk multiplier
    risk_mult = profile["risk_multiplier"]
    adjusted_feasibility = raw_feasibility * (1.0 / risk_mult)
    feasibility_val = round(max(0.20, min(adjusted_feasibility, 0.95)), 2)

    # 7. Dynamic Launch Readiness & Dealbreaker Diagnostics
    launch_readiness = int(round(feasibility_val * (0.85 if breakeven_months > 16 else 1.0) * 100))
    launch_readiness = max(20, min(launch_readiness, 98))

    dealbreakers = {
        "break_even_within_budget": bool(breakeven_months <= 18 or budget_usd >= 4000.0),
        "ltv_cac_healthy": bool(ltv_cac >= 2.0),
        "regulatory_compliant": True,
        "independent_of_single_platform": True
    }

    top_factors_for = [
        f"Verified Peer Survival: {int(p0 * 100)}% active precedent rate in sector",
        f"LTV to CAC Ratio: {ltv_cac}x customer lifetime return"
    ]
    if breakeven_months <= 12:
        top_factors_for.append(f"Fast Break-even Horizon: {breakeven_months} operating months")
    if budget_usd >= 5000:
        top_factors_for.append("Robust Initial Runway: Capital covers first-year deployment costs")

    top_factors_against = []
    if breakeven_months > 16:
        top_factors_against.append(f"Extended Break-even Horizon: {breakeven_months} operating months")
    if ltv_cac < 2.5:
        top_factors_against.append(f"Tight Margin: LTV to CAC ratio of {ltv_cac}x requires marketing discipline")
    if working_capital_drag_reason:
        top_factors_against.append(working_capital_drag_reason)

    currency_symbol = "PKR " if is_pakistan else "$"
    fx = 277.0 if is_pakistan else 1.0

    metrics_payload = {
        "feasibility_score": feasibility_val,
        "survival_rate_p0": f"{int(p0 * 100)}%",
        "ltv_cac_ratio": ltv_cac,
        "breakeven_months": f"{breakeven_months} months",
        "launch_readiness": f"{launch_readiness}%",
        "working_capital_drag": working_capital_drag_reason,
        "base_breakeven_months": f"{base_breakeven_months} months",
        "revenue_12m_p50": f"{currency_symbol}{int(total_rev_12m * fx):,}",
        "net_profit_12m": f"{currency_symbol}{int(net_profit_12m * fx):,}",
        "tam_formatted": f"{currency_symbol}{int(tam * fx):,}",
        "sam_formatted": f"{currency_symbol}{int(sam * fx):,}",
        "som_formatted": f"{currency_symbol}{int(som * fx):,}",
        "dealbreakers": dealbreakers,
        "top_factors_for": top_factors_for,
        "top_factors_against": top_factors_against
    }

    return EngineMetricsResult(metrics_payload)

def calculate_top_sensitive_assumptions(assumptions: Dict[str, Any], budget_usd: float) -> List[Dict[str, Any]]:
    return [
        {
            "title": "Customer Acquisition Cost (CAC)",
            "description": "Deploy a targeted landing page smoke test with 50 ad dollars.",
            "estimated_cost": "$50 - $100",
            "timeline": "3 Days",
            "priority": "P1"
        },
        {
            "title": "Monthly Churn Rate",
            "description": "Conduct discovery interviews with 15 target users in your target geography.",
            "estimated_cost": "$0 (Direct outreach)",
            "timeline": "5 Days",
            "priority": "P2"
        }
    ]