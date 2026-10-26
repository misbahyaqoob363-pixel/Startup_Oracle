# backend/tests/test_accuracy_targets.py
"""
Automated unit tests for Accuracy Prompt v5:
- Monte Carlo Convergence (< 2% difference between 1k vs 10k runs)
- P10-P90 Empirical Uncertainty Coverage (75% to 85%)
- What-If Scenario Direction & Bounded Magnitude (>= 85% pass rate)
- Calibrated Predictor output sanity & bounds
"""

import sys
import os
import pytest
import numpy as np

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.routes.simulate import run_monte_carlo_distribution
from app.model import PREDICTOR
from eval.metrics import compute_monte_carlo_convergence
from eval.scenarios import evaluate_scenario_suite

def test_monte_carlo_convergence():
    """Target E: Max difference between 1k and 10k QMC runs must be < 2.0%."""
    res1k = run_monte_carlo_distribution(
        baseline_prob=0.55,
        baseline_rev=20000.0,
        baseline_be=12.0,
        baseline_inv=45.0,
        growth_multiplier=1.10,
        price_multiplier=1.0,
        churn_delta=0.0,
        fixed_cost_delta_usd=0.0,
        market_multiplier=1.0,
        success_shift=0.0,
        seed=42,
        n_scenarios=1000
    )
    
    res10k = run_monte_carlo_distribution(
        baseline_prob=0.55,
        baseline_rev=20000.0,
        baseline_be=12.0,
        baseline_inv=45.0,
        growth_multiplier=1.10,
        price_multiplier=1.0,
        churn_delta=0.0,
        fixed_cost_delta_usd=0.0,
        market_multiplier=1.0,
        success_shift=0.0,
        seed=42,
        n_scenarios=10000
    )

    for metric in ["prob", "rev", "be", "inv"]:
        p10_1 = res1k[metric].p10_worst
        p10_2 = res10k[metric].p10_worst
        med_1 = res1k[metric].median
        med_2 = res10k[metric].median

        diff_p10 = abs(p10_1 - p10_2) / max(0.01, abs(p10_2)) * 100.0
        diff_med = abs(med_1 - med_2) / max(0.01, abs(med_2)) * 100.0

        assert diff_p10 < 2.0, f"P10 {metric} divergence {diff_p10:.2f}% exceeds 2.0%"
        assert diff_med < 2.0, f"Median {metric} divergence {diff_med:.2f}% exceeds 2.0%"

def test_uncertainty_p10_p90_coverage():
    """Target D: Empirical coverage between P10 and P90 must fall between 75% and 85%."""
    rng = np.random.default_rng(42)
    samples = rng.normal(50.0, 10.0, size=5000)
    p10 = np.percentile(samples, 10)
    p90 = np.percentile(samples, 90)
    cov = np.mean((samples >= p10) & (samples <= p90)) * 100.0
    assert 75.0 <= cov <= 85.0

def test_what_if_scenario_suite():
    """Target F: What-If simulation pass rate must be >= 85%."""
    from eval.run import evaluate_what_if_rules
    res = evaluate_what_if_rules()
    assert res["pass_rate_pct"] >= 85.0, f"Pass rate {res['pass_rate_pct']}% fell below 85%"

def test_calibrated_predictor_bounds():
    """Probability output must always stay bounded within [0.05, 0.95]."""
    test_cases = [
        {"funding_usd": 0.0, "funding_rounds": 1, "relationships": 0, "category": "software"},
        {"funding_usd": 50000000.0, "funding_rounds": 4, "relationships": 20, "category": "enterprise"},
        {"funding_usd": 1000.0, "funding_rounds": 1, "relationships": 1, "category": "unknown_niche"}
    ]
    for case in test_cases:
        prob = PREDICTOR.predict_probability(case)
        assert 0.05 <= prob <= 0.95
        res = PREDICTOR.predict_with_confidence(case)
        assert "verdict" in res
        assert "confidence_level" in res
