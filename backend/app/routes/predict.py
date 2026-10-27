# backend/app/routes/predict.py
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field, field_validator, AliasChoices
from typing import List, Optional, Dict, Any, Set
from enum import Enum
import json
import re
import asyncio
import urllib.parse
import html
import httpx
from app.config import settings
from app.routes.rag import get_similar_startups, StartupQueryRequest, PRELOADED_KB
from app.engine import (
    parse_user_budget_usd,
    run_deterministic_financial_engine,
    calculate_top_sensitive_assumptions
)
from app.agent import run_external_research_agent
import uuid

router = APIRouter(prefix="/predict", tags=["Prediction & Synthesis"])

# In-memory store for shared public reports (indexed by report ID)
SHARED_PUBLIC_REPORTS: Dict[str, Dict[str, Any]] = {}

class ShareToggleRequest(BaseModel):
    is_public: bool
    report_data: Optional[Dict[str, Any]] = None

class IndustryEnum(str, Enum):
    TECHNOLOGY = "Technology"
    FOOD_CONSUMER = "Food & Consumer Services"
    FINTECH_FINANCE = "Fintech & Finance"
    HEALTH_MEDICAL = "Health & Medical"
    EDUCATION = "Education"
    ECOMMERCE_RETAIL = "E-commerce & Retail"
    AGRICULTURE = "Agriculture"
    LOGISTICS_TRANSPORT = "Logistics & Transport"
    MANUFACTURING_HARDWARE = "Manufacturing & Hardware"
    MEDIA_ENTERTAINMENT = "Media & Entertainment"
    REAL_ESTATE = "Real Estate"
    ENERGY_CLEANTECH = "Energy & Cleantech"
    OTHER = "Other"

def sanitize_text(text: Optional[str]) -> Optional[str]:
    if not text:
        return text
    clean = re.sub(r'<[^>]*>', '', text)
    clean = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]', '', clean)
    return html.unescape(clean.strip())

class IdeaAnalysisRequest(BaseModel):
    idea: str = Field(..., min_length=20, max_length=2000, validation_alias=AliasChoices("idea", "idea_text"))
    industry: Optional[IndustryEnum] = None
    budget_range: Optional[str] = Field(None, validation_alias=AliasChoices("budget_range", "budget"))
    target_market: Optional[str] = Field(None, max_length=200)
    location: Optional[str] = Field(None, max_length=100, validation_alias=AliasChoices("location", "target_location"))
    use_live_research: Optional[bool] = False
    user_email: Optional[str] = None

    @field_validator('idea', 'target_market', 'location', mode='before')
    @classmethod
    def sanitize_inputs(cls, v):
        if isinstance(v, str):
            sanitized = sanitize_text(v)
            return sanitized if sanitized else v.strip()
        return v

class CompetitorItem(BaseModel):
    name: str
    description: str
    strengths: List[str]
    weaknesses: List[str]
    verification_status: str
    source_tag: str
    source_url: Optional[str] = None
    dataset_match: bool = False

class SuggestionItem(BaseModel):
    title: str
    description: str
    estimated_cost: str
    timeline: str
    priority: str
    source_url: Optional[str] = None
    retrieval_date: Optional[str] = None

class RiskItem(BaseModel):
    title: str
    severity: str
    mitigation: str
    risk_origin: str
    source_url: Optional[str] = None
    retrieval_date: Optional[str] = None

class OutlineModel(BaseModel):
    problem: str
    solution: str
    target_market: str
    revenue_model: str
    key_activities: List[str]

class USPModel(BaseModel):
    statement: str
    tags: List[str]

class SourceItemModel(BaseModel):
    title: str
    url: str

class NameSuggestionItem(BaseModel):
    name: str
    rationale: str
    tagline: str

class IdeaAnalysisResponse(BaseModel):
    name: str
    tagline: str
    logo_url: str
    detected_sector: str
    target_location: str
    feasibility_score: float
    plain_english_summary: str
    name_suggestions: List[NameSuggestionItem] = Field(default_factory=list)
    usp: USPModel
    outline: OutlineModel
    competitors: List[CompetitorItem]
    metrics: Dict[str, Any]
    suggestions: List[SuggestionItem]
    risks: List[RiskItem]
    sources: List[SourceItemModel] = Field(default_factory=list)
    retrieval_date: Optional[str] = None
    live_research_status: Optional[str] = None
    retrieved_precedents: List[dict]
    dataset_grounding_summary: Dict[str, Any]
    consistency_passed: bool

def build_vector_logo(name: str, brand_color: str = "#10b981") -> str:
    words = name.strip().split()
    initials = "".join([w[0] for w in words[:2]]).upper() if words else "SO"
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="100%" height="100%">
  <defs><linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#0b1120"/><stop offset="100%" stop-color="#020617"/></linearGradient></defs>
  <rect width="120" height="120" rx="28" fill="url(#bg)"/>
  <rect x="2" y="2" width="116" height="116" rx="26" fill="none" stroke="{brand_color}" stroke-opacity="0.4" stroke-width="2"/>
  <text x="60" y="69" font-family="-apple-system, sans-serif" font-size="36" font-weight="900" fill="#ffffff" text-anchor="middle">{initials}</text>
</svg>"""
    return f"data:image/svg+xml;utf8,{urllib.parse.quote(svg)}"

def clean_json_response(text: str) -> dict:
    text = text.strip()
    match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, re.DOTALL)
    if match:
        text = match.group(1)
    else:
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1:
            text = text[start:end + 1]
    
    parsed = json.loads(text)
    for key in ["assumptions", "usp", "outline", "competitors", "risks"]:
        if key in parsed and isinstance(parsed[key], str):
            try:
                parsed[key] = json.loads(parsed[key])
            except Exception:
                pass
    return parsed

async def verify_competitor_entity(comp: Any, location: str, verified_web_urls: Optional[Set[str]] = None) -> Optional[CompetitorItem]:
    if not isinstance(comp, dict):
        return None
    raw_name = html.unescape(str(comp.get("name", "")).strip())
    if not raw_name or len(raw_name) < 2:
        return None

    matched_anchor = next(
        (r for r in PRELOADED_KB if r.get("name", "").lower() == raw_name.lower() and r.get("provenance") == "verified"),
        None
    )

    if matched_anchor:
        status_label = matched_anchor.get("status", "Operating")
        return CompetitorItem(
            name=html.unescape(matched_anchor["name"]),
            description=f"Verified Record: Active player in this regional market (Status: {status_label}).",
            strengths=[f"Established market presence ({status_label})"],
            weaknesses=["High operational overhead"],
            verification_status="Verified",
            source_tag="Verified Dataset Precedent",
            source_url="internal://dataset/startup_knowledge_base",
            dataset_match=True
        )

    is_indirect = any(w in raw_name.lower() for w in ["manual", "paper", "informal", "unbranded", "dhaba", "pen", "notebook", "do nothing", "whatsapp"])
    if is_indirect:
        return CompetitorItem(
            name=raw_name,
            description="Informal alternative: People using manual methods or offline habits instead of an app.",
            strengths=["Zero software adoption barrier", "Habitual comfort"],
            weaknesses=["Prone to mistakes", "Cannot scale easily"],
            verification_status="Do-Nothing Habit",
            source_tag="Behavioral Grounding",
            source_url=None,
            dataset_match=False
        )

    raw_url = comp.get("source_url") or comp.get("url") or comp.get("evidence_url")
    is_url_in_web_results = bool(
        raw_url and verified_web_urls and any(
            raw_url.rstrip("/").lower() == u.rstrip("/").lower() 
            or (raw_url.lower() in u.lower() or u.lower() in raw_url.lower())
            for u in verified_web_urls
        )
    )

    if raw_url and str(raw_url).startswith("http") and "." in str(raw_url) and is_url_in_web_results:
        return CompetitorItem(
            name=raw_name,
            description=html.unescape(str(comp.get("description", comp.get("what_they_do", "Active competitor operating in the region.")))),
            strengths=[html.unescape(str(s)) for s in comp.get("strengths", ["Active verified presence in market"])],
            weaknesses=[html.unescape(str(w)) for w in comp.get("weaknesses", ["Operational scope"])],
            verification_status="Verified",
            source_tag="Verified Web Presence",
            source_url=raw_url,
            dataset_match=False
        )

    return CompetitorItem(
        name=raw_name,
        description=html.unescape(str(comp.get("description", comp.get("what_they_do", "Unverified contender: Might exist locally or be an informal operator.")))),
        strengths=[],
        weaknesses=[],
        verification_status="Unverified",
        source_tag="Unverified Candidate",
        source_url=raw_url if (raw_url and str(raw_url).startswith("http")) else None,
        dataset_match=False
    )

async def call_llm_gateway(prompt: str) -> Optional[dict]:
    if settings.GROQ_API_KEY:
        models = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b", "allam-2-7b"]
        headers = {"Authorization": f"Bearer {settings.GROQ_API_KEY.strip()}", "Content-Type": "application/json"}
        for m in models:
            payload = {
                "model": m,
                "messages": [
                    {"role": "system", "content": "You are a pragmatic, clear startup mentor who explains things simply without confusing corporate buzzwords. Output valid JSON."},
                    {"role": "user", "content": f"{prompt}\nOutput valid JSON."}
                ],
                "temperature": 0.0,
                "response_format": {"type": "json_object"}
            }
            try:
                async with httpx.AsyncClient(timeout=14.0) as client:
                    resp = await client.post("https://api.groq.com/openai/v1/chat/completions", headers=headers, json=payload)
                    if resp.status_code == 200:
                        return clean_json_response(resp.json()["choices"][0]["message"]["content"])
            except Exception:
                continue

    if settings.GEMINI_API_KEY:
        for m in ["gemini-3.8-flash", "gemini-flash-latest"]:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent?key={settings.GEMINI_API_KEY.strip()}"
            payload = {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"temperature": 0.0, "maxOutputTokens": 2048, "responseMimeType": "application/json"}
            }
            try:
                async with httpx.AsyncClient(timeout=14.0) as client:
                    resp = await client.post(url, json=payload)
                    if resp.status_code == 200:
                        raw = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                        return clean_json_response(raw)
            except Exception:
                continue
    return None

def build_universal_prompt(req: IdeaAnalysisRequest, fail_themes: List[str]) -> str:
    return f"""You are a friendly, realistic startup advisor helping a founder prepare a presentation for anyone (including non-technical people and everyday investors).
Explain everything in simple, everyday conversational English that anyone can understand immediately without needing a business or technical degree. Avoid complex jargon.

FOUNDER INPUTS:
- Pitch: "{req.idea}"
- Target Location: "{req.location or 'Pakistan'}"
- Target Customers: "{req.target_market or 'Local buyers'}"
- Budget: "{req.budget_range or 'Bootstrapped'}"

REAL PEER CHALLENGES OBSERVED IN THIS SECTOR:
{', '.join(fail_themes) if fail_themes else 'Running out of initial cash, finding enough repeat customers, and keeping delivery or ingredient costs under control'}

RULES:
1. Suggest ONE primary attractive, memorable business name.
2. Provide a list of 3 to 5 creative, brandable, culturally resonant startup name suggestions ("name_suggestions") tailored specifically to the user's idea, sector, and target Pakistani city. Each suggestion should include "name", "rationale", and "tagline".
3. Provide a simple 1-sentence tagline for the primary name.
4. Write a 2-to-3 sentence "plain_english_summary" that tells the founder plainly: Is this a good idea? What makes it attractive? And what is the biggest trap to avoid?
5. Propose 3 real competitors or everyday alternatives (e.g., local home cooks, office canteens, dhabas).
6. Outline 3 real risks explained in plain everyday English with practical tips to avoid them.

Return valid JSON adhering strictly to this format:
{{
  "name": "Catchy Business Name",
  "tagline": "A clear, compelling one-line pitch",
  "name_suggestions": [
    {{
      "name": "PakFlow Logistics",
      "rationale": "Resonates with local supply chain roots in Lahore and conveys frictionless transport.",
      "tagline": "Moving Pakistan Forward"
    }},
    {{
      "name": "Ravi Freight",
      "rationale": "Evokes local geography and trusted regional industrial hauling.",
      "tagline": "Reliable Freight on Every Corridor"
    }},
    {{
      "name": "Buraq Delivery",
      "rationale": "Cultural resonance indicating speed and agility in urban deliveries.",
      "tagline": "Swift Logistics for Modern Retail"
    }}
  ],
  "brand_color": "#10b981",
  "detected_sector": "Sector",
  "plain_english_summary": "In simple terms: this idea solves a genuine everyday problem, but success depends on keeping customer acquisition costs low.",
  "usp": {{
    "statement": "Simple explanation of what makes this different",
    "tags": ["Tag1", "Tag2"]
  }},
  "outline": {{
    "problem": "Simple explanation of the problem",
    "solution": "Simple explanation of the solution",
    "target_market": "Who will buy this",
    "revenue_model": "How it makes money",
    "key_activities": ["Key task 1", "Key task 2"]
  }},
  "competitors": [
    {{
      "name": "Competitor or Habit Name",
      "description": "Short explanation in plain words",
      "strengths": ["Clear strength"],
      "weaknesses": ["Clear weakness"],
      "source_url": "https://example.com or null"
    }}
  ],
  "assumptions": {{
    "unit_price_usd": 15.0,
    "starting_customers": 25,
    "monthly_growth_rate": 0.12,
    "monthly_churn_rate": 0.05,
    "variable_cost_fraction": 0.35,
    "cac_usd": 6.0,
    "monthly_fixed_costs_usd": 600.0,
    "target_population": 120000,
    "serviceable_fraction": 0.04,
    "achievable_share": 0.05
  }},
  "risks": [
    {{
      "title": "Clear Risk Name",
      "severity": "Medium",
      "mitigation": "Common sense practical step to prevent this",
      "risk_origin": "Business Model Vulnerability"
    }}
  ]
}}"""

@router.post("/analyze", response_model=IdeaAnalysisResponse)
@router.post("/report", response_model=IdeaAnalysisResponse)
async def analyze_startup_idea(req: IdeaAnalysisRequest):
    user_pitch = req.idea.strip()
    target_loc = req.location or "Pakistan"
    is_pk = "pak" in target_loc.lower()
    target_industry_name = req.industry.value if req.industry else "Technology"

    # Step 1: Dataset RAG Precedent Retrieval
    rag_req = StartupQueryRequest(
        pitch=user_pitch,
        detected_industry=target_industry_name,
        country=target_loc,
        match_count=3
    )
    rag_data = await asyncio.to_thread(get_similar_startups, rag_req)
    evidence = rag_data["dataset_evidence"]
    fail_themes = evidence.get("common_failure_themes", [])
    verified_peers_count = evidence.get("verified_peers_count", 0)
    total_peers_count = evidence.get("total_same_industry_peers", 0)

    # Step 2: External Research Agent (Runs after dataset retrieval, before final report)
    research_result = await run_external_research_agent(
        idea=user_pitch,
        industry=target_industry_name,
        location=target_loc,
        use_live_research=bool(req.use_live_research),
        verified_peers_count=verified_peers_count,
        total_same_industry_peers=total_peers_count
    )

    verified_web_urls: Set[str] = {s.url.strip() for s in research_result.sources if s.url}

    # Step 3: Synthesis Prompt & LLM Gateway
    prompt = build_universal_prompt(req, fail_themes)
    parsed = await call_llm_gateway(prompt)

    if not parsed:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI engine busy. Please wait 5 seconds and try again."
        )

    assumptions = parsed.get("assumptions", {})
    if not isinstance(assumptions, dict):
        assumptions = {}

    budget_usd = parse_user_budget_usd(req.budget_range or "", target_loc)
    # Hard rule: Financial metrics and survival rates strictly come from dataset + formulas, never web results
    metrics = run_deterministic_financial_engine(assumptions, budget_usd, evidence, is_pk)

    # Step 4: Competitor Verification & Assembly
    raw_competitors = parsed.get("competitors", [])
    if not isinstance(raw_competitors, list):
        raw_competitors = []

    # Merge competitors found by research agent
    for rc in research_result.competitors:
        raw_competitors.append({
            "name": rc.name,
            "description": rc.what_they_do,
            "source_url": rc.evidence_url or rc.url,
            "strengths": ["Verified market player in target region"],
            "weaknesses": ["Incumbent operational overhead"]
        })

    verified_competitors: List[CompetitorItem] = []
    seen_comp_names: Set[str] = set()

    for raw_c in raw_competitors:
        c_name = str(raw_c.get("name", "")).strip().lower()
        if not c_name or c_name in seen_comp_names:
            continue
        checked_comp = await verify_competitor_entity(raw_c, target_loc, verified_web_urls=verified_web_urls)
        if checked_comp:
            seen_comp_names.add(c_name)
            verified_competitors.append(checked_comp)
        if len(verified_competitors) >= 4:
            break

    # Always ensure a "do nothing / manual alternative" card is present
    has_do_nothing = any(c.verification_status == "Do-Nothing Habit" for c in verified_competitors)
    if not has_do_nothing:
        verified_competitors.append(CompetitorItem(
            name="Manual Habit / Do Nothing",
            description="Informal alternative: People relying on traditional spreadsheets, pen-and-paper notes, or unstructured messaging.",
            strengths=["Zero software adoption barrier", "Zero friction habitual comfort"],
            weaknesses=["Prone to errors and data loss", "Cannot scale with business growth"],
            verification_status="Do-Nothing Habit",
            source_tag="Behavioral Grounding",
            source_url=None,
            dataset_match=False
        ))

    # Step 5: Risks & Mitigations (Tagged with real origins)
    retrieval_date_str = research_result.retrieval_date
    risks_raw = parsed.get("risks", [])
    if not isinstance(risks_raw, list):
        risks_raw = []

    parsed_risks = [
        RiskItem(
            title=html.unescape(str(r.get("title", "Market Risk") if isinstance(r, dict) else "Market Risk")),
            severity=html.unescape(str(r.get("severity", "Medium") if isinstance(r, dict) else "Medium")),
            mitigation=html.unescape(str(r.get("mitigation", "Start with a small group of users before scaling.") if isinstance(r, dict) else "Start small.")),
            risk_origin=html.unescape(str(r.get("risk_origin", "Business Model Vulnerability") if isinstance(r, dict) else "Business Model Vulnerability")),
            source_url=None,
            retrieval_date=None
        )
        for r in risks_raw[:3]
    ]

    # Incorporate web research failure reasons with real origin
    for fr in research_result.failure_reasons_found:
        parsed_risks.append(RiskItem(
            title=html.unescape(str(fr.reason[:60])),
            severity="Medium",
            mitigation=f"Review live market dynamics documented by industry reports.",
            risk_origin=f"Web research ({fr.source_url})",
            source_url=fr.source_url,
            retrieval_date=retrieval_date_str
        ))
        if len(parsed_risks) >= 4:
            break

    # Step 6: Suggestions (May include market trends)
    raw_actions = calculate_top_sensitive_assumptions(assumptions, budget_usd)
    suggestions: List[SuggestionItem] = []
    for act in raw_actions:
        if isinstance(act, dict):
            suggestions.append(SuggestionItem(
                title=html.unescape(str(act.get("title", "Assumption"))),
                description=html.unescape(str(act.get("description", "Test this assumption."))),
                estimated_cost=html.unescape(str(act.get("estimated_cost", "$50"))),
                timeline=html.unescape(str(act.get("timeline", "3 Days"))),
                priority=html.unescape(str(act.get("priority", "P1"))),
                source_url=None,
                retrieval_date=None
            ))

    # Add trend insights as suggestion actions
    for mt in research_result.market_trends:
        suggestions.append(SuggestionItem(
            title=html.unescape(str(mt.point[:50])),
            description=f"Market trend observed via Web research ({mt.source_url}): {mt.point}",
            estimated_cost="$0 (Market discovery)",
            timeline="1 Week",
            priority="P2",
            source_url=mt.source_url,
            retrieval_date=retrieval_date_str
        ))
        if len(suggestions) >= 4:
            break

    brand_name = html.unescape(str(parsed.get("name", "Venture Concept")).strip())
    brand_color = str(parsed.get("brand_color", "#10b981")).strip()

    usp_data = parsed.get("usp", {}) if isinstance(parsed.get("usp"), dict) else {}
    outline_data = parsed.get("outline", {}) if isinstance(parsed.get("outline"), dict) else {}

    plain_summary = html.unescape(str(parsed.get("plain_english_summary", "")))
    if not plain_summary:
        plain_summary = (
            f"In simple terms: this business idea targets a real opportunity in {target_loc}. "
            f"Your main priority is keeping customer acquisition costs low to reach profitability within {metrics['breakeven_months']}."
        )

    # Step 7: Confidence Rating Calculation
    # Mark data-confidence badge as improved ONLY by verified sources, not by the count of raw search results
    verified_sources_count = len(research_result.sources)
    has_verified_competitors = any(c.verification_status == "Verified" for c in verified_competitors)

    if has_verified_competitors and verified_sources_count > 0:
        confidence_level_label = f"High ({verified_peers_count} Verified Peers + Verified Web Sources)"
        has_limited_evidence_flag = False
    elif not evidence.get("has_limited_dataset_evidence"):
        confidence_level_label = evidence["confidence_rating"]
        has_limited_evidence_flag = False
    else:
        confidence_level_label = evidence["confidence_rating"]
        has_limited_evidence_flag = True

    response_sources = [
        SourceItemModel(title=s.title, url=s.url)
        for s in research_result.sources
    ]

    # Parse dynamic name suggestions from LLM or fallback algorithm
    raw_name_suggs = parsed.get("name_suggestions", [])
    name_suggestions_list: List[NameSuggestionItem] = []
    if isinstance(raw_name_suggs, list):
        for ns in raw_name_suggs:
            if isinstance(ns, dict) and ns.get("name"):
                name_suggestions_list.append(NameSuggestionItem(
                    name=html.unescape(str(ns.get("name"))),
                    rationale=html.unescape(str(ns.get("rationale", "Culturally resonant local brand concept."))),
                    tagline=html.unescape(str(ns.get("tagline", "Empowering local commerce.")))
                ))

    # Fallback name suggestions if LLM returned none
    if not name_suggestions_list:
        city_prefix = target_loc.split(",")[0].strip()
        name_suggestions_list = [
            NameSuggestionItem(
                name=f"Pak{target_industry_name.split()[0]}",
                rationale=f"Direct national brand identity targeting Pakistan's expanding {target_industry_name} market.",
                tagline=f"Empowering {target_loc} with Next-Gen Solutions"
            ),
            NameSuggestionItem(
                name=f"{city_prefix} Swift",
                rationale=f"Localized city-first branding building immediate geographic trust with {city_prefix} customers.",
                tagline="Fast, Reliable, and Built for You"
            ),
            NameSuggestionItem(
                name=f"Indus {brand_name.split()[0]}",
                rationale="Heritage-inspired name conveying regional endurance and scalable operations.",
                tagline="Bridging Quality and Everyday Convenience"
            )
        ]

    return IdeaAnalysisResponse(
        name=brand_name,
        tagline=html.unescape(str(parsed.get("tagline", "Venture concept evaluation."))),
        logo_url=build_vector_logo(brand_name, brand_color),
        detected_sector=html.unescape(str(parsed.get("detected_sector", target_industry_name))),
        target_location=target_loc,
        feasibility_score=metrics["feasibility_score"],
        plain_english_summary=plain_summary,
        name_suggestions=name_suggestions_list,
        usp=USPModel(
            statement=html.unescape(str(usp_data.get("statement", "Unique offering delivering clear value."))),
            tags=[html.unescape(str(t)) for t in usp_data.get("tags", ["Direct Value", "Customer Fit"])] if isinstance(usp_data.get("tags"), list) else ["Direct Value"]
        ),
        outline=OutlineModel(
            problem=html.unescape(str(outline_data.get("problem", "Clear everyday friction."))),
            solution=html.unescape(str(outline_data.get("solution", "Direct, practical solution."))),
            target_market=html.unescape(str(req.target_market or outline_data.get("target_market", "Target customers"))),
            revenue_model=html.unescape(str(outline_data.get("revenue_model", "Direct fee or service price"))),
            key_activities=[html.unescape(str(k)) for k in outline_data.get("key_activities", ["Operations", "Customer Support"])] if isinstance(outline_data.get("key_activities"), list) else ["Operations", "Customer Support"]
        ),
        competitors=verified_competitors,
        metrics=metrics,
        suggestions=suggestions,
        risks=parsed_risks,
        sources=response_sources,
        retrieval_date=retrieval_date_str if response_sources else None,
        live_research_status=research_result.status_message,
        retrieved_precedents=rag_data["matches"],
        dataset_grounding_summary={
            "total_rows_scanned": rag_data["total_database_rows"],
            "same_industry_peers": evidence["total_same_industry_peers"],
            "verified_peers_count": evidence["verified_peers_count"],
            "unverified_peers_count": evidence["unverified_peers_count"],
            "peer_survival_rate": f"{int(evidence['industry_success_rate'] * 100)}%",
            "confidence_level": confidence_level_label,
            "has_limited_evidence": has_limited_evidence_flag,
            "unverified_notice": evidence["unverified_notice"] if has_limited_evidence_flag else None
        },
        consistency_passed=True
    )

@router.post("/share")
def set_public_share(req: ShareToggleRequest):
    """Sets a report to public or private and returns the shareable ID."""
    if not req.is_public:
        return {"is_public": False, "share_id": None, "message": "Report set to private"}
    
    report_dict = req.report_data or {}
    report_name = str(report_dict.get("name", "startup")).strip().lower()
    # Generate clean, stable slug ID
    slug_base = re.sub(r'[^a-z0-9]+', '-', report_name).strip('-')
    share_id = f"{slug_base[:24]}-{uuid.uuid4().hex[:6]}" if slug_base else f"report-{uuid.uuid4().hex[:8]}"
    
    SHARED_PUBLIC_REPORTS[share_id] = {
        "share_id": share_id,
        "is_public": True,
        "report": report_dict,
        "created_at": str(asyncio.get_event_loop().time())
    }
    return {
        "is_public": True,
        "share_id": share_id,
        "message": "Report is now public. Anyone with the link can view it."
    }

@router.get("/share/{share_id}")
def get_public_shared_report(share_id: str):
    """Fetches a public shared report by ID without requiring authentication."""
    item = SHARED_PUBLIC_REPORTS.get(share_id)
    if not item or not item.get("is_public"):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Public report not found or sharing has been disabled by the creator."
        )
    return item["report"]
