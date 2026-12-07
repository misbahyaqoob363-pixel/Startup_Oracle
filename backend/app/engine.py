# backend/app/engine.py
from typing import Dict, Any, Tuple, List, Optional
import math
import re
import html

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

_AMOUNT_RE = re.compile(
    r"(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakhs?|lacs?|lac|mn|m|million|crores?|cr|bn|b|billion)?\b",
    re.IGNORECASE,
)
_MULTIPLIERS = {
    "k": 1e3, "thousand": 1e3,
    "lakh": 1e5, "lakhs": 1e5, "lac": 1e5, "lacs": 1e5,
    "m": 1e6, "mn": 1e6, "million": 1e6,
    "cr": 1e7, "crore": 1e7, "crores": 1e7,
    "b": 1e9, "bn": 1e9, "billion": 1e9,
}
PKR_PER_USD = 277.0
DEFAULT_BUDGET_USD = 3500.0
PAKISTAN_HINTS = [
    "pak", "karachi", "lahore", "islamabad", "rawalpindi", "faisalabad", "multan",
    "peshawar", "quetta", "sialkot", "gujranwala", "hyderabad", "punjab", "sindh",
]


def is_pakistan_location(location: Optional[str]) -> bool:
    loc = (location or "").lower()
    return any(h in loc for h in PAKISTAN_HINTS)


def parse_budget_details(budget_str: Optional[str], location: Optional[str]) -> Dict[str, Any]:
    """Parses free-form budgets such as "PKR 50,000 - 200,000", "5 lakh", "$2k-10k" or "PKR 5M+".

    Ranges resolve to their midpoint. Returns the USD amount plus how it was derived so the
    report can tell the founder when a default was assumed.
    """
    raw = (budget_str or "").strip()
    text = raw.lower()
    amounts: List[float] = []
    for match in _AMOUNT_RE.finditer(text):
        try:
            value = float(match.group(1).replace(",", ""))
        except ValueError:
            continue
        suffix = (match.group(2) or "").lower()
        value *= _MULTIPLIERS.get(suffix, 1.0)
        if value > 0:
            amounts.append(value)

    if not amounts:
        return {"usd": DEFAULT_BUDGET_USD, "assumed": True, "currency": "PKR" if is_pakistan_location(location) else "USD"}

    value = (amounts[0] + amounts[1]) / 2.0 if len(amounts) >= 2 else amounts[0]
    says_usd = "$" in text or "usd" in text or "dollar" in text
    says_pkr = any(w in text for w in ["pkr", "rs", "₨", "rupee", "lakh", "lac", "crore"])
    if says_pkr or (is_pakistan_location(location) and not says_usd):
        return {"usd": value / PKR_PER_USD, "assumed": False, "currency": "PKR"}
    return {"usd": value, "assumed": False, "currency": "USD"}


def parse_user_budget_usd(budget_str: str, location: str) -> float:
    return float(parse_budget_details(budget_str, location)["usd"])


INDUSTRY_KEYWORDS: List[Tuple[str, List[str]]] = [
    ("Fintech & Finance", ["payment", "wallet", "loan", "lending", "invoice", "ledger", "bank", "fintech", "insurance", "credit", "remittance", "bnpl", "khata", "raast"]),
    ("Health & Medical", ["clinic", "doctor", "patient", "hospital", "pharma", "medicine", "health", "diagnostic", "lab test", "therapy", "dental"]),
    ("Education", ["tutor", "student", "school", "course", "mdcat", "exam", "learning", "teacher", "university", "edtech", "academy"]),
    ("Agriculture", ["farm", "farmer", "crop", "orchard", "mandi", "livestock", "dairy", "seed", "fertili", "agri", "citrus", "mango", "tube-well", "tubewell"]),
    ("Logistics & Transport", ["logistic", "courier", "delivery fleet", "truck", "freight", "shipping", "ride", "transport", "warehouse", "last-mile", "cargo"]),
    ("Food & Consumer Services", ["food", "meal", "tiffin", "restaurant", "kitchen", "chef", "bakery", "catering", "grocery", "salon", "laundry", "cafe"]),
    ("E-commerce & Retail", ["e-commerce", "ecommerce", "online store", "marketplace", "retail", "shop", "fashion", "apparel", "dropship", "kiryana"]),
    ("Real Estate", ["property", "real estate", "rent", "rental", "housing", "plot", "apartment", "tenant", "landlord"]),
    ("Energy & Cleantech", ["solar", "energy", "recycl", "scrap", "battery", "ev ", "electric vehicle", "waste", "clean", "carbon"]),
    ("Manufacturing & Hardware", ["manufactur", "factory", "hardware", "spare part", "textile", "assembly", "machin", "3d print"]),
    ("Media & Entertainment", ["media", "content", "video", "music", "gaming", "game", "podcast", "influencer", "streaming"]),
    ("Technology", ["saas", "software", "app", "platform", "ai ", "api", "dashboard", "crm", "erp", "automation"]),
]


def detect_industry(idea: str) -> str:
    """Keyword-based sector detection used when the founder leaves industry on auto-detect."""
    text = f" {(idea or '').lower()} "
    best, best_hits = "Technology", 0
    for industry, keywords in INDUSTRY_KEYWORDS:
        hits = sum(1 for k in keywords if k in text)
        if hits > best_hits:
            best, best_hits = industry, hits
    return best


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
        "price": 30.0, "var_cost": 0.20, "fixed": 1400.0, "cac": 25.0,
        "risk_multiplier": 0.92, "growth": 0.14, "churn": 0.05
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

def _num(source: Dict[str, Any], key: str, default: float, lo: float, hi: float) -> float:
    try:
        value = float(source.get(key, default))
        if math.isnan(value) or math.isinf(value):
            value = default
    except (TypeError, ValueError):
        value = default
    return max(lo, min(value, hi))


def _clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(value, hi))


def run_deterministic_financial_engine(
    assumptions: Any,
    budget_usd: float,
    evidence: Optional[Dict[str, Any]] = None,
    is_pakistan: bool = True,
    **kwargs: Any
) -> EngineMetricsResult:
    """Deterministic unit-economics model behind every number in the report.

    All figures come from the assumptions (LLM-proposed or sector defaults), the founder's budget
    and the dataset survival prior. Nothing here is randomised or derived from the idea text's hash,
    so the same inputs always produce the same report and every score can be explained.
    """
    if not isinstance(assumptions, dict):
        assumptions = {}
    if evidence is None:
        evidence = kwargs.get("dataset_evidence") or {}
    budget_usd = max(0.0, float(budget_usd or 0.0))

    ind_str = str(
        kwargs.get("industry") or evidence.get("detected_industry") or evidence.get("industry")
        or assumptions.get("industry") or ""
    ).lower()
    profile = resolve_sector_profile(ind_str)

    # 1. Assumptions, bounded to sane ranges so a bad LLM value cannot blow up the model
    unit_price = _num(assumptions, "unit_price_usd", profile["price"], 0.25, 20000.0)
    var_cost_frac = _num(assumptions, "variable_cost_fraction", profile["var_cost"], 0.10, 0.85)
    cac = _num(assumptions, "cac_usd", profile["cac"], 2.0, 5000.0)
    # Without an explicit figure, fixed overhead scales with the founder's budget: a PKR 2 lakh
    # side-project does not carry the overhead of a funded team.
    default_fixed = _clamp(budget_usd * 0.05, profile["fixed"] * 0.35, profile["fixed"] * 1.5) if budget_usd > 0 else profile["fixed"]
    fixed_costs = _num(assumptions, "monthly_fixed_costs_usd", default_fixed, 50.0, 250000.0)
    monthly_growth = _num(assumptions, "monthly_growth_rate", profile["growth"], 0.0, 0.60)
    churn = _num(assumptions, "monthly_churn_rate", profile["churn"], 0.01, 0.35)

    inferred_starting_cust = max(10, min(int(budget_usd / max(cac * 2.5, 10.0)), 350))
    start_cust = int(_num(assumptions, "starting_customers", inferred_starting_cust, 1, 5000))

    target_pop = int(_num(assumptions, "target_population", 100000, 100, 250_000_000))
    serv_frac = _num(assumptions, "serviceable_fraction", 0.05, 0.001, 1.0)
    ach_share = _num(assumptions, "achievable_share", 0.05, 0.001, 1.0)

    tam = target_pop * unit_price * 12
    sam = tam * serv_frac
    som = sam * ach_share
    customer_ceiling = max(target_pop * serv_frac * ach_share, start_cust * 2.0)

    # 2. Month-by-month projection (logistic growth toward the obtainable-market ceiling)
    initial_acquisition = start_cust * cac
    cash = budget_usd - initial_acquisition
    customers = float(start_cust)
    months: List[Dict[str, float]] = []
    operating_breakeven: Optional[int] = None
    runway_months: Optional[int] = None
    min_cash = cash
    for m in range(1, 37):
        headroom = max(0.0, 1.0 - customers / customer_ceiling)
        new_customers = customers * monthly_growth * headroom
        lost_customers = customers * churn
        customers = max(0.0, customers + new_customers - lost_customers)
        revenue = customers * unit_price
        variable = revenue * var_cost_frac
        acquisition = new_customers * cac
        costs = variable + fixed_costs + acquisition
        net = revenue - costs
        cash += net
        min_cash = min(min_cash, cash)
        if operating_breakeven is None and net >= 0:
            operating_breakeven = m
        if runway_months is None and cash < 0:
            runway_months = m
        months.append({
            "month": m, "customers": customers, "revenue": revenue,
            "costs": costs, "net": net, "cash": cash,
        })

    first_year = months[:12]
    total_rev_12m = sum(x["revenue"] for x in first_year)
    net_profit_12m = sum(x["net"] for x in first_year)
    funding_gap = max(0.0, -min_cash)
    base_breakeven_months = operating_breakeven or 36

    # 3. Unit economics: LTV = (price x gross margin) / churn
    unit_gross_margin = unit_price * (1.0 - var_cost_frac)
    ltv = unit_gross_margin / churn
    raw_ltv_cac = round(ltv / cac, 2) if cac > 0 else 3.0
    ltv_cac = round(_clamp(raw_ltv_cac, 0.1, 15.0), 2)
    payback_months = round(cac / unit_gross_margin, 1) if unit_gross_margin > 0 else None

    # 4. Pakistan working-capital friction (collection lag pushes cash break-even out)
    working_capital_drag_months = 0.0
    working_capital_drag_reason = None
    usd_currency_burn_risk = None
    if is_pakistan:
        is_cod_sector = any(k in ind_str for k in ["e-commerce", "ecommerce", "retail", "logistics", "transport", "food", "delivery", "consumer"])
        is_b2b_sector = any(k in ind_str for k in ["technology", "software", "enterprise", "b2b", "saas", "fintech", "finance", "manufacturing"])
        is_tech_saas = any(k in ind_str for k in ["technology", "software", "saas", "fintech", "ai", "platform", "app"])
        if is_cod_sector:
            working_capital_drag_months = 2.5
            working_capital_drag_reason = "Cash-on-delivery courier settlement cycle (+2.5 months before cash lands)"
        elif is_b2b_sector:
            working_capital_drag_months = 3.5
            working_capital_drag_reason = "60–90 day enterprise invoice payment terms (+3.5 months before cash lands)"
        else:
            working_capital_drag_months = 1.5
            working_capital_drag_reason = "Merchant settlement and working-capital friction (+1.5 months)"
        if is_tech_saas:
            usd_currency_burn_risk = "Cloud and API bills are charged in USD while revenue is in PKR (adds 12–18% cost variance)"

    breakeven_months = int(round(base_breakeven_months + working_capital_drag_months))
    breakeven_months = max(2, min(breakeven_months, 36))

    # 5. Market timing & asset weight (keyword rules, documented in analyze_asset_weight_and_timing)
    idea_text = str(kwargs.get("idea") or assumptions.get("idea") or "")
    fx = PKR_PER_USD if is_pakistan else 1.0
    timing = analyze_asset_weight_and_timing(idea_text, ind_str, budget_usd * fx) if idea_text else {
        "is_asset_heavy": False, "is_underfunded_heavy_asset": False,
        "timing_score": 0, "timing_notes": [], "timing_verdict": "Neutral",
    }

    # 6. Feasibility: a transparent weighted blend of five factors
    p0 = _clamp(float(evidence.get("industry_success_rate", 0.50) or 0.50), 0.20, 0.90)
    factor_scores = {
        "peer_survival": p0,
        "unit_economics": _clamp(ltv_cac / 4.0, 0.10, 1.0),
        "breakeven_speed": _clamp(1.20 - breakeven_months / 24.0, 0.10, 1.0),
        "capital_sufficiency": 1.0 if funding_gap <= 0 else _clamp(budget_usd / (budget_usd + funding_gap), 0.10, 1.0),
        "market_timing": _clamp(0.50 + timing["timing_score"] / 40.0, 0.10, 0.90),
    }
    factor_weights = {
        "peer_survival": 0.30, "unit_economics": 0.25, "breakeven_speed": 0.20,
        "capital_sufficiency": 0.15, "market_timing": 0.10,
    }
    raw_feasibility = sum(factor_scores[k] * w for k, w in factor_weights.items())
    risk_mult = profile["risk_multiplier"]
    adjusted = raw_feasibility / risk_mult
    if timing["is_underfunded_heavy_asset"]:
        adjusted *= 0.75
    feasibility_val = round(_clamp(adjusted, 0.15, 0.95), 2)

    currency_symbol = "PKR " if is_pakistan else "$"

    def money(usd_value: float) -> str:
        v = usd_value * fx
        sign = "-" if v < 0 else ""
        return f"{sign}{currency_symbol}{abs(int(round(v))):,}"

    factor_details = {
        "peer_survival": (
            "Peer survival",
            f"{int(round(p0 * 100))}% of comparable startups in the dataset are still operating",
        ),
        "unit_economics": (
            "Unit economics",
            f"Each customer is worth {ltv_cac}x what it costs to acquire (healthy is 3x+)",
        ),
        "breakeven_speed": (
            "Break-even speed",
            f"Cash break-even projected around month {breakeven_months}",
        ),
        "capital_sufficiency": (
            "Capital sufficiency",
            "Budget covers the path to break-even" if funding_gap <= 0
            else f"Needs about {money(funding_gap)} more than the stated budget",
        ),
        "market_timing": (
            "Market timing",
            timing["timing_verdict"] if timing["timing_notes"] else "No strong macro tailwind or headwind detected",
        ),
    }
    score_breakdown = [
        {
            "key": k,
            "label": factor_details[k][0],
            "weight": factor_weights[k],
            "score": int(round(factor_scores[k] * 100)),
            "detail": factor_details[k][1],
        }
        for k in factor_weights
    ]

    # 7. Gates
    exceeds_18m_gate = breakeven_months > 18
    launch_readiness = int(round(feasibility_val * (0.80 if exceeds_18m_gate else 1.0) * 100))
    launch_readiness = max(20, min(launch_readiness, 98))
    dealbreakers = {
        "break_even_within_18m": not exceeds_18m_gate,
        "break_even_within_budget": bool(funding_gap <= budget_usd * 0.25),
        "ltv_cac_healthy": bool(ltv_cac >= 2.0),
        "regulatory_compliant": True,
        "independent_of_single_platform": True,
    }
    if timing["is_underfunded_heavy_asset"]:
        dealbreakers["break_even_within_budget"] = False

    top_factors_for: List[str] = []
    top_factors_against: List[str] = []
    if p0 >= 0.55:
        top_factors_for.append(f"Comparable startups survive at a {int(p0 * 100)}% rate in this sector")
    elif p0 < 0.40:
        top_factors_against.append(f"Only {int(p0 * 100)}% of comparable startups in this sector are still operating")
    if ltv_cac >= 3.0:
        top_factors_for.append(f"Strong unit economics: each customer returns {ltv_cac}x their acquisition cost")
    elif ltv_cac < 2.0:
        top_factors_against.append(f"Weak unit economics: customers return only {ltv_cac}x their acquisition cost")
    else:
        top_factors_against.append(f"Tight margins: LTV/CAC of {ltv_cac}x leaves little room for marketing mistakes")
    if breakeven_months <= 12:
        top_factors_for.append(f"Fast path to break-even (about {breakeven_months} months)")
    elif exceeds_18m_gate:
        top_factors_against.append(f"Break-even at month {breakeven_months} is beyond the 18-month survival window")
    if funding_gap <= 0:
        top_factors_for.append("The stated budget is enough to reach break-even in the base case")
    else:
        top_factors_against.append(f"Funding gap: about {money(funding_gap)} needed beyond the current budget")
    if working_capital_drag_reason:
        top_factors_against.append(working_capital_drag_reason)
    if usd_currency_burn_risk:
        top_factors_against.append(usd_currency_burn_risk)
    for note in timing["timing_notes"]:
        (top_factors_for if "tailwind" in note.lower() else top_factors_against).append(note)
    if timing["is_underfunded_heavy_asset"]:
        top_factors_against.insert(0, "Capital-heavy model (fleet, warehousing or machinery) on a bootstrap budget under PKR 1M")

    projection = [
        {
            "month": int(x["month"]),
            "customers": int(round(x["customers"])),
            "revenue": int(round(x["revenue"] * fx)),
            "costs": int(round(x["costs"] * fx)),
            "net": int(round(x["net"] * fx)),
            "cash": int(round(x["cash"] * fx)),
        }
        for x in months[:24]
    ]

    metrics_payload = {
        "feasibility_score": feasibility_val,
        "score_breakdown": score_breakdown,
        "risk_multiplier": risk_mult,
        "survival_rate_p0": f"{int(p0 * 100)}%",
        "ltv_cac_ratio": ltv_cac,
        "ltv_formatted": money(ltv),
        "cac_formatted": money(cac),
        "payback_months": payback_months,
        "gross_margin_pct": int(round((1.0 - var_cost_frac) * 100)),
        "breakeven_months": f"{breakeven_months} months" if base_breakeven_months < 36 else "36+ months",
        "breakeven_month_value": breakeven_months,
        "operating_breakeven_month": operating_breakeven,
        "base_breakeven_months": f"{base_breakeven_months} months",
        "runway_months": runway_months,
        "funding_gap": int(round(funding_gap * fx)),
        "funding_gap_formatted": money(funding_gap),
        "launch_readiness": f"{launch_readiness}%",
        "expected_year1_sales_pkr": int(round(total_rev_12m * PKR_PER_USD)),
        "asset_weight": "Capital-heavy physical operations" if timing["is_asset_heavy"] else "Asset-light model",
        "market_timing": timing["timing_verdict"],
        "market_timing_notes": timing["timing_notes"],
        "working_capital_drag": working_capital_drag_reason,
        "usd_currency_burn_risk": usd_currency_burn_risk,
        "currency": "PKR" if is_pakistan else "USD",
        "fx_rate_pkr_per_usd": PKR_PER_USD,
        "budget_formatted": money(budget_usd),
        "revenue_12m": int(round(total_rev_12m * fx)),
        "revenue_12m_p50": money(total_rev_12m),
        "net_profit_12m_value": int(round(net_profit_12m * fx)),
        "net_profit_12m": money(net_profit_12m),
        "tam": int(round(tam * fx)),
        "sam": int(round(sam * fx)),
        "som": int(round(som * fx)),
        "tam_formatted": money(tam),
        "sam_formatted": money(sam),
        "som_formatted": money(som),
        "monthly_projection": projection,
        "assumptions_used": {
            "unit_price": money(unit_price),
            "variable_cost_pct": int(round(var_cost_frac * 100)),
            "cac": money(cac),
            "monthly_fixed_costs": money(fixed_costs),
            "monthly_growth_pct": round(monthly_growth * 100, 1),
            "monthly_churn_pct": round(churn * 100, 1),
            "starting_customers": start_cust,
            "target_population": target_pop,
            "serviceable_pct": round(serv_frac * 100, 1),
            "achievable_pct": round(ach_share * 100, 1),
        },
        "dealbreakers": dealbreakers,
        "top_factors_for": top_factors_for,
        "top_factors_against": top_factors_against,
        # Raw, unformatted inputs so the financial model can be re-run with overrides (/predict/model)
        "model_inputs": {
            "unit_price_usd": round(unit_price, 4),
            "variable_cost_fraction": round(var_cost_frac, 4),
            "cac_usd": round(cac, 4),
            "monthly_fixed_costs_usd": round(fixed_costs, 2),
            "monthly_growth_rate": round(monthly_growth, 4),
            "monthly_churn_rate": round(churn, 4),
            "starting_customers": start_cust,
            "target_population": target_pop,
            "serviceable_fraction": round(serv_frac, 5),
            "achievable_share": round(ach_share, 5),
            "budget_usd": round(budget_usd, 2),
            "industry": ind_str,
            "industry_success_rate": round(p0, 4),
            "is_pakistan": bool(is_pakistan),
        },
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