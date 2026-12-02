# backend/tests/test_analysis_formulas.py
import pytest
from app.engine import (
    run_deterministic_financial_engine,
    evaluate_decision_verdict,
    parse_user_budget_usd
)

def test_tam_sam_som_math():
    """Verify TAM = Pop x Annual Price, SAM = TAM x Serv %, SOM = SAM x Achiev %"""
    assumptions = {
        "target_population": 100000,
        "unit_price_usd": 10.0,
        "serviceable_fraction": 0.05,
        "achievable_share": 0.10,
        "monthly_churn_rate": 0.05,
        "variable_cost_fraction": 0.30,
        "cac_usd": 15.0,
        "factor_ratings": {"demand": 8, "affordability": 8, "competition": 4, "regulatory_barrier": 2}
    }
    metrics, _, _, _ = run_deterministic_financial_engine(assumptions, budget_usd=5000.0, dataset_evidence={}, is_pakistan=False)
    
    assert "12,000,000" in metrics["tam_formatted"]
    assert "600,000" in metrics["sam_formatted"]
    assert "60,000" in metrics["som_formatted"]

def test_unit_economics_ltv_cac_formula():
    """Verify LTV = (Price * Gross Margin) / Churn; LTV/CAC = LTV / CAC"""
    assumptions = {
        "unit_price_usd": 20.0,
        "variable_cost_fraction": 0.25,
        "monthly_churn_rate": 0.05,
        "cac_usd": 60.0,
        "factor_ratings": {"demand": 7, "affordability": 7, "competition": 5, "regulatory_barrier": 2}
    }
    metrics, dealbreakers, _, _ = run_deterministic_financial_engine(assumptions, budget_usd=5000.0, dataset_evidence={}, is_pakistan=False)
    assert metrics["ltv_cac_ratio"] == 5.0
    assert dealbreakers["ltv_cac_healthy"] is True

def test_dealbreaker_verdict_rejection():
    """Verify that failing dealbreaker checks triggers 'Rethink' verdict."""
    dealbreakers = {
        "break_even_within_budget": False,
        "ltv_cac_healthy": False,
        "regulatory_compliant": True,
        "independent_of_single_platform": True
    }
    verdict, reason = evaluate_decision_verdict(feasibility_score=0.45, dealbreakers=dealbreakers)
    assert verdict == "Rethink"
    assert "structural hurdles" in reason.lower()

def test_eight_idea_diversity_across_sectors():
    """Tests 8 distinct ideas across >5 industries to verify distinct dynamic scores."""
    test_ideas = [
        ('Home Chef Tiffin Subscriptions in Rawalpindi', 'Food & Consumer Services', 500.0, {
            'target_population': 80000, 'unit_price_usd': 2.5, 'serviceable_fraction': 0.05,
            'achievable_share': 0.08, 'monthly_churn_rate': 0.08, 'variable_cost_fraction': 0.45,
            'cac_usd': 4.0, 'factor_ratings': {'demand': 8, 'affordability': 8, 'competition': 6, 'regulatory_barrier': 2}
        }),
        ('Citrus Cold Storage Logistics in Sargodha', 'Agriculture', 4000.0, {
            'target_population': 15000, 'unit_price_usd': 80.0, 'serviceable_fraction': 0.08,
            'achievable_share': 0.05, 'monthly_churn_rate': 0.03, 'variable_cost_fraction': 0.30,
            'cac_usd': 50.0, 'factor_ratings': {'demand': 9, 'affordability': 7, 'competition': 4, 'regulatory_barrier': 3}
        }),
        ('Private Clinic Patient Queue Tracker in Islamabad', 'Health & Medical', 1000.0, {
            'target_population': 5000, 'unit_price_usd': 20.0, 'serviceable_fraction': 0.10,
            'achievable_share': 0.05, 'monthly_churn_rate': 0.04, 'variable_cost_fraction': 0.15,
            'cac_usd': 25.0, 'factor_ratings': {'demand': 7, 'affordability': 8, 'competition': 5, 'regulatory_barrier': 4}
        }),
        ('Freelance Invoicing & WhatsApp Reminders App', 'Fintech & Finance', 1200.0, {
            'target_population': 200000, 'unit_price_usd': 5.0, 'serviceable_fraction': 0.05,
            'achievable_share': 0.03, 'monthly_churn_rate': 0.05, 'variable_cost_fraction': 0.10,
            'cac_usd': 8.0, 'factor_ratings': {'demand': 8, 'affordability': 9, 'competition': 6, 'regulatory_barrier': 2}
        }),
        ('MDCAT Entry Test Prep Video Portal', 'Education', 1500.0, {
            'target_population': 150000, 'unit_price_usd': 12.0, 'serviceable_fraction': 0.06,
            'achievable_share': 0.04, 'monthly_churn_rate': 0.06, 'variable_cost_fraction': 0.10,
            'cac_usd': 7.0, 'factor_ratings': {'demand': 9, 'affordability': 8, 'competition': 7, 'regulatory_barrier': 1}
        }),
        ('Solar Tube-Well Lease Platform in Multan', 'Energy & Cleantech', 8000.0, {
            'target_population': 20000, 'unit_price_usd': 150.0, 'serviceable_fraction': 0.04,
            'achievable_share': 0.03, 'monthly_churn_rate': 0.02, 'variable_cost_fraction': 0.50,
            'cac_usd': 90.0, 'factor_ratings': {'demand': 8, 'affordability': 6, 'competition': 3, 'regulatory_barrier': 4}
        }),
        ('Doorstep Recyclable Scrap Collection App', 'Energy & Cleantech', 1500.0, {
            'target_population': 90000, 'unit_price_usd': 4.0, 'serviceable_fraction': 0.05,
            'achievable_share': 0.05, 'monthly_churn_rate': 0.07, 'variable_cost_fraction': 0.40,
            'cac_usd': 3.5, 'factor_ratings': {'demand': 7, 'affordability': 8, 'competition': 6, 'regulatory_barrier': 2}
        }),
        ('Aftermarket Car Spare Parts B2B Catalog', 'Manufacturing & Hardware', 3000.0, {
            'target_population': 12000, 'unit_price_usd': 45.0, 'serviceable_fraction': 0.06,
            'achievable_share': 0.04, 'monthly_churn_rate': 0.03, 'variable_cost_fraction': 0.25,
            'cac_usd': 30.0, 'factor_ratings': {'demand': 7, 'affordability': 7, 'competition': 5, 'regulatory_barrier': 2}
        })
    ]

    scores = []
    for name, sector, budget, asmp in test_ideas:
        metrics, db, pros, cons = run_deterministic_financial_engine(asmp, budget, {'industry_success_rate': 0.46}, True)
        verdict, reason = evaluate_decision_verdict(metrics['feasibility_score'], db)
        scores.append(metrics['feasibility_score'])
        assert verdict in ["Proceed", "Proceed with changes", "Rethink"]
        assert metrics['ltv_cac_ratio'] > 0
        assert "PKR" in metrics['som_formatted']

    # Confirm the 8 ideas do not produce identical flat numbers
    assert len(set(scores)) > 1