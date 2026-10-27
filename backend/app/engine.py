# backend/app/engine.py
from typing import Dict, Any, Tuple, List
import re
import html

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

def run_deterministic_financial_engine(
    assumptions: Any, 
    budget_usd: float, 
    evidence: Dict[str, Any], 
    is_pakistan: bool
) -> Dict[str, Any]:
    if not isinstance(assumptions, dict):
        assumptions = {}

    # Extract industry context from evidence to tailor default economic assumptions dynamically
    ind_str = str(evidence.get("detected_industry") or evidence.get("industry") or assumptions.get("industry") or "").lower()

    # Dynamic baseline defaults anchored to sector unit economics
    if any(k in ind_str for k in ["fintech", "finance"]):
        default_price = 25.0
        default_var_cost = 0.30
        default_fixed = 1200.0
        default_cac = 12.0
    elif any(k in ind_str for k in ["e-commerce", "ecommerce", "retail"]):
        default_price = 18.0
        default_var_cost = 0.55
        default_fixed = 800.0
        default_cac = 7.0
    elif any(k in ind_str for k in ["food", "delivery", "consumer"]):
        default_price = 10.0
        default_var_cost = 0.50
        default_fixed = 700.0
        default_cac = 5.0
    elif any(k in ind_str for k in ["logistics", "freight", "transport"]):
        default_price = 45.0
        default_var_cost = 0.60
        default_fixed = 1500.0
        default_cac = 18.0
    elif any(k in ind_str for k in ["enterprise", "software", "saas", "b2b"]):
        default_price = 75.0
        default_var_cost = 0.25
        default_fixed = 1800.0
        default_cac = 40.0
    elif any(k in ind_str for k in ["health", "medical"]):
        default_price = 22.0
        default_var_cost = 0.38
        default_fixed = 900.0
        default_cac = 9.0
    elif any(k in ind_str for k in ["edtech", "education"]):
        default_price = 15.0
        default_var_cost = 0.30
        default_fixed = 650.0
        default_cac = 6.0
    elif any(k in ind_str for k in ["agritech", "agriculture"]):
        default_price = 35.0
        default_var_cost = 0.50
        default_fixed = 850.0
        default_cac = 10.0
    else:
        default_price = 15.0
        default_var_cost = 0.35
        default_fixed = 600.0
        default_cac = 6.0

    unit_price = float(assumptions.get("unit_price_usd", default_price))
    # Starting customers dynamically scaled by initial budget
    inferred_starting_cust = max(15, min(int(budget_usd / (default_cac * 3.0)), 200))
    start_cust = int(assumptions.get("starting_customers", inferred_starting_cust))
    monthly_growth = float(assumptions.get("monthly_growth_rate", 0.12))
    churn = float(assumptions.get("monthly_churn_rate", 0.05))
    var_cost_frac = float(assumptions.get("variable_cost_fraction", default_var_cost))
    cac = float(assumptions.get("cac_usd", default_cac))
    fixed_costs = float(assumptions.get("monthly_fixed_costs_usd", default_fixed))

    target_pop = int(assumptions.get("target_population", 120000))
    serv_frac = float(assumptions.get("serviceable_fraction", 0.04))
    ach_share = float(assumptions.get("achievable_share", 0.05))

    tam = target_pop * unit_price * 12
    sam = tam * serv_frac
    som = sam * ach_share

    active_customers = start_cust
    total_rev_12m = 0.0
    total_cost_12m = 0.0
    
    for m in range(1, 13):
        active_customers = int(active_customers * (1.0 + monthly_growth - churn))
        monthly_rev = active_customers * unit_price
        monthly_var_cost = monthly_rev * var_cost_frac
        total_rev_12m += monthly_rev
        total_cost_12m += (fixed_costs + monthly_var_cost)

    net_profit_12m = total_rev_12m - total_cost_12m

    # Realistic economic sanity clamping
    churn = max(0.08, min(churn, 0.35))
    var_cost_frac = max(0.40, min(var_cost_frac, 0.85))
    cac = max(4.0, cac)

    arpu_annual = unit_price * 12
    customer_lifetime_months = 1.0 / churn if churn > 0 else 10.0
    # Realistic customer retention ceiling (average tiffin / meal subscription is 4 to 10 months)
    customer_lifetime_months = min(customer_lifetime_months, 10.0)
    
    ltv = (arpu_annual * (1.0 - var_cost_frac)) * (customer_lifetime_months / 12.0)
    raw_ltv_cac = round(ltv / cac, 2) if cac > 0 else 3.2
    # Bounded between 1.2x and 5.5x for realistic food/consumer startup unit economics
    ltv_cac = round(max(1.2, min(raw_ltv_cac, 5.5)), 2)

    monthly_unit_margin = (unit_price * (1.0 - var_cost_frac)) - (fixed_costs / max(start_cust, 1))
    if monthly_unit_margin > 0:
        base_breakeven_months = int(fixed_costs / monthly_unit_margin)
        base_breakeven_months = max(3, min(base_breakeven_months, 24))
    else:
        base_breakeven_months = 14

    # Pakistan-specific working capital drag & cash flow clearance lags:
    # 1. E-commerce, logistics, and food delivery: cash-on-delivery (COD) courier holding cycles add ~2.5 months.
    # 2. B2B / Enterprise / Corporate tech: 60-90 day invoice clearance and procurement delays add ~3.5 months.
    ind_str = str(evidence.get("detected_industry") or evidence.get("industry") or assumptions.get("industry") or "").lower()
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
    breakeven_months = max(3, min(breakeven_months, 30))

    p0 = float(evidence.get("industry_success_rate", 0.40))
    raw_score = (0.40 * p0) + (0.30 * min(ltv_cac / 5.0, 1.0)) + (0.30 * (1.0 if breakeven_months <= 12 else 0.6))
    feasibility_val = round(raw_score, 2)

    currency_symbol = "PKR " if is_pakistan else "$"
    fx = 277.0 if is_pakistan else 1.0

    return {
        "feasibility_score": feasibility_val,
        "survival_rate_p0": f"{int(p0 * 100)}%",
        "ltv_cac_ratio": f"{ltv_cac}",
        "breakeven_months": f"{breakeven_months} months",
        "working_capital_drag": working_capital_drag_reason,
        "base_breakeven_months": f"{base_breakeven_months} months",
        "revenue_12m_p50": f"{currency_symbol}{int(total_rev_12m * fx):,}",
        "net_profit_12m": f"{currency_symbol}{int(net_profit_12m * fx):,}",
        "tam_formatted": f"{currency_symbol}{int(tam * fx):,}",
        "sam_formatted": f"{currency_symbol}{int(sam * fx):,}",
        "som_formatted": f"{currency_symbol}{int(som * fx):,}"
    }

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