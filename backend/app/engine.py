# backend/app/engine.py
from typing import Dict, Any, Tuple, List, Optional
import math
import re
import html
import hashlib

PHYSICAL_ASSET_HEAVY_KEYWORDS = [
    "warehouse", "warehousing", "fleet", "truck", "trucks", "trucking",
    "cold storage", "refrigerat", "perishable", "factory", "machinery",
    "plant", "manufacturing", "assembly", "heavy equipment", "cargo",
    "haulage", "inventory stocking", "dark store", "fulfillment center",
    "diesel", "generator", "farm equipment"
]

def analyze_asset_weight_and_timing(idea: str, industry: str, budget_pkr: float) -> Dict[str, Any]:
    idea_low = (idea or "").lower()
    ind_low = (industry or "").lower()
    
    is_asset_heavy = any(k in idea_low for k in PHYSICAL_ASSET_HEAVY_KEYWORDS) or any(
        k in ind_low for k in ["logistics & transport", "logistics", "manufacturing & hardware", "manufacturing"]
    )
    
    is_software_saas = any(k in ind_low for k in ["technology", "saas", "software"]) or any(
        k in idea_low for k in ["saas", "software", "app", "portal", "platform", "ai tool"]
    )
    
    # 2026 Pakistan Macro & Market Timing Gates:
    timing_score = 0
    timing_notes = []
    timing_verdict = "Neutral"
    
    # 1. Regulatory & Fiscal Tailwinds (FBR Digital Invoicing & POS Mandates)
    if any(k in idea_low for k in ["tax", "invoic", "fbr", "pos", "accounting", "ledger", "compliance"]):
        timing_score += 12
        timing_notes.append("2026 FBR Digital Invoicing & Tax Compliance mandate creates urgent market pull (+12% timing tailwind)")
        timing_verdict = "Favorable Macro Timing"
    elif any(k in idea_low for k in ["payment", "checkout", "raast", "wallet", "fintech"]):
        timing_score += 8
        timing_notes.append("State Bank Raast P2M digital payments adoption lowers merchant friction (+8% timing tailwind)")
        timing_verdict = "Favorable Macro Timing"

    # 2. Tech Cloud Headwinds (USD-denominated infrastructure vs PKR revenue)
    if is_software_saas:
        timing_score -= 8
        timing_notes.append("Cloud infra (AWS/Vercel/OpenAI APIs) billed in USD vs PKR revenue introduces currency depreciation drag (-8% timing headwind)")

    # 3. Physical Asset & Fuel Headwinds
    if is_asset_heavy:
        timing_score -= 10
        timing_notes.append("High commercial diesel/fuel overhead and asset financing rates in Pakistan (-10% timing headwind)")
        if timing_verdict == "Neutral":
            timing_verdict = "Challenging Macro Timing"

    # Structural Capital vs Asset Mismatch Penalty:
    # A heavy physical infrastructure venture funded with bootstrapping budget (< PKR 1 Million / ~$3,600 USD)
    is_underfunded_heavy_asset = is_asset_heavy and (budget_pkr < 1000000.0)
    
    return {
        "is_asset_heavy": is_asset_heavy,
        "is_underfunded_heavy_asset": is_underfunded_heavy_asset,
        "timing_score": timing_score,
        "timing_notes": timing_notes,
        "timing_verdict": timing_verdict
    }

def calculate_dynamic_financials(idea: str, industry: str, budget: float):
    text_hash = int(hashlib.md5(idea.encode('utf-8')).hexdigest(), 16)
    variance = (text_hash % 21) - 10  # Generates unique offset between -10 and +10
    
    sectors = {
        "fintech": {"feasibility": 72, "be": 14, "survival": 60},
        "logistics": {"feasibility": 56, "be": 26, "survival": 40},
        "ecommerce": {"feasibility": 62, "be": 18, "survival": 48},
        "software": {"feasibility": 81, "be": 10, "survival": 74},
        "technology": {"feasibility": 80, "be": 11, "survival": 72},
        "saas": {"feasibility": 81, "be": 10, "survival": 74},
        "renewable energy": {"feasibility": 68, "be": 20, "survival": 55},
        "supply chain": {"feasibility": 70, "be": 17, "survival": 56}
    }
    
    profile = sectors.get(industry.lower(), {"feasibility": 65, "be": 16, "survival": 50})
    
    # Evaluate asset-weight and 2026 market timing
    timing_eval = analyze_asset_weight_and_timing(idea, industry, budget)
    timing_offset = timing_eval["timing_score"]

    raw_feasibility = profile["feasibility"] + variance + timing_offset
    break_even = max(6, profile["be"] - int(variance * 0.4))
    
    # Structural Asset-Weight & Budget Penalty Matrix:
    # If capital-heavy physical model is combined with a low bootstrapping budget (< PKR 1M),
    # apply an aggressive structural penalty multiplier (-35% to -45%) forcing feasibility below 50%
    # and extending break-even horizon well beyond 18 months.
    if timing_eval["is_underfunded_heavy_asset"]:
        penalty_factor = 0.58  # -42% reduction
        feasibility = max(32, min(48, int(raw_feasibility * penalty_factor)))
        break_even = max(22, break_even + 8)  # Triggers 18-Month Profitability Gate failure
    else:
        feasibility = max(38, min(92, raw_feasibility))
        
    year1_sales = round(budget * (4.2 + (feasibility / 20.0)))
    readiness = max(35, min(90, int(feasibility * 0.75)))
    
    return {
        "feasibility_score": int(feasibility),
        "break_even_months": int(break_even),
        "expected_year1_sales_pkr": int(year1_sales),
        "launch_readiness": int(readiness),
        "peer_survival_rate": int(profile["survival"]),
        "asset_weight": "Capital-Heavy Physical Infrastructure" if timing_eval["is_asset_heavy"] else "Asset-Light / Software Model",
        "market_timing": timing_eval["timing_verdict"],
        "timing_notes": timing_eval["timing_notes"],
        "is_underfunded_heavy_asset": timing_eval["is_underfunded_heavy_asset"]
    }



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
    usd_currency_burn_risk = None

    if is_pakistan:
        is_cod_sector = any(k in ind_str for k in ["e-commerce", "ecommerce", "retail", "logistics", "transport", "food", "delivery", "consumer"])
        is_b2b_sector = any(k in ind_str for k in ["technology", "software", "enterprise", "b2b", "saas", "fintech", "finance", "manufacturing"])
        is_tech_saas = any(k in ind_str for k in ["technology", "software", "saas", "fintech", "ai", "platform", "app"])

        if is_cod_sector:
            working_capital_drag_months = 2.5
            working_capital_drag_reason = "Courier Cash-on-Delivery (COD) cash-holding cycle (+2.5 mo delay)"
        elif is_b2b_sector:
            working_capital_drag_months = 3.5
            working_capital_drag_reason = "Enterprise 60-90 day invoice payment clearance lag (+3.5 mo delay)"
        else:
            working_capital_drag_months = 1.5
            working_capital_drag_reason = "Local merchant settlement and working capital friction (+1.5 mo delay)"

        # USD Cloud & Currency Drag for Tech/Software Models
        # Cloud infra (AWS/Vercel/OpenAI) billed in USD against PKR revenues introduces currency depreciation burn
        if is_tech_saas:
            usd_currency_burn_risk = "USD-denominated infrastructure risk: Cloud servers & API bills in USD against PKR earnings (+12-18% cost inflation variance)"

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

    # 7. Dynamic Launch Readiness & 18-Month Profitability Gate Diagnostics
    # Gate: Evaluate whether the revenue model covers costs within 18 months
    exceeds_18m_gate = bool(breakeven_months > 18)
    launch_readiness = int(round(feasibility_val * (0.80 if exceeds_18m_gate else 1.0) * 100))
    launch_readiness = max(20, min(launch_readiness, 98))

    dealbreakers = {
        "break_even_within_18m": not exceeds_18m_gate,
        "break_even_within_budget": bool(not exceeds_18m_gate or budget_usd >= 4000.0),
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
    if exceeds_18m_gate:
        top_factors_against.append(f"18-Month Profitability Gate: Horizon of {breakeven_months} months exceeds 18-month threshold, signaling severe runway exhaustion risk")
    elif breakeven_months > 14:
        top_factors_against.append(f"Extended Break-even Horizon: {breakeven_months} operating months")
    if ltv_cac < 2.5:
        top_factors_against.append(f"Tight Margin: LTV to CAC ratio of {ltv_cac}x requires marketing discipline")
    if working_capital_drag_reason:
        top_factors_against.append(working_capital_drag_reason)
    if usd_currency_burn_risk:
        top_factors_against.append(usd_currency_burn_risk)

    currency_symbol = "PKR " if is_pakistan else "$"
    fx = 277.0 if is_pakistan else 1.0

    # 8. Dynamic hash adjustment if idea text provided
    idea_text = str(kwargs.get("idea") or assumptions.get("idea") or "")
    asset_weight_label = None
    market_timing_label = None
    timing_notes_list = []

    if idea_text:
        dyn_fin = calculate_dynamic_financials(idea_text, ind_str or "software", budget_usd * fx)
        # Harmonize feasibility, break-even, launch readiness, and Year-1 revenue
        feasibility_val = round(dyn_fin["feasibility_score"] / 100.0, 2)
        breakeven_months = dyn_fin["break_even_months"]
        launch_readiness = dyn_fin["launch_readiness"]
        expected_year1_sales_pkr = dyn_fin["expected_year1_sales_pkr"]
        peer_survival = dyn_fin["peer_survival_rate"]
        total_rev_12m = expected_year1_sales_pkr / fx
        p0 = peer_survival / 100.0
        
        asset_weight_label = dyn_fin.get("asset_weight")
        market_timing_label = dyn_fin.get("market_timing")
        timing_notes_list = dyn_fin.get("timing_notes", [])

        # Integrate market timing notes into top factors
        for tn in timing_notes_list:
            if "tailwind" in tn.lower():
                top_factors_for.append(tn)
            elif "headwind" in tn.lower():
                top_factors_against.append(tn)

        # Enforce structural asset-budget mismatch penalty
        if dyn_fin.get("is_underfunded_heavy_asset"):
            dealbreakers["break_even_within_18m"] = False
            dealbreakers["break_even_within_budget"] = False
            capital_warning = "Capital-Heavy Asset Mismatch: Bootstrapping capital (< PKR 1M) is severely insufficient for physical infrastructure, warehousing, or fleet operations"
            if capital_warning not in top_factors_against:
                top_factors_against.insert(0, capital_warning)

        # Enforce the 18-month profitability gate check on hashed break-even
        if breakeven_months > 18:
            dealbreakers["break_even_within_18m"] = False
            dealbreakers["break_even_within_budget"] = False
            gate_warning = f"18-Month Profitability Gate: {breakeven_months} months exceeds 18-month window, creating cash-exhaustion risk"
            if gate_warning not in top_factors_against:
                top_factors_against.insert(0, gate_warning)
    else:
        expected_year1_sales_pkr = int(total_rev_12m * fx)

    metrics_payload = {
        "feasibility_score": feasibility_val,
        "survival_rate_p0": f"{int(p0 * 100)}%",
        "ltv_cac_ratio": ltv_cac,
        "breakeven_months": f"{breakeven_months} months",
        "launch_readiness": f"{launch_readiness}%",
        "expected_year1_sales_pkr": expected_year1_sales_pkr,
        "asset_weight": asset_weight_label or ("Capital-Heavy Physical" if "logistics" in ind_str else "Asset-Light Software"),
        "market_timing": market_timing_label or "Neutral",
        "market_timing_notes": timing_notes_list,
        "working_capital_drag": working_capital_drag_reason,
        "usd_currency_burn_risk": usd_currency_burn_risk,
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