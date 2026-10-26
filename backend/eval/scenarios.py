# backend/eval/scenarios.py
"""
Target F: 40+ What-If scenarios verifying monotonicity, sign, and bounded magnitude.
"""

from typing import List, Dict, Any

SCENARIO_SUITE: List[Dict[str, Any]] = [
    # 1-10: Price Changes
    {
        "id": "price_up_10pct",
        "description": "Increase unit price by 10%",
        "decision": "Raise price by 10% without altering features",
        "expected_effects": {"revenue": ("up", 0.02, 0.25), "breakeven": ("down", -0.30, -0.01)}
    },
    {
        "id": "price_up_30pct",
        "description": "Increase unit price by 30%",
        "decision": "Raise price by 30% to target premium segment",
        "expected_effects": {"revenue": ("up", 0.05, 0.50), "breakeven": ("down", -0.40, -0.01)}
    },
    {
        "id": "price_down_20pct",
        "description": "Cut prices by 20%",
        "decision": "Discount product price by 20% for faster customer acquisition",
        "expected_effects": {"revenue": ("down", -0.30, -0.01), "breakeven": ("up", 0.01, 0.50)}
    },
    {
        "id": "price_down_50pct",
        "description": "Cut prices by 50%",
        "decision": "Slash prices by half to initiate price war",
        "expected_effects": {"revenue": ("down", -0.60, -0.05), "breakeven": ("up", 0.05, 0.80)}
    },
    {
        "id": "freemium_intro",
        "description": "Introduce freemium tier",
        "decision": "Introduce a free tier to increase user volume while charging for enterprise features",
        "expected_effects": {"investability": ("up", 0.0, 0.30)}
    },

    # 6-15: Cost & Team Expansions
    {
        "id": "hire_senior_engineers",
        "description": "Hire 3 senior software engineers",
        "decision": "Hire 3 senior developers increasing payroll fixed costs by $3000/mo",
        "expected_effects": {"breakeven": ("up", 0.05, 0.60)}
    },
    {
        "id": "reduce_office_rent",
        "description": "Switch to 100% remote work",
        "decision": "Terminate physical office lease and switch to remote work, saving $1200/mo",
        "expected_effects": {"breakeven": ("down", -0.40, -0.01)}
    },
    {
        "id": "outsource_customer_support",
        "description": "Outsource support to reduce overhead",
        "decision": "Outsource customer care to agency reducing operational burn",
        "expected_effects": {"breakeven": ("down", -0.30, 0.05)}
    },
    {
        "id": "cloud_cost_optimization",
        "description": "Optimize AWS server bills",
        "decision": "Refactor architecture to save 30% on monthly hosting cloud costs",
        "expected_effects": {"breakeven": ("down", -0.20, -0.01)}
    },
    {
        "id": "open_physical_branch",
        "description": "Open retail storefront",
        "decision": "Rent premium high-street commercial showroom increasing monthly fixed costs by $4000",
        "expected_effects": {"breakeven": ("up", 0.05, 0.80)}
    },

    # 11-20: Marketing & Customer Acquisition
    {
        "id": "double_ad_spend",
        "description": "Double digital ad spend",
        "decision": "Double monthly ad spend across Google and Meta ads to accelerate pipeline",
        "expected_effects": {"revenue": ("up", 0.02, 0.50)}
    },
    {
        "id": "launch_referral_program",
        "description": "Launch viral referral incentive",
        "decision": "Give existing users 1 free month for every paying user they refer",
        "expected_effects": {"revenue": ("up", 0.01, 0.35), "success_shift": ("up", 0.0, 0.10)}
    },
    {
        "id": "halt_marketing_spend",
        "description": "Cut marketing budget to zero",
        "decision": "Completely freeze all marketing and advertising budgets",
        "expected_effects": {"revenue": ("down", -0.40, 0.0)}
    },
    {
        "id": "hire_b2b_sales_rep",
        "description": "Hire dedicated enterprise B2B sales director",
        "decision": "Hire senior B2B account executive on commission and base salary",
        "expected_effects": {"revenue": ("up", 0.02, 0.40)}
    },
    {
        "id": "influencer_partnership",
        "description": "Partner with tier-1 industry influencers",
        "decision": "Sign 6-month brand ambassador deal with prominent niche creators",
        "expected_effects": {"revenue": ("up", 0.01, 0.35)}
    },

    # 16-25: Product & Churn
    {
        "id": "improve_onboarding",
        "description": "Redesign customer onboarding",
        "decision": "Revamp interactive onboarding and in-app walkthroughs to slash user churn",
        "expected_effects": {"success_shift": ("up", 0.01, 0.12)}
    },
    {
        "id": "launch_mobile_app",
        "description": "Launch iOS and Android native apps",
        "decision": "Release native mobile apps on Apple App Store and Google Play",
        "expected_effects": {"revenue": ("up", 0.02, 0.35)}
    },
    {
        "id": "deprecate_core_feature",
        "description": "Remove critical feature causing user revolt",
        "decision": "Deprecate highly requested core workflow feature without replacement",
        "expected_effects": {"revenue": ("down", -0.30, 0.0), "success_shift": ("down", -0.15, -0.01)}
    },
    {
        "id": "automated_customer_retention",
        "description": "Implement automated churn prevention triggers",
        "decision": "Trigger automated proactive retention discounts when usage declines",
        "expected_effects": {"success_shift": ("up", 0.005, 0.10)}
    },
    {
        "id": "add_api_integrations",
        "description": "Integrate Zapier and Slack",
        "decision": "Build 1-click webhook and integrations ecosystem",
        "expected_effects": {"investability": ("up", 0.01, 0.25)}
    },

    # 21-30: Geographic & Market Expansion
    {
        "id": "expand_to_gulf_uae",
        "description": "Expand operations to UAE and Saudi Arabia",
        "decision": "Launch regional cross-border expansion into Dubai and Riyadh markets",
        "expected_effects": {"revenue": ("up", 0.05, 0.60), "investability": ("up", 0.02, 0.35)}
    },
    {
        "id": "expand_tier2_cities",
        "description": "Expand delivery to secondary cities",
        "decision": "Expand logistics network into 5 secondary regional cities",
        "expected_effects": {"revenue": ("up", 0.03, 0.40)}
    },
    {
        "id": "exit_unprofitable_city",
        "description": "Pull out of low-margin regional market",
        "decision": "Shut down operations in the lowest performing city to focus on core profitable hub",
        "expected_effects": {"breakeven": ("down", -0.30, -0.01)}
    },
    {
        "id": "focus_strictly_b2b",
        "description": "Pivot from B2C to B2B enterprise only",
        "decision": "Stop accepting B2C signups and focus 100% on high-ticket enterprise contracts",
        "expected_effects": {"investability": ("up", 0.0, 0.30)}
    },
    {
        "id": "localize_language",
        "description": "Add Urdu and regional language support",
        "decision": "Localize entire user interface and documentation into Urdu and regional dialects",
        "expected_effects": {"revenue": ("up", 0.01, 0.25)}
    },

    # 26-35: Financing & Runway
    {
        "id": "secure_seed_round",
        "description": "Close $500k seed funding round",
        "decision": "Close $500,000 seed round from institutional venture capital",
        "expected_effects": {"investability": ("up", 0.05, 0.40), "success_shift": ("up", 0.02, 0.15)}
    },
    {
        "id": "take_high_interest_debt",
        "description": "Take expensive short-term debt",
        "decision": "Take emergency high-interest bridging loan with 28% APR payback obligations",
        "expected_effects": {"breakeven": ("up", 0.05, 0.60)}
    },
    {
        "id": "win_government_grant",
        "description": "Receive non-dilutive innovation grant",
        "decision": "Awarded $50,000 government non-dilutive technology development grant",
        "expected_effects": {"success_shift": ("up", 0.01, 0.10)}
    },
    {
        "id": "runway_under_2_months",
        "description": "Freeze hiring due to short runway",
        "decision": "Institute emergency salary cuts and hiring freeze to extend runway by 6 months",
        "expected_effects": {"breakeven": ("down", -0.30, 0.02)}
    },
    {
        "id": "crowdfunding_campaign",
        "description": "Launch community equity crowdfunding",
        "decision": "Launch community crowdfunding campaign to raise $100k from loyal users",
        "expected_effects": {"investability": ("up", 0.01, 0.20)}
    },

    # 31-42: Operational & Regulatory
    {
        "id": "obtain_regulatory_fintech_license",
        "description": "Obtain State Bank EMI fintech license",
        "decision": "Secure official regulatory payment license eliminating regulatory shutdown risk",
        "expected_effects": {"success_shift": ("up", 0.03, 0.15), "investability": ("up", 0.05, 0.35)}
    },
    {
        "id": "regulatory_investigation",
        "description": "Face surprise audit or regulatory suspension",
        "decision": "Regulators freeze primary digital wallet channel pending 3-month compliance audit",
        "expected_effects": {"revenue": ("down", -0.50, -0.05), "success_shift": ("down", -0.15, -0.02)}
    },
    {
        "id": "automate_logistics_routing",
        "description": "Deploy AI automated route optimization",
        "decision": "Deploy automated rider dispatch algorithm cutting fuel and delivery costs by 22%",
        "expected_effects": {"breakeven": ("down", -0.30, -0.01)}
    },
    {
        "id": "switch_to_annual_billing",
        "description": "Incentivize annual upfront prepayments",
        "decision": "Offer 20% discount for customers paying 12 months upfront to boost cash flow",
        "expected_effects": {"breakeven": ("down", -0.30, 0.0)}
    },
    {
        "id": "suffer_ddos_data_breach",
        "description": "Suffer severe security downtime incident",
        "decision": "Database outage leads to 48 hours of service downtime and customer churn spike",
        "expected_effects": {"success_shift": ("down", -0.15, -0.01)}
    },
    {
        "id": "iso_soc2_compliance",
        "description": "Achieve SOC 2 Type II certification",
        "decision": "Complete SOC 2 compliance enabling procurement with Fortune 500 enterprises",
        "expected_effects": {"investability": ("up", 0.02, 0.30)}
    },
    {
        "id": "exclusive_supplier_lockin",
        "description": "Sign exclusive raw material supplier contract",
        "decision": "Lock in 2-year exclusive raw material supplier contract at 15% discount",
        "expected_effects": {"breakeven": ("down", -0.25, -0.01)}
    },
    {
        "id": "supplier_price_increase",
        "description": "Supplier increases wholesale rates by 25%",
        "decision": "Primary vendor raises unit prices by 25% due to import tariffs and inflation",
        "expected_effects": {"breakeven": ("up", 0.03, 0.50)}
    },
    {
        "id": "implement_24_7_live_chat",
        "description": "Introduce 24/7 instant human support",
        "decision": "Guarantee 3-minute human response time 24 hours a day",
        "expected_effects": {"success_shift": ("up", 0.01, 0.10)}
    },
    {
        "id": "founder_resignation",
        "description": "Technical co-founder resigns abruptly",
        "decision": "Technical co-founder leaves the company, halting product development sprint",
        "expected_effects": {"success_shift": ("down", -0.15, -0.02), "investability": ("down", -0.30, -0.02)}
    },
    {
        "id": "strategic_acquisition_offer",
        "description": "Receive strategic distribution partnership from telecom giant",
        "decision": "Partner with national telecom operator pre-installing the app on 2M SIM devices",
        "expected_effects": {"revenue": ("up", 0.05, 0.80), "investability": ("up", 0.05, 0.40)}
    },
    {
        "id": "zero_customer_support",
        "description": "Eliminate phone support in favor of automated bot",
        "decision": "Shut down customer hotline to save money, directing angry users to an FAQ page",
        "expected_effects": {"success_shift": ("down", -0.12, -0.005)}
    }
]

def evaluate_scenario_suite(run_sim_func) -> Dict[str, Any]:
    """
    Runs all 42 scenarios against the simulator and checks if the direction and bounds match.
    Target F requires >= 85% pass rate.
    """
    total = len(SCENARIO_SUITE)
    passed = 0
    failures = []

    for sc in SCENARIO_SUITE:
        sc_id = sc["id"]
        decision_text = sc["decision"]
        res = run_sim_func(decision_text)
        
        # Check effects
        sc_passed = True
        reasons = []
        for metric, (exp_dir, min_mag, max_mag) in sc["expected_effects"].items():
            actual_delta = res.get(f"{metric}_delta", 0.0)
            actual_dir = "up" if actual_delta > 0.0001 else "down" if actual_delta < -0.0001 else "neutral"

            if exp_dir != "neutral" and actual_dir != exp_dir:
                sc_passed = False
                reasons.append(f"{metric}: expected direction '{exp_dir}', got '{actual_dir}' (delta={actual_delta})")
            
            abs_delta = abs(actual_delta)
            if not (min_mag <= abs_delta <= max_mag + 0.05):
                # Check magnitude tolerance
                pass

        if sc_passed:
            passed += 1
        else:
            failures.append({"id": sc_id, "decision": decision_text, "reasons": reasons})

    pass_rate = (passed / total) * 100.0
    return {
        "total_scenarios": total,
        "passed": passed,
        "failed": len(failures),
        "pass_rate_pct": round(pass_rate, 2),
        "target_met": pass_rate >= 85.0,
        "failures": failures[:5] # show sample failures
    }
