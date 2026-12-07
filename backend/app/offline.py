# backend/app/offline.py
"""Rule-based report synthesis used when no LLM provider is configured or reachable.

It produces the same JSON shape the LLM is asked for, built from sector playbooks and the
founder's own words. Reports built this way are labelled synthesis_mode="offline" so the UI can
say the narrative is template-based; the financial model and dataset evidence are identical.
"""
import re
import zlib
from typing import Any, Dict, List

_STOP = {
    "a", "an", "the", "and", "or", "for", "to", "of", "in", "on", "with", "by", "from", "that", "this",
    "is", "are", "be", "will", "who", "which", "app", "platform", "startup", "business", "idea", "want",
    "build", "create", "make", "using", "based", "service", "services", "online", "local", "pakistan",
    "people", "users", "customers", "help", "helps", "their", "them", "they", "our", "we", "my", "it",
    "into", "through", "via", "where", "can", "like", "such", "also", "new", "small", "simple", "easy",
}

_SUFFIXES = ["Hub", "Wala", "Link", "Flow", "Mate", "Point", "Kit", "Base", "Desk", "Go"]

PLAYBOOKS: Dict[str, Dict[str, Any]] = {
    "Food & Consumer Services": {
        "revenue_model": "Per-order margin or a monthly subscription paid in advance",
        "activities": ["Recruit and quality-check suppliers or cooks", "Run reliable daily delivery routes", "Collect feedback after every order"],
        "risks": [
            ("Thin margins after delivery costs", "High", "Batch deliveries by area and set a minimum order value from day one."),
            ("Inconsistent quality as you grow", "Medium", "Use a short checklist per order and drop suppliers after two complaints."),
            ("Cash stuck with couriers on COD", "Medium", "Push advance payment through Raast or JazzCash with a small discount."),
        ],
        "steps": [
            ("Run a 2-week paid pilot with 20 customers", "Sell a fixed weekly plan to one office or hostel and track repeat orders.", "PKR 15,000 – 30,000", "2 weeks"),
            ("Price-test on WhatsApp", "Offer two price points to two groups of 30 people and compare sign-ups.", "PKR 2,000 – 5,000", "5 days"),
            ("Lock in two backup suppliers", "Agree written rates with two extra suppliers so one dropout does not stop service.", "PKR 0 – 5,000", "1 week"),
        ],
        "assumptions": {"unit_price_usd": 18.0, "variable_cost_fraction": 0.55, "cac_usd": 12.0, "monthly_growth_rate": 0.13, "monthly_churn_rate": 0.09},
        "habit": ("Home cooking, dhabas and office canteens", "Familiar, cheap and already trusted"),
    },
    "Fintech & Finance": {
        "revenue_model": "Small fee per transaction or a monthly plan for businesses",
        "activities": ["Secure SBP/partner-bank compliance", "Onboard merchants in person", "Monitor fraud and failed payments"],
        "risks": [
            ("Regulatory approval takes longer than planned", "High", "Partner with a licensed EMI or bank instead of seeking your own license first."),
            ("Low trust in new money apps", "High", "Start with businesses you can visit, and show their own transactions back to them weekly."),
            ("Fraud and chargebacks", "Medium", "Set low limits for new accounts and raise them only after 30 clean days."),
        ],
        "steps": [
            ("Interview 15 target merchants", "Visit shops in one market and record how they track payments today.", "PKR 3,000 – 8,000", "1 week"),
            ("Shortlist a licensed partner", "Contact two EMIs or banks about a sandbox or white-label arrangement.", "PKR 0", "2 weeks"),
            ("Ship a ledger-only pilot", "Launch tracking without moving money to prove daily usage first.", "PKR 20,000 – 60,000", "4 weeks"),
        ],
        "assumptions": {"unit_price_usd": 6.0, "variable_cost_fraction": 0.25, "cac_usd": 9.0, "monthly_growth_rate": 0.14, "monthly_churn_rate": 0.05},
        "habit": ("Cash, paper khata registers and bank transfers", "Universally understood, no onboarding"),
    },
    "Health & Medical": {
        "revenue_model": "Monthly subscription per clinic or a booking fee per patient",
        "activities": ["Onboard clinics and doctors one by one", "Keep patient data private and secure", "Train front-desk staff"],
        "risks": [
            ("Doctors are slow to change habits", "High", "Start with one champion doctor and let them refer peers."),
            ("Patient data privacy", "Medium", "Store only what you need and get written consent at sign-up."),
            ("Long sales cycles with hospitals", "Medium", "Focus on independent clinics that decide in one meeting."),
        ],
        "steps": [
            ("Shadow two clinics for a day", "Watch the front desk and count where time is lost.", "PKR 0 – 3,000", "3 days"),
            ("Free 30-day trial with 5 clinics", "Measure daily active use before talking price.", "PKR 10,000 – 25,000", "1 month"),
            ("Draft a one-page privacy policy", "Have a lawyer review consent wording for patient data.", "PKR 10,000 – 20,000", "1 week"),
        ],
        "assumptions": {"unit_price_usd": 25.0, "variable_cost_fraction": 0.25, "cac_usd": 35.0, "monthly_growth_rate": 0.10, "monthly_churn_rate": 0.04},
        "habit": ("Paper registers and phone bookings", "No training needed and no monthly cost"),
    },
    "Education": {
        "revenue_model": "Monthly or per-course fee, with sibling and group discounts",
        "activities": ["Recruit and vet teachers", "Produce or curate course content", "Track student results"],
        "risks": [
            ("Seasonal demand around exams", "Medium", "Sell yearly plans with an early-bird discount before exam season."),
            ("Parents doubt online learning", "High", "Offer a free first class and share progress reports with parents."),
            ("Content gets copied", "Low", "Compete on live support and results, not just videos."),
        ],
        "steps": [
            ("Run a free demo week", "Teach 30 students for a week and count who pays to continue.", "PKR 5,000 – 15,000", "1 week"),
            ("Partner with two academies", "Offer a revenue share for referrals of their students.", "PKR 0", "2 weeks"),
            ("Publish one result case study", "Show a measurable improvement from the demo week.", "PKR 2,000", "1 week"),
        ],
        "assumptions": {"unit_price_usd": 9.0, "variable_cost_fraction": 0.30, "cac_usd": 8.0, "monthly_growth_rate": 0.13, "monthly_churn_rate": 0.07},
        "habit": ("Local tuition academies and YouTube", "Free or familiar, with face-to-face trust"),
    },
    "Agriculture": {
        "revenue_model": "Commission per transaction or a seasonal service fee",
        "activities": ["Build trust with farmers in person", "Coordinate transport at harvest", "Handle payments quickly"],
        "risks": [
            ("Middlemen push back", "High", "Recruit respected local farmers as paid field agents."),
            ("Weather and harvest timing", "Medium", "Spread work across two crops with different seasons."),
            ("Slow payment to farmers breaks trust", "High", "Pay farmers within 48 hours, even if buyers pay later."),
        ],
        "steps": [
            ("Visit one mandi and 10 farmers", "Map current prices, commissions and payment delays.", "PKR 5,000 – 10,000", "1 week"),
            ("Do three trial transactions", "Handle three real trades end-to-end and log every cost.", "PKR 20,000 – 50,000", "3 weeks"),
            ("Sign one buyer in advance", "Agree a purchase commitment with a wholesaler before scaling supply.", "PKR 0", "2 weeks"),
        ],
        "assumptions": {"unit_price_usd": 35.0, "variable_cost_fraction": 0.50, "cac_usd": 22.0, "monthly_growth_rate": 0.10, "monthly_churn_rate": 0.05},
        "habit": ("Arhtis (commission agents) at the mandi", "Instant cash and long relationships"),
    },
    "Logistics & Transport": {
        "revenue_model": "Fee per delivery or trip, with monthly contracts for regular shippers",
        "activities": ["Recruit and retain drivers", "Plan routes and loads", "Track fuel and maintenance"],
        "risks": [
            ("Fuel price swings", "High", "Add a fuel surcharge clause to every contract."),
            ("Vehicle breakdowns", "Medium", "Lease or partner with fleet owners instead of buying vehicles."),
            ("Late payments from shippers", "High", "Ask for a deposit and invoice weekly, not monthly."),
        ],
        "steps": [
            ("Sign 3 shippers for a trial month", "Offer one route at cost to collect real delivery data.", "PKR 20,000 – 50,000", "1 month"),
            ("Partner with 5 vehicle owners", "Agree per-trip rates instead of buying vehicles.", "PKR 0 – 10,000", "2 weeks"),
            ("Track cost per trip", "Log fuel, tolls and wait time for every trip in a shared sheet.", "PKR 0", "Ongoing"),
        ],
        "assumptions": {"unit_price_usd": 40.0, "variable_cost_fraction": 0.65, "cac_usd": 40.0, "monthly_growth_rate": 0.09, "monthly_churn_rate": 0.04},
        "habit": ("Informal transporters found by phone", "Negotiable prices and no paperwork"),
    },
    "E-commerce & Retail": {
        "revenue_model": "Product margin per order, with repeat-purchase bundles",
        "activities": ["Source products reliably", "Run social media ads and content", "Handle returns and delivery"],
        "risks": [
            ("High COD return rates", "High", "Confirm every order on WhatsApp before dispatch and charge delivery upfront."),
            ("Ad costs rise quickly", "Medium", "Build a repeat-customer list and send offers directly."),
            ("Stock tied up in slow sellers", "Medium", "Pre-sell new items before buying inventory in bulk."),
        ],
        "steps": [
            ("Pre-sell 30 units", "Take orders from an Instagram post before buying stock.", "PKR 10,000 – 20,000", "1 week"),
            ("Test two courier partners", "Compare delivery time and return handling on 20 orders each.", "PKR 5,000 – 10,000", "2 weeks"),
            ("Measure repeat purchase", "Message every buyer after 30 days with a reorder offer.", "PKR 0", "1 month"),
        ],
        "assumptions": {"unit_price_usd": 15.0, "variable_cost_fraction": 0.60, "cac_usd": 9.0, "monthly_growth_rate": 0.12, "monthly_churn_rate": 0.08},
        "habit": ("Local bazaars and Daraz", "Touch-and-feel shopping or huge selection"),
    },
    "Real Estate": {
        "revenue_model": "Commission per deal or monthly listing fees for agents",
        "activities": ["Verify listings", "Build agent and owner relationships", "Generate buyer and tenant leads"],
        "risks": [
            ("Fake or stale listings", "High", "Verify each listing by phone or visit before publishing."),
            ("Agents bypass the platform", "Medium", "Charge agents a flat monthly fee instead of per-deal commission."),
            ("Long deal cycles", "Medium", "Start with rentals, which close faster than sales."),
        ],
        "steps": [
            ("Verify 50 listings in one area", "Build a trusted inventory before marketing.", "PKR 10,000 – 20,000", "2 weeks"),
            ("Sign 5 agents to a free month", "Measure leads delivered per agent.", "PKR 0", "1 month"),
            ("Run one local ad campaign", "Target one neighbourhood and track cost per inquiry.", "PKR 10,000 – 25,000", "2 weeks"),
        ],
        "assumptions": {"unit_price_usd": 30.0, "variable_cost_fraction": 0.30, "cac_usd": 30.0, "monthly_growth_rate": 0.10, "monthly_churn_rate": 0.05},
        "habit": ("Property dealers and OLX/Zameen listings", "Established networks and familiarity"),
    },
    "Energy & Cleantech": {
        "revenue_model": "Installation margin, leasing or pay-per-use plans",
        "activities": ["Source reliable equipment", "Install and maintain on site", "Offer financing options"],
        "risks": [
            ("High upfront cost for customers", "High", "Offer instalments through a bank or microfinance partner."),
            ("Imported equipment prices move with the dollar", "High", "Quote prices valid for 7 days and keep a small stock buffer."),
            ("After-sales service gaps", "Medium", "Train two local technicians per city before selling there."),
        ],
        "steps": [
            ("Do 3 discounted installs", "Document savings for use as case studies.", "PKR 50,000 – 150,000", "1 month"),
            ("Approach a financing partner", "Ask a microfinance bank about green loan products.", "PKR 0", "2 weeks"),
            ("Survey 30 households or farms", "Measure monthly energy spend and willingness to switch.", "PKR 5,000", "1 week"),
        ],
        "assumptions": {"unit_price_usd": 45.0, "variable_cost_fraction": 0.50, "cac_usd": 70.0, "monthly_growth_rate": 0.09, "monthly_churn_rate": 0.03},
        "habit": ("Grid electricity, generators and kabadiwalas", "No upfront investment"),
    },
    "Manufacturing & Hardware": {
        "revenue_model": "Unit margin on products, with bulk contracts for distributors",
        "activities": ["Secure raw material supply", "Control production quality", "Build distributor relationships"],
        "risks": [
            ("Working capital tied in inventory", "High", "Take 30–50% advance on bulk orders."),
            ("Power outages halt production", "Medium", "Budget for backup power and schedule around load-shedding."),
            ("Quality inconsistency", "Medium", "Inspect a sample from every batch before dispatch."),
        ],
        "steps": [
            ("Produce a 50-unit pilot batch", "Sell through one distributor to test demand and returns.", "PKR 50,000 – 200,000", "1 month"),
            ("Get 3 supplier quotes", "Compare raw material price, credit terms and lead time.", "PKR 0", "1 week"),
            ("Sign one advance order", "Use the advance to fund the next batch.", "PKR 0", "2 weeks"),
        ],
        "assumptions": {"unit_price_usd": 30.0, "variable_cost_fraction": 0.55, "cac_usd": 35.0, "monthly_growth_rate": 0.08, "monthly_churn_rate": 0.04},
        "habit": ("Imported products and established local brands", "Known quality and easy availability"),
    },
    "Media & Entertainment": {
        "revenue_model": "Advertising and sponsorships, plus paid memberships",
        "activities": ["Publish content consistently", "Grow and engage the audience", "Sell sponsorships"],
        "risks": [
            ("Audience growth stalls", "High", "Pick one platform and post on a fixed schedule for 90 days."),
            ("Platform algorithm changes", "Medium", "Build an email or WhatsApp list you own."),
            ("Low ad rates in PKR", "Medium", "Sell direct sponsorships to local brands instead of relying on ad networks."),
        ],
        "steps": [
            ("Publish 12 pieces in 4 weeks", "Track which topics bring followers.", "PKR 5,000 – 20,000", "1 month"),
            ("Pitch 5 local sponsors", "Offer a first sponsored post at a discount.", "PKR 0", "2 weeks"),
            ("Launch a WhatsApp channel", "Move your most engaged followers to a channel you control.", "PKR 0", "1 week"),
        ],
        "assumptions": {"unit_price_usd": 4.0, "variable_cost_fraction": 0.30, "cac_usd": 3.0, "monthly_growth_rate": 0.15, "monthly_churn_rate": 0.08},
        "habit": ("YouTube, TikTok and free social media", "Free and endless content"),
    },
    "Technology": {
        "revenue_model": "Monthly subscription per business, with an annual plan discount",
        "activities": ["Build and ship the core product", "Onboard and support customers", "Sell directly to businesses"],
        "risks": [
            ("Cloud and API bills in dollars", "High", "Use local hosting where possible and price plans with a buffer for PKR moves."),
            ("Businesses are slow to pay for software", "High", "Sell annual plans upfront with a discount and offer bank transfer or Raast."),
            ("Building too much before selling", "Medium", "Sell a manual version first and automate only what customers use."),
        ],
        "steps": [
            ("Pre-sell to 5 businesses", "Collect a small deposit before building the full product.", "PKR 0 – 10,000", "2 weeks"),
            ("Build a clickable prototype", "Test it with 10 target users and note where they get stuck.", "PKR 10,000 – 40,000", "2 weeks"),
            ("Price-test two plans", "Offer a basic and a pro plan and see which sells.", "PKR 0", "1 week"),
        ],
        "assumptions": {"unit_price_usd": 20.0, "variable_cost_fraction": 0.20, "cac_usd": 35.0, "monthly_growth_rate": 0.12, "monthly_churn_rate": 0.05},
        "habit": ("Excel sheets, WhatsApp groups and paper records", "Free and already familiar"),
    },
}
PLAYBOOKS["Other"] = PLAYBOOKS["Technology"]


def _keywords(text: str, limit: int = 3) -> List[str]:
    words = re.findall(r"[a-zA-Z][a-zA-Z\-]{2,}", text.lower())
    seen: List[str] = []
    for w in words:
        if w not in _STOP and w not in seen:
            seen.append(w)
        if len(seen) >= limit:
            break
    return seen


_STEM_SUFFIXES = ("ships", "ship", "ments", "ment", "ness", "ings", "ing", "ations", "ation", "ions", "ion")


def _stem(word: str) -> str:
    """Trims a whole suffix (appointment -> appoint) rather than cutting mid-word."""
    for suf in _STEM_SUFFIXES:
        if word.endswith(suf) and len(word) - len(suf) >= 4:
            return word[: -len(suf)]
    return word


def _brand_name(idea: str) -> str:
    kws = [k.replace("-", "") for k in (_keywords(idea, 3) or ["venture"])]
    # Prefer a keyword that reads as a whole word; stem long ones instead of chopping them.
    candidates = [k if len(k) <= 9 else _stem(k) for k in kws]
    root = next((c for c in candidates if 3 <= len(c) <= 9), _stem(kws[0])[:9]).capitalize()
    suffix = _SUFFIXES[zlib.crc32(idea.encode("utf-8")) % len(_SUFFIXES)]
    return f"{root}{suffix}"


def build_offline_synthesis(idea: str, industry: str, location: str, budget: str, target_market: str) -> Dict[str, Any]:
    pb = PLAYBOOKS.get(industry, PLAYBOOKS["Technology"])
    first_sentence = re.split(r"(?<=[.!?])\s", idea.strip())[0][:220]
    customer = target_market or f"Early adopters in {location}"
    habit_name, habit_strength = pb["habit"]
    return {
        "name": _brand_name(idea),
        "tagline": first_sentence if len(first_sentence) <= 90 else first_sentence[:88].rsplit(" ", 1)[0].rstrip(",;:-—") + "…",
        "brand_color": "#0f766e",
        "detected_sector": industry,
        "plain_english_summary": "",
        "usp": {
            "statement": f"A focused alternative to {habit_name.lower()} for {customer.lower()}, built around {', '.join(_keywords(idea, 3)) or 'the core need'}.",
            "tags": [industry.split(" & ")[0], location.split(",")[0], "Early stage"],
        },
        "outline": {
            "problem": f"{customer} currently rely on {habit_name.lower()}, which is slow, unreliable or costly for this need.",
            "solution": first_sentence,
            "target_market": customer,
            "revenue_model": pb["revenue_model"],
            "key_activities": pb["activities"],
        },
        "competitors": [{
            "name": habit_name,
            "description": f"What {customer.lower()} do today instead.",
            "strengths": [habit_strength],
            "weaknesses": ["Hard to scale or track", "Quality varies"],
            "source_url": None,
        }],
        "assumptions": dict(pb["assumptions"]),
        "risks": [
            {"title": t, "severity": s, "mitigation": m, "risk_origin": f"{industry} playbook"}
            for t, s, m in pb["risks"]
        ],
        "suggestions": [
            {"title": t, "description": d, "estimated_cost": c, "timeline": tl, "priority": f"P{i + 1}"}
            for i, (t, d, c, tl) in enumerate(pb["steps"])
        ],
    }


def offline_summary(name: str, location: str, metrics: Dict[str, Any], peers: int) -> str:
    score = int(round(float(metrics.get("feasibility_score", 0)) * 100))
    be = metrics.get("breakeven_months", "an unknown number of months")
    gap = int(metrics.get("funding_gap", 0) or 0)
    ltv_cac = metrics.get("ltv_cac_ratio")
    money_line = (
        "Your stated budget covers the base-case path to break-even."
        if gap <= 0 else
        f"In the base case you would need about {metrics.get('funding_gap_formatted')} beyond your budget before the business pays for itself."
    )
    return (
        f"{name} scores {score}/100 on feasibility for {location}, based on {peers} comparable startups and a 24-month cash model. "
        f"Break-even is projected at {be}, with each customer worth {ltv_cac}x their acquisition cost. {money_line}"
    )
