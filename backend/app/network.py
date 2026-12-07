# backend/app/network.py
"""Synthetic investor and talent network, plus deterministic fit scoring.

The directory ships with simulated investors (angels, VCs, capital-markets funds, family offices,
impact and climate funds, lenders, accelerators) and simulated talent, so founders can rehearse a
raise and plan a team before real profiles join. Every simulated profile carries ``synthetic: True``
and the UI labels it as such. Scores here are reproducible functions of the report: no randomness.
"""
from __future__ import annotations

import math
import re
from datetime import datetime, timezone
from typing import Any, Dict, Iterable, List, Optional, Set, Tuple

from app import store

SEED_CREATED_AT = "2026-11-01T09:00:00+00:00"

# --- Sector families --------------------------------------------------------------

FAMILIES: Dict[str, Tuple[str, ...]] = {
    # Regex fragments, each anchored at a word start ("tech" must not match "fintech")
    "tech": (r"tech\b", "technolog", "software", "saas", r"apps?\b", r"ai\b", "digital"),
    "fintech": ("fintech", "financ", "payment", "bank", "lending", "insur", "wallet", "invoic", "credit"),
    "food": ("food", "restaurant", "consumer services", "tiffin", "grocer", "meal", "kitchen", "lunch"),
    "health": ("health", "medical", "wellness", "clinic", "pharma", "patient", "doctor"),
    "education": ("educat", "edtech", "school", "tutor", "learning", "course"),
    "agri": ("agri", "farm", "crop", "livestock", "dairy", "cold.storage"),
    "logistics": ("logistic", "mobility", "transport", "delivery", "fleet", "courier", "freight"),
    "commerce": ("e-commerce", "ecommerce", "commerce", "retail", "shop", "store", "marketplace", "brand"),
    "realestate": ("real estate", "proptech", "property", "construction", "housing"),
    "energy": ("energy", "cleantech", "solar", "climate", r"ev\b", "battery"),
    "manufacturing": ("manufactur", "hardware", "industrial", "factory", "textile"),
    "media": ("media", "entertain", "content", "gaming", "creator", "music"),
}
_FAMILY_RX = {fam: re.compile("|".join(r"\b" + k for k in keys)) for fam, keys in FAMILIES.items()}


def families_of(*texts: Optional[str]) -> Set[str]:
    hay = " ".join((t or "") for t in texts).lower()
    return {fam for fam, rx in _FAMILY_RX.items() if rx.search(hay)}


# --- Investor categories --------------------------------------------------------

CATEGORIES: Dict[str, Dict[str, str]] = {
    "apps": {"label": "Apps & SaaS", "icon": "sparkles"},
    "fintech": {"label": "Fintech", "icon": "wallet"},
    "capital_markets": {"label": "Capital markets", "icon": "trending"},
    "consumer": {"label": "Consumer & commerce", "icon": "bag"},
    "real_assets": {"label": "Real estate & industry", "icon": "building"},
    "impact": {"label": "Impact, health & agri", "icon": "heart"},
    "climate": {"label": "Climate & energy", "icon": "leaf"},
    "generalist": {"label": "Generalist", "icon": "compass"},
    "credit": {"label": "Debt & non-dilutive", "icon": "layers"},
}


def _inv(i: int, **kw: Any) -> Dict[str, Any]:
    base = {
        "id": f"syn-inv-{i:02d}",
        "synthetic": True,
        "created_at": SEED_CREATED_AT,
        "updated_at": SEED_CREATED_AT,
        "team": [],
        "website": "",
        "portfolio": [],
        "loves": [],
        "red_flags": [],
        "response_days": 5,
        "risk_appetite": 0.5,
        "min_score": 60,
        "min_som_usd": 0,
        "dilutive": True,
        # Weights of the six fit criteria (thesis, stage, quality, economics, market, risk)
        "weights": {"thesis": 0.26, "stage": 0.18, "quality": 0.18, "economics": 0.16, "market": 0.12, "risk": 0.10},
    }
    base.update(kw)
    base["ticket_size"] = kw.get("ticket_size") or _ticket_label(base["ticket_min_usd"], base["ticket_max_usd"])
    return base


# Cheque bands offered on member investor profiles (labels match the frontend).
TICKET_RANGES: Dict[str, Any] = {
    "Under $10k": (1_000, 10_000),
    "$10k – $50k": (10_000, 50_000),
    "$50k – $250k": (50_000, 250_000),
    "$250k – $1M": (250_000, 1_000_000),
    "$1M+": (1_000_000, 10_000_000),
}


def _ticket_label(lo: float, hi: float) -> str:
    def f(v: float) -> str:
        return f"${v / 1_000_000:g}M" if v >= 1_000_000 else f"${v / 1000:g}k"
    return f"{f(lo)} – {f(hi)}"


SYNTHETIC_INVESTORS: List[Dict[str, Any]] = [
    _inv(1, business_name="Indus Angels Collective", investor_name="Ayesha Raza", firm_type="Angel syndicate", category="apps",
         stage=["Pre-seed", "Seed"], ticket_min_usd=10_000, ticket_max_usd=75_000, location="Karachi",
         focus_sectors=["Technology", "E-commerce & Retail", "Education & EdTech"],
         thesis="Backs consumer and SMB apps that can reach their first 1,000 paying users on a tiny budget. Loves founders who sell before they build.",
         email="ayesha@indus-angels.example", team=["Ayesha Raza", "Bilal Siddiqui"], portfolio=["Bazaar Buddy", "Tutorly", "KhataPro"],
         loves=["Fast payback on acquisition", "WhatsApp-native distribution", "Founder-led sales"],
         red_flags=["Hardware-heavy plans", "No pricing tested"], risk_appetite=0.75, min_score=55, response_days=3,
         weights={"thesis": 0.28, "stage": 0.18, "quality": 0.14, "economics": 0.2, "market": 0.08, "risk": 0.12}),
    _inv(2, business_name="Ravi Ventures", investor_name="Hamza Qureshi", firm_type="Venture capital", category="apps",
         stage=["Seed", "Series A"], ticket_min_usd=150_000, ticket_max_usd=1_500_000, location="Lahore",
         focus_sectors=["Technology", "Fintech & Finance", "Logistics & Mobility"],
         thesis="Seed and Series A software companies with a path to a $50M+ revenue market across Pakistan and the Gulf.",
         email="hamza@ravi.example", team=["Hamza Qureshi", "Sana Mir", "Usman Tariq"], portfolio=["Fleetly", "PayLink", "Shiftwise"],
         loves=["Big addressable market", "Gross margin above 60%", "Repeatable acquisition channel"],
         red_flags=["Services dressed as software", "Single-city ceiling"], risk_appetite=0.6, min_score=70, min_som_usd=2_000_000,
         response_days=7, weights={"thesis": 0.22, "stage": 0.18, "quality": 0.18, "economics": 0.16, "market": 0.18, "risk": 0.08}),
    _inv(3, business_name="Crescent Capital Markets", investor_name="Farah Hashmi", firm_type="Growth equity / pre-IPO fund", category="capital_markets",
         stage=["Series A", "Growth"], ticket_min_usd=1_000_000, ticket_max_usd=10_000_000, location="Karachi",
         focus_sectors=["Fintech & Finance", "Technology", "Energy & CleanTech", "Manufacturing"],
         thesis="Invests in companies that can list on the PSX or a Gulf exchange within five to seven years. Underwrites to audited numbers and governance.",
         email="farah@crescent-cm.example", team=["Farah Hashmi", "Omar Lakhani"], portfolio=["Sindh Solar", "Apex Lending", "Mehran Foods"],
         loves=["Profitable unit economics", "Large market", "Clean governance"], red_flags=["Pre-revenue", "Small market", "Long break-even"],
         risk_appetite=0.25, min_score=78, min_som_usd=10_000_000, response_days=14,
         weights={"thesis": 0.14, "stage": 0.22, "quality": 0.2, "economics": 0.2, "market": 0.18, "risk": 0.06}),
    _inv(4, business_name="Margalla Quant Partners", investor_name="Daniyal Akhtar", firm_type="Hedge fund (private markets sleeve)", category="capital_markets",
         stage=["Series A", "Growth"], ticket_min_usd=500_000, ticket_max_usd=5_000_000, location="Islamabad",
         focus_sectors=["Fintech & Finance", "Technology"],
         thesis="A public-markets fund with a small private sleeve for data-rich fintech and market-infrastructure businesses.",
         email="daniyal@margalla-quant.example", portfolio=["TickData PK", "Clearwise"], loves=["Data moats", "Recurring revenue"],
         red_flags=["Opaque metrics", "Consumer fads"], risk_appetite=0.35, min_score=75, min_som_usd=5_000_000, response_days=10,
         weights={"thesis": 0.3, "stage": 0.18, "quality": 0.18, "economics": 0.16, "market": 0.12, "risk": 0.06}),
    _inv(5, business_name="Paisa Fund", investor_name="Zainab Malik", firm_type="Venture capital", category="fintech",
         stage=["Pre-seed", "Seed"], ticket_min_usd=50_000, ticket_max_usd=400_000, location="Karachi",
         focus_sectors=["Fintech & Finance"],
         thesis="Payments, lending, savings and SME finance for the 100 million Pakistanis outside formal banking.",
         email="zainab@paisa.example", team=["Zainab Malik", "Ali Haider"], portfolio=["Raast Pay+", "KamaoSave", "Udhaar Book"],
         loves=["Regulatory clarity", "Low CAC through partnerships"], red_flags=["No licensing plan", "Credit risk without data"],
         risk_appetite=0.55, min_score=62, response_days=5),
    _inv(6, business_name="Gulf Bridge Family Office", investor_name="Imran Sheikh", firm_type="Family office", category="real_assets",
         stage=["Seed", "Series A", "Growth"], ticket_min_usd=200_000, ticket_max_usd=3_000_000, location="Dubai / Lahore",
         focus_sectors=["Real Estate & PropTech", "Manufacturing", "Food & Consumer Services"],
         thesis="Patient capital for asset-backed and cash-generating businesses. Prefers control of downside over speed.",
         email="imran@gulfbridge.example", portfolio=["Lahore Cold Chain", "BuildRight", "Shan Textiles 2.0"],
         loves=["Tangible assets", "Early profitability"], red_flags=["Cash burn without collateral"],
         risk_appetite=0.3, min_score=65, response_days=9,
         weights={"thesis": 0.22, "stage": 0.14, "quality": 0.16, "economics": 0.24, "market": 0.08, "risk": 0.16}),
    _inv(7, business_name="Jazz Ventures (Corporate VC)", investor_name="Sarah Ahmed", firm_type="Corporate VC", category="apps",
         stage=["Seed", "Series A"], ticket_min_usd=100_000, ticket_max_usd=750_000, location="Islamabad",
         focus_sectors=["Technology", "Fintech & Finance", "Media & Entertainment", "Education & EdTech"],
         thesis="Strategic investments in apps that can ride a telecom's distribution: billing, SIM-based identity and 70 million subscribers.",
         email="sarah@telco-cvc.example", portfolio=["Gamebox", "Seekho", "CarrierPay"], loves=["Distribution partnerships", "Mobile-first products"],
         red_flags=["Offline-only operations"], risk_appetite=0.5, min_score=65, response_days=12),
    _inv(8, business_name="Lahore Launchpad Accelerator", investor_name="Usman Farooq", firm_type="Accelerator", category="generalist",
         stage=["Pre-seed"], ticket_min_usd=5_000, ticket_max_usd=25_000, location="Lahore",
         focus_sectors=["Technology", "Food & Consumer Services", "Education & EdTech", "Healthcare & Wellness", "E-commerce & Retail"],
         thesis="Twelve-week programme, $20k for 7%, mentors and demo day. Takes first-time founders seriously.",
         email="usman@launchpad.example", portfolio=["38 companies across 6 cohorts"], loves=["Coachable founders", "Clear problem"],
         red_flags=["Solo founder with no customer calls"], risk_appetite=0.9, min_score=45, response_days=4,
         weights={"thesis": 0.2, "stage": 0.24, "quality": 0.18, "economics": 0.1, "market": 0.08, "risk": 0.2}),
    _inv(9, business_name="Acumen Pakistan Impact", investor_name="Mahnoor Baig", firm_type="Impact fund", category="impact",
         stage=["Seed", "Series A"], ticket_min_usd=100_000, ticket_max_usd=1_000_000, location="Islamabad",
         focus_sectors=["Healthcare & Wellness", "Agriculture & AgriTech", "Education & EdTech", "Energy & CleanTech"],
         thesis="Businesses that measurably improve health, farm incomes or learning for low-income households, and can still return capital.",
         email="mahnoor@impact-pk.example", portfolio=["Sehat Kahani", "Kissan Connect", "TaleemBox"],
         loves=["Measurable impact", "Underserved customers"], red_flags=["Impact claims without metrics"],
         risk_appetite=0.6, min_score=58, response_days=8),
    _inv(10, business_name="Green Crescent Climate Fund", investor_name="Ahmed Nawaz", firm_type="Climate fund", category="climate",
         stage=["Seed", "Series A", "Growth"], ticket_min_usd=250_000, ticket_max_usd=4_000_000, location="Karachi",
         focus_sectors=["Energy & CleanTech", "Logistics & Mobility", "Agriculture & AgriTech", "Manufacturing"],
         thesis="Distributed solar, EV fleets, water and climate-resilient agriculture. Comfortable with hardware and blended finance.",
         email="ahmed@greencrescent.example", portfolio=["SunCycle", "EVolve Rickshaw", "AquaFarm"], loves=["Carbon or cost savings", "Asset financing models"],
         red_flags=["No path to scale"], risk_appetite=0.5, min_score=62, min_som_usd=1_000_000, response_days=10),
    _inv(11, business_name="Bazaar Brands Capital", investor_name="Hira Javed", firm_type="Venture capital", category="consumer",
         stage=["Seed", "Series A"], ticket_min_usd=75_000, ticket_max_usd=600_000, location="Lahore",
         focus_sectors=["Food & Consumer Services", "E-commerce & Retail", "Media & Entertainment"],
         thesis="Consumer brands, D2C and quick-commerce with strong repeat purchase and community-led growth.",
         email="hira@bazaarbrands.example", portfolio=["Chai Wala Co.", "Daraz Picks", "Glow PK"], loves=["Repeat purchase", "Brand love", "Healthy contribution margin"],
         red_flags=["Discount-driven growth"], risk_appetite=0.6, min_score=60, response_days=6),
    _inv(12, business_name="Diaspora Angels Network", investor_name="Kamran Yusuf", firm_type="Angel network", category="generalist",
         stage=["Pre-seed", "Seed"], ticket_min_usd=25_000, ticket_max_usd=200_000, location="London / Toronto / Karachi",
         focus_sectors=["Technology", "Healthcare & Wellness", "Fintech & Finance", "Education & EdTech", "E-commerce & Retail"],
         thesis="250 overseas Pakistani professionals investing back home. Strong on intros abroad and export-ready products.",
         email="kamran@diaspora-angels.example", portfolio=["Remitly PK", "DocNow", "Craftsy"], loves=["Export potential", "Trustworthy founders"],
         red_flags=["Unclear governance"], risk_appetite=0.65, min_score=58, response_days=6),
    _inv(13, business_name="Mezan Revenue Finance", investor_name="Asad Rehman", firm_type="Revenue-based financing", category="credit",
         stage=["Seed", "Series A"], ticket_min_usd=20_000, ticket_max_usd=500_000, location="Karachi",
         focus_sectors=["E-commerce & Retail", "Technology", "Food & Consumer Services", "Logistics & Mobility"],
         thesis="Non-dilutive capital repaid as 6–10% of monthly revenue. Shariah-compliant structures available. No equity taken.",
         email="asad@mezan-rbf.example", portfolio=["120+ businesses funded"], loves=["Predictable monthly revenue", "Positive contribution margin"],
         red_flags=["Pre-revenue", "Thin margins"], risk_appetite=0.3, min_score=60, response_days=3, dilutive=False,
         weights={"thesis": 0.1, "stage": 0.16, "quality": 0.14, "economics": 0.34, "market": 0.06, "risk": 0.2}),
    _inv(14, business_name="Ignite National Grant Programme", investor_name="Programme Office", firm_type="Government grant", category="credit",
         stage=["Pre-seed", "Seed"], ticket_min_usd=5_000, ticket_max_usd=50_000, location="Islamabad",
         focus_sectors=["Technology", "Agriculture & AgriTech", "Healthcare & Wellness", "Education & EdTech", "Energy & CleanTech"],
         thesis="Non-dilutive grants for technology-led startups solving national challenges. Milestone-based disbursement.",
         email="grants@ignite.example", portfolio=["400+ grantees"], loves=["Local innovation", "Social benefit"],
         red_flags=["Pure trading businesses"], risk_appetite=0.8, min_score=50, response_days=21, dilutive=False,
         weights={"thesis": 0.32, "stage": 0.22, "quality": 0.18, "economics": 0.06, "market": 0.06, "risk": 0.16}),
    _inv(15, business_name="CrowdPK Equity", investor_name="Nida Aslam", firm_type="Equity crowdfunding", category="consumer",
         stage=["Seed"], ticket_min_usd=20_000, ticket_max_usd=250_000, location="Online",
         focus_sectors=["Food & Consumer Services", "E-commerce & Retail", "Media & Entertainment", "Healthcare & Wellness"],
         thesis="Lets your customers become shareholders. Works best for brands with a loyal community and a story people repeat.",
         email="nida@crowdpk.example", portfolio=["31 campaigns"], loves=["Community", "Simple story"], red_flags=["B2B-only products"],
         risk_appetite=0.7, min_score=55, response_days=5),
    _inv(16, business_name="Sarmaya Venture Debt", investor_name="Faisal Khan", firm_type="Venture debt", category="credit",
         stage=["Series A", "Growth"], ticket_min_usd=250_000, ticket_max_usd=3_000_000, location="Karachi",
         focus_sectors=["Technology", "Fintech & Finance", "Logistics & Mobility", "Manufacturing"],
         thesis="Term loans alongside equity rounds to extend runway without extra dilution. Needs a lead investor and 12+ months of runway.",
         email="faisal@sarmaya-debt.example", portfolio=["Truckit", "Finja", "Mobilink Retail"], loves=["Strong lead investor", "Recurring revenue"],
         red_flags=["Short runway", "No institutional backing"], risk_appetite=0.25, min_score=72, response_days=10, dilutive=False,
         weights={"thesis": 0.12, "stage": 0.2, "quality": 0.18, "economics": 0.26, "market": 0.1, "risk": 0.14}),
    _inv(17, business_name="Peshawar Frontier Angels", investor_name="Gul Afridi", firm_type="Angel investor", category="generalist",
         stage=["Pre-seed", "Seed"], ticket_min_usd=5_000, ticket_max_usd=40_000, location="Peshawar",
         focus_sectors=["Agriculture & AgriTech", "Logistics & Mobility", "Food & Consumer Services", "Manufacturing"],
         thesis="Backs practical, cash-generating businesses outside the big three cities. Hands-on with operations and local networks.",
         email="gul@frontier-angels.example", portfolio=["Khyber Transport", "Dry Fruit Direct"], loves=["Operational grit", "Underserved regions"],
         red_flags=["Burn-heavy growth"], risk_appetite=0.55, min_score=50, response_days=4),
    _inv(18, business_name="MedTech Partners Asia", investor_name="Dr. Rabia Saeed", firm_type="Venture capital", category="impact",
         stage=["Seed", "Series A"], ticket_min_usd=150_000, ticket_max_usd=1_200_000, location="Lahore / Singapore",
         focus_sectors=["Healthcare & Wellness"],
         thesis="Clinical workflow, diagnostics and care-delivery companies. Physician-led diligence on clinical value and regulation.",
         email="rabia@medtech-partners.example", portfolio=["Marham", "LabLink", "CareQueue"], loves=["Clinician adoption", "Recurring B2B revenue"],
         red_flags=["Unvalidated clinical claims"], risk_appetite=0.45, min_score=64, response_days=8),
]

for _i in SYNTHETIC_INVESTORS:
    _i["category_label"] = CATEGORIES[_i["category"]]["label"]


# --- Synthetic talent -------------------------------------------------------------

def _tal(i: int, **kw: Any) -> Dict[str, Any]:
    base = {
        "id": f"syn-tal-{i:02d}",
        "synthetic": True,
        "created_at": SEED_CREATED_AT,
        "updated_at": SEED_CREATED_AT,
        "portfolio_url": "",
        "bio": "",
    }
    base.update(kw)
    return base


SYNTHETIC_TALENT: List[Dict[str, Any]] = [
    _tal(1, name="Ali Hassan", role="Engineering", headline="Full-stack engineer · React & Node", primary_skills=["React", "Node.js", "PostgreSQL", "AWS"],
         location="Lahore", experience_level="Senior", years=7, availability="Full-time", monthly_rate_pkr=550_000, equity="0.5–1.5%",
         email="ali.hassan@talent.example", bio="Built checkout and logistics systems at two Lahore scale-ups. Ships fast, writes tests."),
    _tal(2, name="Mehwish Tariq", role="Design", headline="Product designer · mobile-first", primary_skills=["UI/UX Design", "Figma", "User Research", "Prototyping"],
         location="Karachi", experience_level="Mid-level", years=4, availability="Full-time", monthly_rate_pkr=320_000, equity="0.3–1%",
         email="mehwish@talent.example", bio="Designs for low-literacy and Urdu-first users. Ran 60+ usability sessions."),
    _tal(3, name="Bilal Chaudhry", role="Growth", headline="Growth marketer · performance & WhatsApp", primary_skills=["Digital Marketing", "Performance Ads", "SEO", "Content"],
         location="Lahore", experience_level="Mid-level", years=5, availability="Full-time", monthly_rate_pkr=280_000, equity="0.3–0.8%",
         email="bilal.c@talent.example", bio="Took a D2C brand from 0 to 9,000 monthly orders with sub-PKR 400 CAC."),
    _tal(4, name="Sana Iqbal", role="Operations", headline="Operations lead · last-mile & supply", primary_skills=["Operations", "Supply Chain", "Vendor Management", "Excel"],
         location="Rawalpindi", experience_level="Senior", years=8, availability="Full-time", monthly_rate_pkr=380_000, equity="0.5–1.5%",
         email="sana.iqbal@talent.example", bio="Ran kitchen and rider operations for a 40,000-order-a-month food platform."),
    _tal(5, name="Usama Khalid", role="Engineering", headline="Mobile engineer · Flutter", primary_skills=["Flutter", "Firebase", "Kotlin", "REST APIs"],
         location="Islamabad", experience_level="Mid-level", years=4, availability="Full-time", monthly_rate_pkr=350_000, equity="0.3–1%",
         email="usama@talent.example", bio="Shipped five apps to 1M+ installs combined. Offline-first sync specialist."),
    _tal(6, name="Fatima Zahra", role="Finance", headline="Finance & compliance · ex-Big Four", primary_skills=["Finance", "Compliance", "Financial Modelling", "Fundraising"],
         location="Karachi", experience_level="Senior", years=9, availability="Part-time", monthly_rate_pkr=300_000, equity="0.5–1%",
         email="fatima.z@talent.example", bio="SECP and SBP filings, fundraising data rooms and monthly investor reporting."),
    _tal(7, name="Hassan Raza", role="Sales", headline="B2B sales · SMEs and clinics", primary_skills=["Sales", "Account Management", "CRM", "Negotiation"],
         location="Islamabad", experience_level="Senior", years=6, availability="Full-time", monthly_rate_pkr=260_000, equity="0.3–1%",
         email="hassan.raza@talent.example", bio="Closed 300+ SME accounts for a SaaS company; knows the Twin Cities clinic market."),
    _tal(8, name="Areeba Noor", role="Data", headline="Data analyst · Python & SQL", primary_skills=["Data Analysis", "Python", "SQL", "Dashboards"],
         location="Lahore", experience_level="Junior", years=2, availability="Full-time", monthly_rate_pkr=180_000, equity="0.1–0.4%",
         email="areeba@talent.example", bio="Cohort, churn and pricing analysis. Loves turning messy sheets into dashboards."),
    _tal(9, name="Omar Farooq", role="Product", headline="Product manager · marketplaces", primary_skills=["Product Management", "Roadmapping", "User Research", "Analytics"],
         location="Karachi", experience_level="Senior", years=7, availability="Full-time", monthly_rate_pkr=480_000, equity="0.5–1.5%",
         email="omar.f@talent.example", bio="Led supply-side product for a two-sided marketplace from seed to Series B."),
    _tal(10, name="Zoya Sheikh", role="Growth", headline="Content & community lead", primary_skills=["Content", "Community", "Social Media", "Video Editing"],
         location="Karachi", experience_level="Mid-level", years=3, availability="Part-time", monthly_rate_pkr=150_000, equity="0.2–0.5%",
         email="zoya@talent.example", bio="Grew a 120k Instagram community for an edtech brand with Urdu short-form video."),
    _tal(11, name="Danish Ali", role="Engineering", headline="Backend engineer · payments", primary_skills=["Python", "Django", "Payments", "Security"],
         location="Islamabad", experience_level="Senior", years=8, availability="Full-time", monthly_rate_pkr=600_000, equity="0.5–2%",
         email="danish@talent.example", bio="Integrated Raast, 1LINK and card switches. PCI-DSS and SBP sandbox experience."),
    _tal(12, name="Kiran Shah", role="Operations", headline="Customer support & quality lead", primary_skills=["Customer Support", "Operations", "Quality", "Training"],
         location="Lahore", experience_level="Mid-level", years=5, availability="Full-time", monthly_rate_pkr=160_000, equity="0.1–0.4%",
         email="kiran@talent.example", bio="Built a 25-person bilingual support team with a 94% CSAT."),
    _tal(13, name="Rehan Malik", role="Operations", headline="Agri supply chain specialist", primary_skills=["Supply Chain", "Agriculture", "Logistics", "Sales"],
         location="Multan", experience_level="Senior", years=10, availability="Full-time", monthly_rate_pkr=290_000, equity="0.3–1%",
         email="rehan@talent.example", bio="A decade sourcing from farmers across South Punjab for exporters and cold stores."),
    _tal(14, name="Nimra Aftab", role="Design", headline="Brand & visual designer", primary_skills=["Branding", "UI/UX Design", "Illustration", "Content"],
         location="Islamabad", experience_level="Mid-level", years=4, availability="Weekends", monthly_rate_pkr=120_000, equity="0.1–0.3%",
         email="nimra@talent.example", bio="Identities and packaging for 20+ local brands."),
    _tal(15, name="Talha Butt", role="Engineering", headline="Frontend engineer · Next.js", primary_skills=["React", "Next.js", "TypeScript", "UI/UX Design"],
         location="Faisalabad", experience_level="Junior", years=2, availability="Full-time", monthly_rate_pkr=170_000, equity="0.1–0.4%",
         email="talha@talent.example", bio="Fast learner who has shipped three SaaS dashboards end to end."),
    _tal(16, name="Dr. Saad Anwar", role="Advisor", headline="Healthcare advisor · practising GP", primary_skills=["Healthcare", "Clinical Operations", "Compliance", "Sales"],
         location="Islamabad", experience_level="Lead / Principal", years=12, availability="Advisory", monthly_rate_pkr=0, equity="0.25–0.5% (advisor)",
         email="saad.anwar@talent.example", bio="Runs two family clinics; advises health startups on workflows and doctor adoption."),
    _tal(17, name="Maryam Javed", role="Sales", headline="Partnerships & BD · telco and banks", primary_skills=["Partnerships", "Sales", "Negotiation", "Fintech"],
         location="Karachi", experience_level="Senior", years=8, availability="Full-time", monthly_rate_pkr=420_000, equity="0.4–1%",
         email="maryam.j@talent.example", bio="Closed distribution deals with two telcos and three banks."),
    _tal(18, name="Waqas Ahmed", role="Operations", headline="Fleet & logistics manager", primary_skills=["Logistics", "Operations", "Fleet Management", "Excel"],
         location="Karachi", experience_level="Mid-level", years=6, availability="Full-time", monthly_rate_pkr=230_000, equity="0.2–0.6%",
         email="waqas@talent.example", bio="Managed a 150-bike delivery fleet; cut cost per drop by 22%."),
]


# --- Sample deal flow for investor accounts -----------------------------------------

SYNTHETIC_LISTINGS: List[Dict[str, Any]] = [
    {"id": "syn-deal-01", "name": "KhetSmart", "tagline": "Soil sensors and SMS crop advice for small farms", "industry": "Agriculture & AgriTech",
     "city": "Multan", "probability": 81, "budget_required": "PKR 1.5 – 5M",
     "summary": "Subscription crop advisory for 5–25 acre farms, sold through input dealers. 1,100 paying farmers in a 9-month pilot."},
    {"id": "syn-deal-02", "name": "ClinicFlow", "tagline": "Appointments and live queues for family clinics", "industry": "Healthcare & Wellness",
     "city": "Islamabad", "probability": 78, "budget_required": "PKR 2 – 5 lakh",
     "summary": "SaaS for private clinics; patients see their live token on WhatsApp. 46 clinics paying PKR 4,000/month."},
    {"id": "syn-deal-03", "name": "Udhaar Ledger", "tagline": "Digital credit book for kiryana stores", "industry": "Fintech & Finance",
     "city": "Karachi", "probability": 84, "budget_required": "$50k – 250k",
     "summary": "Free ledger app with paid reminders and supplier financing. 18,000 weekly active shops; lending pilot with a microfinance bank."},
    {"id": "syn-deal-04", "name": "TiffinHub", "tagline": "Home-cooked lunch subscriptions for offices", "industry": "Food & Consumer Services",
     "city": "Rawalpindi", "probability": 76, "budget_required": "PKR 5 – 15 lakh",
     "summary": "Vetted home cooks deliver 2,400 lunches a day to 60 offices. Contribution margin positive since month 5."},
    {"id": "syn-deal-05", "name": "SolarSaath", "tagline": "Pay-as-you-go rooftop solar for shops", "industry": "Energy & CleanTech",
     "city": "Lahore", "probability": 80, "budget_required": "$250k – 1M",
     "summary": "Asset-financed 3–5 kW systems repaid monthly through mobile wallets. 640 installs, 1.8% default rate."},
    {"id": "syn-deal-06", "name": "Seekho Live", "tagline": "Urdu cohort courses for job-ready skills", "industry": "Education & EdTech",
     "city": "Lahore", "probability": 77, "budget_required": "PKR 15 – 50 lakh",
     "summary": "Six-week live cohorts in digital marketing and bookkeeping. 3,200 graduates, 41% placement within 90 days."},
    {"id": "syn-deal-07", "name": "Haul Pakistan", "tagline": "Digital freight matching for intercity trucking", "industry": "Logistics & Mobility",
     "city": "Karachi", "probability": 82, "budget_required": "$250k – 1M",
     "summary": "Matches shippers with 4,000 vetted truckers; 9% take rate, 31% month-on-month GMV growth over two quarters."},
    {"id": "syn-deal-08", "name": "Craftora", "tagline": "Export marketplace for Pakistani artisans", "industry": "E-commerce & Retail",
     "city": "Hyderabad", "probability": 75, "budget_required": "$10k – 50k",
     "summary": "Curated handicrafts shipped to the UK and Gulf. 38% repeat buyers; average order $64."},
]
for _l in SYNTHETIC_LISTINGS:
    _l.update({
        "synthetic": True, "title": _l["name"], "success_probability": _l["probability"], "score": _l["probability"],
        "budget": _l["budget_required"], "founder_name": "Sample founder", "founder": "Sample founder",
        "founder_email": "", "email": "", "created_at": SEED_CREATED_AT, "updated_at": SEED_CREATED_AT,
    })


def seed() -> None:
    """Writes the synthetic network into the store (idempotent; fixed ids)."""
    for inv in SYNTHETIC_INVESTORS:
        store.portal_put("investor", inv["id"], inv["email"], inv)
    for tal in SYNTHETIC_TALENT:
        store.portal_put("talent", tal["id"], tal["email"], tal)
    for deal in SYNTHETIC_LISTINGS:
        store.portal_put("startup", deal["id"], "", deal)


# --- Reading a report ------------------------------------------------------------------

def _f(value: Any, default: float = 0.0) -> float:
    try:
        n = float(value)
        return n if math.isfinite(n) else default
    except (TypeError, ValueError):
        return default


def report_facts(report: Dict[str, Any], ask_usd: Optional[float] = None) -> Dict[str, Any]:
    m = report.get("metrics") or {}
    mi = m.get("model_inputs") or {}
    fx = _f(m.get("fx_rate_pkr_per_usd"), 280.0) if (m.get("currency") == "PKR") else 1.0
    fx = fx or 1.0
    score = _f(report.get("feasibility_score", m.get("feasibility_score")))
    score = score * 100 if score <= 1 else score
    gap_usd = max(0.0, _f(m.get("funding_gap")) / fx)
    fixed_usd = _f(mi.get("monthly_fixed_costs_usd"))
    budget_usd = _f(mi.get("budget_usd"))
    if not ask_usd or ask_usd <= 0:
        ask_usd = gap_usd * 1.25 + fixed_usd * 6 if gap_usd > 0 else fixed_usd * 12
        ask_usd = ask_usd or max(budget_usd, 10_000.0)
    risks = report.get("risks") or []
    high_risks = [r for r in risks if str(r.get("severity", "")).lower() in ("high", "critical")]
    dealbreakers = m.get("dealbreakers") or {}
    failed = [k for k, ok in dealbreakers.items() if ok is False] if isinstance(dealbreakers, dict) else []
    projection = m.get("monthly_projection") or []
    rev12 = sum(_f(p.get("revenue")) for p in projection if 1 <= _f(p.get("month")) <= 12) / fx
    location = str(report.get("target_location") or (report.get("input") or {}).get("location") or "")
    return {
        "name": report.get("name") or "Your startup",
        "sector": report.get("detected_sector") or (report.get("input") or {}).get("industry") or "",
        "families": families_of(report.get("detected_sector"), (report.get("input") or {}).get("industry"), (report.get("input") or {}).get("idea")),
        "score": score,
        "ask_usd": float(ask_usd),
        "som_usd": _f(m.get("som")) / fx,
        "tam_usd": _f(m.get("tam")) / fx,
        "ltv_cac": _f(m.get("ltv_cac_ratio")),
        "gross_margin": _f(m.get("gross_margin_pct"), 50.0),
        "breakeven": _f(m.get("breakeven_month_value"), 36.0) or 36.0,
        "rev12_usd": rev12,
        "high_risks": high_risks,
        "failed_dealbreakers": failed,
        "risk_titles": [str(r.get("title", "")) for r in high_risks + [r for r in risks if r not in high_risks]][:6],
        "location": location,
        "budget_usd": budget_usd,
        "fx": fx,
        "currency": m.get("currency") or "USD",
        "monthly_fixed_usd": fixed_usd,
    }


def _usd(v: float) -> str:
    if v >= 1_000_000:
        return f"${v / 1_000_000:.1f}M".replace(".0M", "M")
    if v >= 1000:
        return f"${v / 1000:.0f}k"
    return f"${v:.0f}"


def _nice_round(v: float) -> float:
    if v <= 0:
        return 0.0
    mag = 10 ** max(0, int(math.log10(v)) - 1)
    return round(v / mag) * mag


# --- Investor fit -----------------------------------------------------------------------

CRITERIA_LABELS = {
    "thesis": "Thesis fit",
    "stage": "Cheque & stage fit",
    "quality": "Feasibility score",
    "economics": "Unit economics",
    "market": "Market size",
    "risk": "Risk profile",
}


def _clamp(v: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, v))


def evaluate(investor: Dict[str, Any], facts: Dict[str, Any]) -> Dict[str, Any]:
    """Scores how a given investor would see this report, and simulates their response."""
    inv_fams = families_of(" ".join(investor.get("focus_sectors") or []))
    overlap = facts["families"] & inv_fams
    generalist = investor.get("category") == "generalist"
    thesis = 100.0 if overlap else (62.0 if generalist else 18.0)

    ask = facts["ask_usd"]
    lo, hi = float(investor.get("ticket_min_usd") or 0), float(investor.get("ticket_max_usd") or 1)
    if lo <= ask <= hi:
        stage = 100.0
    elif ask < lo:
        stage = _clamp(100 * math.sqrt(ask / lo)) if lo else 100.0  # too small for them to bother
    else:
        ratio = ask / hi
        stage = 72.0 if ratio <= 2 else 45.0 if ratio <= 4 else 20.0

    bar = float(investor.get("min_score") or 60)
    s = facts["score"]
    quality = _clamp(70 + (s - bar) * 1.5) if s >= bar else _clamp(70 - (bar - s) * 3.2)

    ltv = facts["ltv_cac"]
    econ = _clamp(min(ltv, 6) / 3 * 55) * 0.5 + _clamp(facts["gross_margin"] * 1.2) * 0.25 + _clamp(100 - max(0, facts["breakeven"] - 6) * 3.2) * 0.25

    need = float(investor.get("min_som_usd") or 0)
    som = facts["som_usd"]
    market = 85.0 if not need else _clamp(100 * som / need) if som < need else 100.0
    if not need:
        market = _clamp(55 + 15 * math.log10(max(som, 1_000) / 50_000)) if som else 55.0

    appetite = float(investor.get("risk_appetite") or 0.5)
    hazards = len(facts["high_risks"]) + 2 * len(facts["failed_dealbreakers"])
    risk = _clamp(100 - hazards * (22 - 16 * appetite))

    parts = {"thesis": thesis, "stage": stage, "quality": quality, "economics": econ, "market": market, "risk": risk}
    weights = investor.get("weights") or {}
    total_w = sum(weights.get(k, 0) for k in parts) or 1
    fit = sum(parts[k] * weights.get(k, 0) for k in parts) / total_w
    if not overlap and not generalist:
        fit = min(fit, 52.0)  # out-of-thesis deals rarely get a meeting
    if stage < 45:
        fit = min(fit, 38.0 + stage * 0.45)  # cheque size mismatch: at best a conversation for a later round
    fit = round(_clamp(fit))

    verdict = "meeting" if fit >= 75 else "conditional" if fit >= 55 else "pass"
    verdict_label = {"meeting": "Wants a meeting", "conditional": "Interested, with conditions", "pass": "Likely to pass"}[verdict]

    ordered = sorted(parts.items(), key=lambda kv: kv[1], reverse=True)
    strengths = [_phrase(k, v, facts, investor, True) for k, v in ordered if v >= 65][:3]
    concerns = [_phrase(k, v, facts, investor, False) for k, v in reversed(ordered) if v < 60][:3]

    questions = _questions(parts, facts, investor)
    terms = _terms(investor, facts, fit) if verdict != "pass" else None
    return {
        "investor_id": investor.get("id"),
        "fit": fit,
        "verdict": verdict,
        "verdict_label": verdict_label,
        "breakdown": [{"key": k, "label": CRITERIA_LABELS[k], "score": round(v), "weight": round(weights.get(k, 0) / total_w, 2)} for k, v in parts.items()],
        "strengths": strengths,
        "concerns": concerns,
        "questions": questions,
        "terms": terms,
        "ask_usd": round(ask),
        "reply": _reply(investor, facts, verdict, strengths, concerns, terms, weakest=min(parts, key=parts.get)),
        "simulated": bool(investor.get("synthetic")),
    }


def _phrase(key: str, v: float, f: Dict[str, Any], inv: Dict[str, Any], good: bool) -> str:
    sector = f["sector"] or "this sector"
    if key == "thesis":
        return f"{sector} sits squarely in their focus" if good else f"{sector} is outside their stated focus"
    if key == "stage":
        rng = inv.get("ticket_size")
        return f"Your {_usd(f['ask_usd'])} raise fits their {rng} cheque" if good else f"Your {_usd(f['ask_usd'])} raise doesn't fit their {rng} cheque"
    if key == "quality":
        return f"Feasibility score of {round(f['score'])} clears their bar" if good else f"Feasibility score of {round(f['score'])} is below the {inv.get('min_score')} they usually need"
    if key == "economics":
        if good:
            return f"LTV/CAC of {f['ltv_cac']:.1f}× and break-even around month {int(f['breakeven'])}"
        return f"Unit economics are thin: LTV/CAC {f['ltv_cac']:.1f}×, break-even month {int(f['breakeven'])}"
    if key == "market":
        return f"Obtainable market of {_usd(f['som_usd'])} is big enough for them" if good else f"Obtainable market of {_usd(f['som_usd'])} looks small for their fund"
    n = len(f["high_risks"]) + len(f["failed_dealbreakers"])
    return "Few high-severity risks" if good else f"{n} high-severity risk{'s' if n != 1 else ''} to de-risk first"


def _questions(parts: Dict[str, float], f: Dict[str, Any], inv: Dict[str, Any]) -> List[str]:
    qs: List[str] = []
    weakest = sorted(parts.items(), key=lambda kv: kv[1])
    bank = {
        "economics": "Walk me through your CAC by channel. Which one is cheapest, and how sure are you?",
        "market": "How does this become a much bigger business than your first city?",
        "quality": "What evidence do you have that customers will pay at this price?",
        "risk": "Which single assumption, if wrong, kills this business? How will you test it in 30 days?",
        "stage": f"Why raise {_usd(f['ask_usd'])} now, and what milestones does it buy?",
        "thesis": "Why are you the right team to win this market?",
    }
    for k, _ in weakest[:3]:
        qs.append(bank[k])
    if f["risk_titles"]:
        qs.append(f"How are you handling “{f['risk_titles'][0]}”?")
    cat = inv.get("category")
    extra = {
        "capital_markets": "What would audited revenue and governance look like in three years, ahead of a listing?",
        "credit": "What does monthly revenue look like for the last six months, and how predictable is it?",
        "impact": "Which impact metric will you report every quarter?",
        "climate": "What is the cost or carbon saving per customer, and who pays for the hardware?",
        "fintech": "What licences or bank partnerships do you need, and in what order?",
        "consumer": "What is your repeat-purchase rate after 60 days?",
        "apps": "How many paying users can you reach before spending on ads?",
        "real_assets": "What assets secure the downside if growth is slower than planned?",
        "generalist": "What have you learned from your first ten customer conversations?",
    }.get(cat)
    if extra:
        qs.append(extra)
    seen, out = set(), []
    for q in qs:
        if q not in seen:
            seen.add(q)
            out.append(q)
    return out[:5]


def _terms(inv: Dict[str, Any], f: Dict[str, Any], fit: int) -> Dict[str, Any]:
    lo, hi = float(inv["ticket_min_usd"]), float(inv["ticket_max_usd"])
    amount = _nice_round(_clamp(f["ask_usd"], lo, hi))
    note = f"Their minimum cheque is {_usd(lo)}, above your {_usd(f['ask_usd'])} ask." if f["ask_usd"] < lo * 0.9 else (
        f"Their maximum cheque is {_usd(hi)}; you would need co-investors." if f["ask_usd"] > hi * 1.1 else None)
    result = _terms_core(inv, f, fit, amount)
    if note:
        result["note"] = note
    return result


def _terms_core(inv: Dict[str, Any], f: Dict[str, Any], fit: int, amount: float) -> Dict[str, Any]:
    if not inv.get("dilutive", True):
        firm = inv.get("firm_type", "")
        if "grant" in firm.lower():
            return {"type": "Grant", "amount_usd": amount, "amount": _usd(amount), "summary": f"{_usd(amount)} non-dilutive grant, paid against milestones."}
        if "revenue" in firm.lower():
            cap = 1.4 if fit >= 72 else 1.6
            return {"type": "Revenue-based financing", "amount_usd": amount, "amount": _usd(amount),
                    "summary": f"{_usd(amount)} repaid at 8% of monthly revenue up to a {cap}× cap. No equity."}
        return {"type": "Venture debt", "amount_usd": amount, "amount": _usd(amount),
                "summary": f"{_usd(amount)} 36-month term loan at ~16% with a small warrant. Needs an equity lead."}
    dilution = 0.22 - (fit - 55) / 45 * 0.10  # 22% at a borderline fit, 12% at a perfect one
    stage = (inv.get("stage") or ["Seed"])[0]
    if stage in ("Series A", "Growth"):
        dilution -= 0.03
    dilution = _clamp(dilution, 0.08, 0.25)
    post = amount / dilution
    pre = post - amount
    return {
        "type": "Equity" if "accelerator" not in inv.get("firm_type", "").lower() else "Accelerator equity",
        "amount_usd": amount,
        "amount": _usd(amount),
        "equity_pct": round(dilution * 100, 1),
        "pre_money_usd": _nice_round(pre),
        "pre_money": _usd(_nice_round(pre)),
        "post_money": _usd(_nice_round(post)),
        "summary": f"{_usd(amount)} for about {dilution * 100:.0f}% at a {_usd(_nice_round(pre))} pre-money valuation.",
    }


def _reply(inv: Dict[str, Any], f: Dict[str, Any], verdict: str, strengths: List[str], concerns: List[str],
           terms: Optional[Dict[str, Any]], weakest: str = "") -> str:
    first = (inv.get("investor_name") or "The team").split(" ")[0]
    if first in ("Dr.", "Programme"):
        first = inv.get("investor_name")
    name = f["name"]
    if verdict == "meeting":
        lead = (strengths[0] if strengths else "The numbers are interesting").replace("their", "our").replace("clears our bar", "clears our bar")
        body = (f"Thanks for sending {name}. {lead}, which is exactly what we look for. "
                f"I'd like to set up a 30-minute call this week. Please bring your latest customer numbers and the model behind your forecast.")
    elif verdict == "conditional":
        worry = (concerns[0][0].lower() + concerns[0][1:]).replace("their", "our") if concerns else "there are a couple of open questions"
        if weakest == "stage":
            body = (f"Thanks for sharing {name}. There's a lot to like, but {worry}. "
                    f"Let's stay in touch: when you raise a round that matches our cheque size, I'd be glad to take a proper look.")
        else:
            body = (f"Thanks for sharing {name}. There's a lot to like, but {worry}. "
                    f"If you can show progress on that in the next 4–6 weeks, I'd be glad to take a proper look. Keep me posted.")
    else:
        worry = (concerns[0][0].lower() + concerns[0][1:]).replace("their", "our") if concerns else "it isn't a fit for our current fund"
        body = (f"Thank you for thinking of us for {name}. We're going to pass for now: {worry}. "
                f"This isn't a judgement on you. Please do keep us updated as things change.")
    return f"Hi,\n\n{body}\n\n{first}\n{inv.get('business_name', '')}"


def normalize_investor(inv: Dict[str, Any]) -> Dict[str, Any]:
    """Fills scoring fields for a real member's profile from the cheque band they picked."""
    if inv.get("ticket_max_usd"):
        return inv
    lo, hi = TICKET_RANGES.get((inv.get("ticket_size") or "").replace("-", "–"), (10_000, 500_000))
    return {**inv, "ticket_min_usd": lo, "ticket_max_usd": hi, "min_score": inv.get("min_score") or 60,
            "category": inv.get("category") if inv.get("category") in CATEGORIES else "generalist"}


def rank(investors: Iterable[Dict[str, Any]], facts: Dict[str, Any]) -> List[Dict[str, Any]]:
    out = []
    for inv in investors:
        inv = normalize_investor(inv)
        ev = evaluate(inv, facts)
        out.append({"investor_id": inv.get("id"), "fit": ev["fit"], "verdict": ev["verdict"], "verdict_label": ev["verdict_label"],
                    "strengths": ev["strengths"][:2], "concerns": ev["concerns"][:2], "terms": ev["terms"]})
    out.sort(key=lambda r: r["fit"], reverse=True)
    return out


# --- Team plan ---------------------------------------------------------------------------

ROLE_LIBRARY: Dict[str, Dict[str, Any]] = {
    "fullstack": {"title": "Full-stack engineer", "skills": ["react", "node", "next", "typescript", "postgres", "python"], "seniority": "Senior", "why": "Builds and ships the product"},
    "mobile": {"title": "Mobile engineer", "skills": ["flutter", "kotlin", "firebase", "mobile"], "seniority": "Mid-level", "why": "Your customers live on their phones"},
    "backend": {"title": "Backend & payments engineer", "skills": ["python", "django", "payments", "security"], "seniority": "Senior", "why": "Money movement needs to be secure and compliant"},
    "design": {"title": "Product designer", "skills": ["ui/ux", "figma", "user research", "prototyp"], "seniority": "Mid-level", "why": "Makes it simple enough for first-time users"},
    "growth": {"title": "Growth marketer", "skills": ["digital marketing", "performance", "seo", "content", "social"], "seniority": "Mid-level", "why": "Owns customer acquisition cost"},
    "ops": {"title": "Operations lead", "skills": ["operations", "supply chain", "vendor", "logistics", "quality"], "seniority": "Senior", "why": "Delivers the service reliably every day"},
    "sales": {"title": "B2B sales lead", "skills": ["sales", "account", "crm", "negotiation", "partnership"], "seniority": "Senior", "why": "Closes your first paying accounts"},
    "finance": {"title": "Finance & compliance", "skills": ["finance", "compliance", "modelling", "fundraising"], "seniority": "Part-time", "why": "Keeps books, filings and investor reporting clean"},
    "product": {"title": "Product manager", "skills": ["product management", "roadmap", "analytics"], "seniority": "Senior", "why": "Turns customer feedback into the roadmap"},
    "support": {"title": "Customer support lead", "skills": ["customer support", "training", "quality"], "seniority": "Mid-level", "why": "Protects retention and reviews"},
    "agri": {"title": "Agri supply specialist", "skills": ["agricultur", "supply chain", "logistics"], "seniority": "Senior", "why": "Knows farmers and seasonal supply"},
    "clinical": {"title": "Clinical advisor", "skills": ["healthcare", "clinical", "compliance"], "seniority": "Advisory", "why": "Earns trust with doctors and regulators"},
    "data": {"title": "Data analyst", "skills": ["data analysis", "sql", "python", "dashboard"], "seniority": "Junior", "why": "Tracks cohorts, churn and pricing"},
}

FAMILY_ROLES: Dict[str, List[str]] = {
    "tech": ["fullstack", "design", "growth", "sales"],
    "fintech": ["backend", "finance", "product", "growth"],
    "food": ["ops", "growth", "support", "fullstack"],
    "health": ["fullstack", "sales", "clinical", "support"],
    "education": ["growth", "fullstack", "design", "support"],
    "agri": ["agri", "ops", "mobile", "sales"],
    "logistics": ["ops", "mobile", "data", "sales"],
    "commerce": ["growth", "ops", "fullstack", "support"],
    "realestate": ["sales", "fullstack", "finance", "growth"],
    "energy": ["sales", "ops", "finance", "data"],
    "manufacturing": ["ops", "sales", "finance", "data"],
    "media": ["growth", "design", "fullstack", "sales"],
}

SENIORITY_EQUITY = {"Lead / Principal": (1.0, 2.0), "Senior": (0.5, 1.5), "Mid-level": (0.3, 1.0), "Junior": (0.1, 0.4),
                    "Part-time": (0.25, 0.75), "Advisory": (0.25, 0.5), "Student": (0.05, 0.2)}


def _skill_score(person: Dict[str, Any], wanted: List[str]) -> float:
    hay = " ".join([*(person.get("primary_skills") or []), person.get("headline") or "", person.get("role") or ""]).lower()
    hits = sum(1 for w in wanted if w in hay)
    return min(1.0, hits / max(2, min(3, len(wanted))))


def team_plan(report: Dict[str, Any], talents: List[Dict[str, Any]]) -> Dict[str, Any]:
    facts = report_facts(report)
    fams = list(facts["families"]) or ["tech"]
    order: List[str] = []
    for fam in fams:
        for role in FAMILY_ROLES.get(fam, []):
            if role not in order:
                order.append(role)
    order = order[:4] if len(order) >= 4 else (order + [r for r in FAMILY_ROLES["tech"] if r not in order])[:4]
    city = facts["location"].split(",")[0].strip().lower()

    roles = []
    monthly_total_pkr = 0.0
    for idx, key in enumerate(order):
        spec = ROLE_LIBRARY[key]
        scored = []
        for t in talents:
            sk = _skill_score(t, spec["skills"])
            if sk <= 0:
                continue
            same_city = bool(city) and city in str(t.get("location") or "").lower()
            avail = str(t.get("availability") or "")
            avail_bonus = 0.1 if avail == "Full-time" or (spec["seniority"] in ("Part-time", "Advisory") and avail in ("Part-time", "Advisory")) else 0.0
            match = round(100 * min(1.0, sk * 0.75 + (0.15 if same_city else 0.0) + avail_bonus))
            scored.append({"talent_id": t.get("id"), "name": t.get("name"), "headline": t.get("headline") or (t.get("details") or {}).get("headline"),
                           "location": t.get("location") or (t.get("details") or {}).get("location"), "match": match,
                           "monthly_rate_pkr": t.get("monthly_rate_pkr"), "equity": t.get("equity"), "synthetic": bool(t.get("synthetic")),
                           "same_city": same_city})
        scored.sort(key=lambda c: (c["match"], c["same_city"]), reverse=True)
        top = scored[:3]
        rate = float(top[0]["monthly_rate_pkr"] or 0) if top and top[0].get("monthly_rate_pkr") is not None else 0.0
        hire_month = 1 if idx < 2 else 3 if idx == 2 else 6
        eq = SENIORITY_EQUITY.get(spec["seniority"], (0.3, 1.0))
        roles.append({"key": key, "title": spec["title"], "why": spec["why"], "seniority": spec["seniority"], "hire_month": hire_month,
                      "equity_range": f"{eq[0]:g}–{eq[1]:g}%", "equity_mid": round((eq[0] + eq[1]) / 2, 2), "candidates": top,
                      "monthly_cost_pkr": rate})
        monthly_total_pkr += rate

    fx = facts["fx"] if facts["currency"] == "PKR" else 280.0
    budget_pkr = facts["budget_usd"] * fx if facts["budget_usd"] else 0.0
    first_two = sum(r["monthly_cost_pkr"] for r in roles if r["hire_month"] == 1)
    months_covered = round(budget_pkr / first_two, 1) if first_two and budget_pkr else None
    hires_equity = round(sum(r["equity_mid"] for r in roles), 2)
    esop = 10.0
    founders = round(100 - esop - hires_equity, 2)
    return {
        "startup": facts["name"],
        "sector": facts["sector"],
        "roles": roles,
        "monthly_payroll_pkr": monthly_total_pkr,
        "first_hires_monthly_pkr": first_two,
        "budget_pkr": budget_pkr,
        "months_covered_by_budget": months_covered,
        "equity": [
            {"label": "Founders", "pct": founders},
            {"label": "Early hires", "pct": hires_equity},
            {"label": "Option pool (ESOP)", "pct": esop},
        ],
        "advice": _team_advice(months_covered, roles),
    }


def _team_advice(months: Optional[float], roles: List[Dict[str, Any]]) -> List[str]:
    tips = []
    if months is not None and months < 6:
        tips.append("Your starting budget covers less than six months of the first two hires. Offer more equity and less salary, or start part-time.")
    elif months is not None:
        tips.append(f"Your starting budget covers about {months:g} months of the first two hires; plan your raise before month {max(3, int(months) - 3)}.")
    tips.append("Hire for the riskiest assumption first: the role that proves customers will pay.")
    tips.append("Vest all equity over four years with a one-year cliff, founders included.")
    if any(r["seniority"] == "Advisory" for r in roles):
        tips.append("Advisors typically get 0.25–0.5% over two years, in exchange for a set number of hours each month.")
    return tips


def now() -> str:
    return datetime.now(timezone.utc).isoformat()
