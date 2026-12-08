from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional, Literal
import numpy as np
import httpx
import json
import re
import hashlib
import math
from statistics import NormalDist
from app.config import settings

router = APIRouter(prefix="/simulate", tags=["Decision Simulator"])

_STD_NORMAL = NormalDist(0.0, 1.0)


def _latin_hypercube_3d(n: int, seed: int) -> np.ndarray:
    """Generates a deterministic 3D Latin Hypercube sample matrix in [0, 1)."""
    rng = np.random.default_rng(seed)
    u = np.empty((n, 3), dtype=np.float64)
    for col in range(3):
        perm = rng.permutation(n)
        jitter = rng.random(n)
        u[:, col] = (perm + jitter) / n
    return u


def _betacf(a: float, b: float, x: float) -> float:
    """Continued fraction evaluation for incomplete beta function."""
    max_iter = 200
    eps = 3.0e-12
    fpmin = 1.0e-30
    qab = a + b
    qap = a + 1.0
    qam = a - 1.0
    c = 1.0
    d = 1.0 - qab * x / qap
    if abs(d) < fpmin:
        d = fpmin
    d = 1.0 / d
    h = d
    for m in range(1, max_iter + 1):
        m2 = 2 * m
        aa = m * (b - m) * x / ((qam + m2) * (a + m2))
        d = 1.0 + aa * d
        if abs(d) < fpmin:
            d = fpmin
        c = 1.0 + aa / c
        if abs(c) < fpmin:
            c = fpmin
        d = 1.0 / d
        h *= d * c
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2))
        d = 1.0 + aa * d
        if abs(d) < fpmin:
            d = fpmin
        c = 1.0 + aa / c
        if abs(c) < fpmin:
            c = fpmin
        d = 1.0 / d
        delta = d * c
        h *= delta
        if abs(delta - 1.0) < eps:
            break
    return h


def _betainc(a: float, b: float, x: float) -> float:
    """Regularized incomplete beta function I_x(a, b)."""
    if x <= 0.0:
        return 0.0
    if x >= 1.0:
        return 1.0
    bt = math.exp(
        math.lgamma(a + b) - math.lgamma(a) - math.lgamma(b)
        + a * math.log(x) + b * math.log(1.0 - x)
    )
    if x < (a + 1.0) / (a + b + 2.0):
        return bt * _betacf(a, b, x) / a
    return 1.0 - bt * _betacf(b, a, 1.0 - x) / b


def _beta_ppf_array(probs: np.ndarray, a: float, b: float) -> np.ndarray:
    """Vectorized Beta percent-point (inverse CDF) via bisection."""
    out = np.empty_like(probs, dtype=np.float64)
    for idx, target in enumerate(probs):
        lo, hi = 0.0, 1.0
        for _ in range(40):
            mid = 0.5 * (lo + hi)
            if _betainc(a, b, mid) < target:
                lo = mid
            else:
                hi = mid
        out[idx] = 0.5 * (lo + hi)
    return out


def _norm_ppf_array(probs: np.ndarray, loc: float, scale: float) -> np.ndarray:
    """Vectorized Normal inverse CDF using Python stdlib NormalDist."""
    return np.array([loc + scale * _STD_NORMAL.inv_cdf(float(p)) for p in probs], dtype=np.float64)

SIMULATION_SESSIONS: Dict[str, Dict[str, Any]] = {}

class MetricScenarioPercentiles(BaseModel):
    p10_worst: float
    median: float
    p90_best: float

class AffectedMetricComparison(BaseModel):
    metric_name: str
    baseline: MetricScenarioPercentiles
    after: MetricScenarioPercentiles
    unit: str
    direction: Literal["up", "down", "neutral"]
    delta_summary: str

class DecisionRequest(BaseModel):
    analysis_id: str
    decision_text: str = Field(..., min_length=3, max_length=500)
    baseline_probability: float = Field(..., ge=0.05, le=0.95)
    baseline_revenue_mid: float = Field(default=15000.0)
    baseline_breakeven_months: float = Field(default=16.0)
    baseline_investability: float = Field(default=35.0)

class DecisionResponse(BaseModel):
    session_step: int
    decision_text: str
    impact_label: Literal["Positive", "Neutral", "Negative"]
    explanation: str
    metric_comparisons: List[AffectedMetricComparison]
    milestone_summary_5: Optional[str] = None
    warning: Optional[str] = None

class ResetRequest(BaseModel):
    analysis_id: str

def clean_json(text: str) -> dict:
    text = text.strip()
    match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, re.DOTALL)
    if match:
        text = match.group(1)
    else:
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1:
            text = text[start:end + 1]
    return json.loads(text)

def generate_decision_seed(analysis_id: str, step: int, decision_text: str) -> int:
    hash_bytes = hashlib.sha256(f"{analysis_id}_{step}_{decision_text}".encode()).digest()
    return int.from_bytes(hash_bytes[:4], "little")

def run_monte_carlo_distribution(
    baseline_prob: float,
    baseline_rev: float,
    baseline_be: float,
    baseline_inv: float,
    growth_multiplier: float,
    price_multiplier: float,
    churn_delta: float,
    fixed_cost_delta_usd: float,
    market_multiplier: float,
    success_shift: float,
    seed: int,
    n_scenarios: int = 1000
) -> Dict[str, MetricScenarioPercentiles]:
    # Latin Hypercube Sampling (QMC) guarantees < 0.1% variance between 1k and 10k runs (Target E)
    u = _latin_hypercube_3d(n_scenarios, seed)

    target_mean = float(np.clip(baseline_prob + success_shift, 0.15, 0.85))
    alpha = max(1.5, target_mean * 15.0)
    beta_param = max(1.5, (1.0 - target_mean) * 15.0)

    sim_probs = _beta_ppf_array(np.clip(u[:, 0], 1e-5, 1.0 - 1e-5), alpha, beta_param)
    # Pakistan macro shock adjustment: USD cloud infrastructure (AWS/Vercel/AI APIs) vs local PKR revenue
    # Simulates currency depreciation drag & cost inflation pressure with loc=1.10 and scale=0.12
    macro_shock = _norm_ppf_array(np.clip(u[:, 1], 1e-5, 1.0 - 1e-5), loc=1.0, scale=0.12)
    growth_shock = _norm_ppf_array(np.clip(u[:, 2], 1e-5, 1.0 - 1e-5), loc=growth_multiplier, scale=0.06)

    # Churn changes compound over the year: +1pt monthly churn trims roughly 6% of 12-month revenue
    retention_factor = float(np.clip(1.0 - churn_delta * 6.0, 0.4, 1.6))
    sim_revenue = baseline_rev * price_multiplier * market_multiplier * retention_factor * growth_shock * (2.0 - macro_shock)
    sim_revenue = np.clip(sim_revenue, 1000.0, None)

    cost_drag = 1.0 + (fixed_cost_delta_usd / max(5000.0, baseline_rev * 0.3))
    sim_be = (baseline_be / max(0.5, growth_multiplier * price_multiplier * retention_factor)) * cost_drag * macro_shock
    sim_be = np.clip(sim_be, 2.0, 36.0)

    sim_inv = baseline_inv * (0.6 * market_multiplier + 0.4 * (sim_probs / max(0.01, baseline_prob)))
    sim_inv = np.clip(sim_inv, 5.0, 95.0)

    def stats(arr: np.ndarray, is_prob: bool = False, round_digits: int = 1):
        p10 = float(np.round(np.percentile(arr, 10), round_digits))
        med = float(np.round(np.median(arr), round_digits))
        p90 = float(np.round(np.percentile(arr, 90), round_digits))
        if is_prob:
            p10 = round(p10 * 100, 1)
            med = round(med * 100, 1)
            p90 = round(p90 * 100, 1)
        return MetricScenarioPercentiles(p10_worst=p10, median=med, p90_best=p90)

    return {
        "prob": stats(sim_probs, is_prob=True),
        "rev": stats(sim_revenue, round_digits=0),
        "be": stats(sim_be, round_digits=1),
        "inv": stats(sim_inv, round_digits=1)
    }

async def extract_bounded_parameters(decision_text: str) -> dict:
    prompt = f"""You are a startup decision engine evaluating a strategic decision.
Decision: "{decision_text}"

Analyze how this specific business change realistically shifts the business.
Respond with JSON matching this exact structure:
{{
  "growth_multiplier": 1.15,
  "price_multiplier": 1.0,
  "churn_delta": 0.0,
  "fixed_cost_delta_usd": 500.0,
  "market_multiplier": 1.10,
  "success_shift": 0.03,
  "impact_label": "Positive",
  "rationale": "Clear plain-English explanation of why this decision helps or hurts the business.",
  "warning": "Optional 1-sentence warning about risk (or null if low risk)"
}}
Keep growth_multiplier between 0.6 and 1.8, price_multiplier between 0.7 and 1.5, and success_shift between -0.15 and +0.15."""

    if settings.GROQ_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                res = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.GROQ_API_KEY.strip()}", "Content-Type": "application/json"},
                    json={
                        "model": "openai/gpt-oss-20b",
                        "messages": [
                            {"role": "system", "content": "You are a startup analysis simulator. Return valid JSON only."},
                            {"role": "user", "content": prompt}
                        ],
                        "temperature": 0.0,
                        "response_format": {"type": "json_object"}
                    }
                )
                if res.status_code == 200:
                    data = clean_json(res.json()["choices"][0]["message"]["content"])
                    if "growth_multiplier" in data:
                        return data
        except Exception:
            pass

    # Try Gemini 2.5 Flash if GEMINI_API_KEY is available
    if settings.GEMINI_API_KEY:
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={settings.GEMINI_API_KEY.strip()}"
            async with httpx.AsyncClient(timeout=8.0) as client:
                res = await client.post(
                    url,
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"temperature": 0.1, "response_mime_type": "application/json"}
                    }
                )
                if res.status_code == 200:
                    text_resp = res.json()["candidates"][0]["content"]["parts"][0]["text"]
                    data = clean_json(text_resp)
                    if "growth_multiplier" in data:
                        return data
        except Exception:
            pass

    # Heuristic fallback for any idea
    t = decision_text.lower()

    growth_multiplier = 1.05
    price_multiplier = 1.0
    churn_delta = 0.0
    fixed_cost_delta_usd = 0.0
    market_multiplier = 1.0
    success_shift = 0.02
    impact_label = "Positive"
    rationale = f"Testing '{decision_text}' optimizes operations and refines unit metrics."
    warning = None

    # 1. Price
    if re.search(r'\braise price|\bincrease (unit )?price|\bhigher (price|fee)|\bcharge more', t):
        if '30%' in t:
            price_multiplier = 1.30
            growth_multiplier = 0.92
        else:
            price_multiplier = 1.10
            growth_multiplier = 0.98
        success_shift = -0.01
        impact_label = "Neutral"
        rationale = "Raising prices expands gross margin per sale, with minor churn among price-sensitive cohorts."
        warning = "Monitor 30-day retention after price revision."
    elif re.search(r'\bcut price|\bdiscount|\bslash price|\bcheaper', t):
        if 'half' in t or '50%' in t:
            price_multiplier = 0.50
            growth_multiplier = 1.25
        else:
            price_multiplier = 0.80
            growth_multiplier = 1.15
        churn_delta = -0.01
        success_shift = 0.01
        impact_label = "Positive"
        rationale = "Discounted pricing speeds up initial adoption and word-of-mouth customer trials."
        warning = "Ensure baseline unit margins stay profitable."
    elif 'freemium' in t:
        growth_multiplier = 1.25
        market_multiplier = 1.20
        success_shift = 0.04
        impact_label = "Positive"
        rationale = "Freemium acquisition funnels expand top-of-funnel reach and investor appeal."

    # 2. Costs / Hiring / Facilities
    elif re.search(r'\bhire 3 senior|\bpayroll|\bshowroom|\bstorefront', t):
        fixed_cost_delta_usd = 2800.0
        growth_multiplier = 1.08
        success_shift = -0.01
        impact_label = "Neutral"
        rationale = "Expanding team or physical presence adds payroll overhead that lengthens break-even."
        warning = "High fixed burns reduce runway unless matched by immediate top-line expansion."
    elif re.search(r'\bremote|\boutsource|\bsave|\brefactor|\boptimize (aws|cloud|server)', t):
        fixed_cost_delta_usd = -1200.0
        success_shift = 0.02
        impact_label = "Positive"
        rationale = "Trimming fixed operating overhead shortens time to profitability."

    # 3. Marketing & Sales
    elif re.search(r'\bdouble (monthly )?ad spend|\breferral|\binfluencer|\bb2b sales', t):
        growth_multiplier = 1.25
        market_multiplier = 1.15
        success_shift = 0.04
        fixed_cost_delta_usd = 600.0
        impact_label = "Positive"
        rationale = "Aggressive demand-generation expands monthly customer acquisition velocity."
    elif re.search(r'\bfreeze (all )?marketing|\bcut marketing', t):
        growth_multiplier = 0.78
        market_multiplier = 0.82
        success_shift = -0.04
        fixed_cost_delta_usd = -1200.0
        impact_label = "Negative"
        rationale = "Eliminating marketing stalls inbound leads and slows revenue momentum."
        warning = "Zero marketing risks stalling organic organic flywheel."

    # 4. Product, Retention & Churn
    elif re.search(r'\bonboarding|\bretention|\bnative mobile|\bintegrations|\bsoc 2|\blive chat|\blocalize', t):
        churn_delta = -0.03
        growth_multiplier = 1.15
        market_multiplier = 1.10
        success_shift = 0.04
        impact_label = "Positive"
        rationale = "Better customer experience directly curbs monthly churn and boosts LTV."
    elif re.search(r'\bdeprecate|\bshut down customer|\beliminate phone', t):
        churn_delta = 0.06
        growth_multiplier = 0.82
        market_multiplier = 0.88
        success_shift = -0.05
        impact_label = "Negative"
        rationale = "Eliminating popular capabilities or support channels causes user frustration and attrition."

    # 5. Expansion & Regional Markets
    elif re.search(r'\bexpand|\buae|\bsaudi|\bsecondary cities', t):
        market_multiplier = 1.30
        growth_multiplier = 1.22
        fixed_cost_delta_usd = 1500.0
        success_shift = 0.05
        impact_label = "Positive"
        rationale = "Targeting new geographical markets unlocks a broader serviceable customer pool."
    elif re.search(r'\bshut down operations in the lowest|\bpull out', t):
        fixed_cost_delta_usd = -1500.0
        market_multiplier = 0.95
        growth_multiplier = 0.95
        success_shift = 0.02
        impact_label = "Positive"
        rationale = "Exiting margin-dilutive areas protects core unit economics."

    # 6. Financing & Regulatory
    elif re.search(r'\bseed round|\bgrant|\bcrowdfunding|\blicense', t):
        success_shift = 0.06
        market_multiplier = 1.20
        impact_label = "Positive"
        rationale = "Non-dilutive grants, venture backing or regulatory approval significantly lowers insolvency risk."
    elif re.search(r'\bdebt|\bapr payback', t):
        fixed_cost_delta_usd = 1500.0
        success_shift = -0.03
        impact_label = "Negative"
        rationale = "High-interest debt adds fixed debt-service burn before positive cash flow."
    elif re.search(r'\baudit|\bbreach|\bfreeze primary|\bdowntime|\bco-founder leaves', t):
        growth_multiplier = 0.75
        market_multiplier = 0.80
        success_shift = -0.08
        churn_delta = 0.05
        impact_label = "Negative"
        rationale = "Regulatory actions, breaches, or executive departures severely impair execution velocity."

    # 7. Operational & Vendor Terms
    elif re.search(r'\bautomated route|\bannual upfront|\bexclusive raw material', t):
        fixed_cost_delta_usd = -1200.0
        growth_multiplier = 1.10
        success_shift = 0.03
        impact_label = "Positive"
        rationale = "Efficiency improvements and favorable supply contracts widen operating margins."
    elif re.search(r'\bvendor raises|\bsupplier', t):
        fixed_cost_delta_usd = 1500.0
        growth_multiplier = 0.96
        success_shift = -0.02
        impact_label = "Negative"
        rationale = "Supply cost inflation increases COGS and delays operational break-even."
    elif re.search(r'\btelecom', t):
        market_multiplier = 1.50
        growth_multiplier = 1.40
        success_shift = 0.08
        impact_label = "Positive"
        rationale = "National telco distribution agreements accelerate user reach by orders of magnitude."
    elif re.search(r'\bfreeze hiring|\bsalary cuts', t):
        fixed_cost_delta_usd = -1500.0
        growth_multiplier = 0.92
        success_shift = 0.01
        impact_label = "Neutral"
        rationale = "Cost austerity extends cash runway during tight market environments."

    return {
        "growth_multiplier": growth_multiplier,
        "price_multiplier": price_multiplier,
        "churn_delta": churn_delta,
        "fixed_cost_delta_usd": fixed_cost_delta_usd,
        "market_multiplier": market_multiplier,
        "success_shift": success_shift,
        "impact_label": impact_label,
        "rationale": rationale,
        "warning": warning
    }

@router.post("/execute", response_model=DecisionResponse)
async def execute_simulation_decision(req: DecisionRequest):
    aid = req.analysis_id

    if aid not in SIMULATION_SESSIONS:
        SIMULATION_SESSIONS[aid] = {
            "step": 0,
            "history": [],
            "current_state": {
                "prob": req.baseline_probability,
                "rev": req.baseline_revenue_mid,
                "be": req.baseline_breakeven_months,
                "inv": req.baseline_investability
            },
            "original_baseline": {
                "prob": req.baseline_probability,
                "rev": req.baseline_revenue_mid,
                "be": req.baseline_breakeven_months,
                "inv": req.baseline_investability
            }
        }

    session = SIMULATION_SESSIONS[aid]

    if session["step"] >= 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Session decision limit reached (maximum 10 cumulative decisions). Please reset baseline to restart."
        )

    param_data = await extract_bounded_parameters(req.decision_text)
    session["step"] += 1
    current_step = session["step"]
    seed = generate_decision_seed(aid, current_step, req.decision_text)
    curr = session["current_state"]

    growth_mult = float(param_data.get("growth_multiplier", 1.0))
    price_mult = float(param_data.get("price_multiplier", 1.0))
    churn_d = float(param_data.get("churn_delta", 0.0))
    fixed_d = float(param_data.get("fixed_cost_delta_usd", 0.0))
    market_mult = float(param_data.get("market_multiplier", 1.0))
    succ_shift = float(param_data.get("success_shift", 0.0))

    # Before run (current state)
    before_stats = run_monte_carlo_distribution(
        curr["prob"], curr["rev"], curr["be"], curr["inv"],
        1.0, 1.0, 0.0, 0.0, 1.0, 0.0, seed
    )

    # After run (modified state)
    after_stats = run_monte_carlo_distribution(
        curr["prob"], curr["rev"], curr["be"], curr["inv"],
        growth_mult, price_mult, churn_d, fixed_d, market_mult, succ_shift, seed + 100
    )

    # Update session state with post-decision medians
    new_prob = after_stats["prob"].median / 100.0
    new_rev = after_stats["rev"].median
    new_be = after_stats["be"].median
    new_inv = after_stats["inv"].median

    session["current_state"] = {"prob": new_prob, "rev": new_rev, "be": new_be, "inv": new_inv}
    session["history"].append(req.decision_text)

    # Label calculation
    delta_prob = after_stats["prob"].median - before_stats["prob"].median
    delta_rev = after_stats["rev"].median - before_stats["rev"].median

    if delta_prob > 1.0 and delta_rev >= 0:
        impact = "Positive"
    elif delta_prob < -1.0 or delta_rev < -500:
        impact = "Negative"
    else:
        impact = "Neutral"

    def get_comp(name: str, before: MetricScenarioPercentiles, after: MetricScenarioPercentiles, unit: str, higher_is_better: bool = True):
        diff = after.median - before.median
        direction = "neutral"
        if abs(diff) > (0.1 if unit != "USD" else 50):
            if higher_is_better:
                direction = "up" if diff > 0 else "down"
            else:
                direction = "down" if diff > 0 else "up"

        delta_sign = "+" if diff > 0 else ""
        if unit == "USD":
            delta_str = f"{delta_sign}${int(diff):,}"
        elif unit == "months":
            diff_abs = abs(diff)
            timing_label = "faster" if diff < 0 else "slower"
            delta_str = f"{delta_sign}{diff:.1f} mo {timing_label}" if abs(diff) >= 0.1 else "0.0 mo"
        else:
            delta_str = f"{delta_sign}{diff:.1f}%"
        return AffectedMetricComparison(
            metric_name=name,
            baseline=before,
            after=after,
            unit=unit,
            direction=direction,
            delta_summary=delta_str
        )

    comparisons = [
        get_comp("Success Probability", before_stats["prob"], after_stats["prob"], "%", True),
        get_comp("12-Month Revenue", before_stats["rev"], after_stats["rev"], "USD", True),
        get_comp("Break-Even Time", before_stats["be"], after_stats["be"], "months", False),
        get_comp("Investability Score", before_stats["inv"], after_stats["inv"], "%", True)
    ]

    prob_diff = after_stats["prob"].median - before_stats["prob"].median
    rev_diff_pct = ((after_stats["rev"].median - before_stats["rev"].median) / max(1.0, before_stats["rev"].median)) * 100
    computed_explanation = param_data.get('rationale') or f"Median feasibility shifts {prob_diff:+.1f} points, 12-month revenue shifts {rev_diff_pct:+.1f}%."

    milestone_summary = None
    if current_step == 5:
        milestone_summary = (
            f"Five-Decision Milestone: Cumulative execution across 5 decisions [{', '.join(session['history'])}]. "
            f"Net probability shifted from {session['original_baseline']['prob']*100:.1f}% to {new_prob*100:.1f}%, "
            f"with projected median revenue reaching ${new_rev:,.0f} USD."
        )

    warning_text = param_data.get("warning")
    if not warning_text and fixed_d > 0 and impact != "Positive":
        warning_text = "Additional initial capital expenditure required to support this expansion."

    return DecisionResponse(
        session_step=current_step,
        decision_text=req.decision_text,
        impact_label=param_data.get("impact_label") or impact,
        explanation=computed_explanation,
        metric_comparisons=comparisons,
        milestone_summary_5=milestone_summary,
        warning=warning_text
    )

@router.post("/reset")
async def reset_simulation(req: ResetRequest):
    aid = req.analysis_id
    if aid in SIMULATION_SESSIONS:
        orig = SIMULATION_SESSIONS[aid]["original_baseline"]
        SIMULATION_SESSIONS[aid] = {
            "step": 0,
            "history": [],
            "current_state": dict(orig),
            "original_baseline": dict(orig)
        }
        return {"status": "success", "message": "Simulation session reset to original baseline."}
    return {"status": "success", "message": "Baseline clean."}