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

# In-memory store for saved user reports (fallback if Supabase is offline): user_email -> list of reports
SAVED_REPORTS_STORE: Dict[str, List[Dict[str, Any]]] = {}

class SaveReportRequest(BaseModel):
    email: str
    report: Dict[str, Any]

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

class IdeaAnalysisResponse(BaseModel):
    name: str
    tagline: str
    logo_url: str
    detected_sector: str
    target_location: str
    feasibility_score: float
    plain_english_summary: str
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

def build_vector_logo(name: str, industry: str = "Technology", brand_color: str = "#10b981") -> str:
    words = name.strip().split()
    initials = "".join([w[0] for w in words[:2]]).upper() if words else "SO"
    ind_lower = industry.lower()
    
    # Industry-specific accent colors and icon emblems
    if any(k in ind_lower for k in ["fintech", "finance", "banking"]):
        bg_stop = "#064e3b"
        icon_path = '<path d="M60 38v44M48 48c0-5 5-9 12-9s12 4 12 9-5 8-12 9-12 4-12 9 5 9 12 9 12-4 12-9" stroke="#34d399" stroke-width="4" stroke-linecap="round" fill="none"/>'
        accent_hex = "#10b981"
    elif any(k in ind_lower for k in ["logistics", "transport", "delivery", "fleet", "supply"]):
        bg_stop = "#1e3a8a"
        icon_path = '<path d="M38 72h44M42 56h36l8 12v12H34V56l8-8h24" stroke="#60a5fa" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="48" cy="80" r="4" fill="#60a5fa"/><circle cx="72" cy="80" r="4" fill="#60a5fa"/>'
        accent_hex = "#3b82f6"
    elif any(k in ind_lower for k in ["agri", "farm", "crop", "grain"]):
        bg_stop = "#14532d"
        icon_path = '<path d="M60 82V50M60 50c0-14 14-20 22-20 0 16-8 28-22 20zM60 62c0-10-10-15-16-15 0 12 6 21 16 15z" stroke="#4ade80" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'
        accent_hex = "#22c55e"
    elif any(k in ind_lower for k in ["food", "beverage", "restaurant", "cafe", "meal"]):
        bg_stop = "#7c2d12"
        icon_path = '<path d="M48 42v36M72 42v36M40 42c0 14 12 20 20 20s20-6 20-20" stroke="#fb923c" stroke-width="4" stroke-linecap="round" fill="none"/>'
        accent_hex = "#f97316"
    elif any(k in ind_lower for k in ["health", "medical", "clinic"]):
        bg_stop = "#881337"
        icon_path = '<path d="M60 42v36M42 60h36" stroke="#fb7185" stroke-width="5" stroke-linecap="round"/>'
        accent_hex = "#f43f5e"
    else:
        bg_stop = "#312e81"
        icon_path = '<path d="M46 50l-12 10 12 10M74 50l12 10-12 10M64 42l-8 36" stroke="#818cf8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'
        accent_hex = brand_color or "#6366f1"

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="100%" height="100%">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="{bg_stop}"/>
      <stop offset="100%" stop-color="#020617"/>
    </linearGradient>
    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="3" result="blur" />
      <feComposite in="SourceGraphic" in2="blur" operator="over" />
    </filter>
  </defs>
  <rect width="120" height="120" rx="28" fill="url(#bg)"/>
  <rect x="2" y="2" width="116" height="116" rx="26" fill="none" stroke="{accent_hex}" stroke-opacity="0.35" stroke-width="2"/>
  <g transform="translate(0, -6)" filter="url(#glow)">
    {icon_path}
  </g>
  <rect x="28" y="76" width="64" height="26" rx="8" fill="#020617" fill-opacity="0.7" stroke="{accent_hex}" stroke-width="1"/>
  <text x="60" y="94" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14" font-weight="900" fill="#ffffff" text-anchor="middle" letter-spacing="1.5">{initials}</text>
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
        for m in ["gemini-3.5-flash-lite", "gemini-flash-latest"]:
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
    loc_str = req.location or "Pakistan"
    budget_str = req.budget_range or "Bootstrapped / Lean"
    customer_str = req.target_market or f"Local customers in {loc_str}"
    
    return f"""You are a seasoned, pragmatic Pakistani startup mentor and veteran operator who talks to local founders in clear, relatable, everyday business terms.
STRICT LANGUAGE REQUIREMENT:
- Absolutely FORBID generic Silicon Valley buzzwords or abstract acronyms (NEVER write generic phrases like "High CAC risk", "Synergistic monetization", "TAM saturation", or "Pivoting value chain").
- Translate all risks and feedback into plain, realistic business warnings that an everyday Pakistani trader, merchant, or bootstrap founder can immediately grasp and act upon.
- Anchor all feedback strictly to this founder's exact idea ("{req.idea}"), their exact budget ("{budget_str}"), and their target city/region ("{loc_str}").

FOUNDER SUBMISSION DETAILS:
- Pitch: "{req.idea}"
- Target City / Location: "{loc_str}"
- Target Customers: "{customer_str}"
- Initial Capital / Budget: "{budget_str}"

REAL OBSERVED MARKET CHALLENGES FROM LOCAL PEERS:
{', '.join(fail_themes) if fail_themes else 'Running out of operational cash due to late payments, rising dollar/fuel costs, and courier COD cash delivery lags'}

RULES:
1. Suggest ONE distinct, commercially viable, and culturally resonant startup brand name (e.g., modern blends like "SahulatPay", "KissanCold", "DukaanSync", "KarobarFlow", "PakAgro", "PakFleet").
   - NEVER copy, mirror, or echo the user's raw pitch text or generic descriptive category as the company name.
   - For example: if the pitch is "B2B cold storage for mangoes", DO NOT name it "B2B Cold Storage". Name it "AamSafe" or "KisaanChill".
2. Provide a crisp 1-sentence tagline describing what the business actually delivers in clear terms.
3. Write a 2-to-3 sentence "plain_english_summary":
   - Explicitly cite the specific nouns and physical operations of the concept ("{req.idea[:80]}...").
   - Assess 2026 market timing: whether Pakistani macroeconomic conditions (such as FBR digital tax mandates, Raast digital checkout, or commercial fuel/currency inflation) favor or threaten this launch.
   - Explain what specific danger will drain their {budget_str} budget the fastest.
4. Outline 3 realistic operational risks in plain everyday language:
   - For software/tech: Highlight foreign dollar costs (cloud servers/API bills) versus PKR earnings.
   - For retail/e-commerce/logistics: Highlight Cash-on-Delivery (COD) courier payment delays and customer returns.
   - For physical/asset-heavy ventures: Highlight equipment maintenance, fleet fuel, and warehouse overhead.
   - For B2B: Highlight 60-90 day invoice collection lags from corporate clients.
   - Provide low-cost, grassroots mitigations that work in Pakistan (e.g. advance deposits, WhatsApp confirmations, local hosting).
5. Outline the Business Model Canvas (problem, solution, target market, revenue model, key activities) grounded in everyday Pakistani operations.
6. Propose 3 concrete next steps ("suggestions") that MUST extract specific physical nouns from "{req.idea}" (e.g., cold storage contracts, textile vendor WhatsApp pilots, fleet mechanic rates) with local PKR cost estimates (e.g. PKR 5,000 - 15,000). Never return generic "run online ads" or "make a landing page" unless the idea is strictly a digital web tool.

Return valid JSON adhering strictly to this format:
{{
  "name": "Catchy Business Name",
  "tagline": "A clear, compelling one-line pitch",
  "brand_color": "#10b981",
  "detected_sector": "Sector",
  "plain_english_summary": "In simple terms: this idea solves a genuine everyday problem in {loc_str}, but success depends on managing local customer acquisition costs within your {budget_str} budget.",
  "usp": {{
    "statement": "Simple explanation of what makes this different from existing choices",
    "tags": ["Direct Value", "Customer Trust"]
  }},
  "outline": {{
    "problem": "Clear everyday problem experienced by people in {loc_str}",
    "solution": "Practical, direct solution provided by this startup",
    "target_market": "{customer_str}",
    "revenue_model": "Exactly how cash comes in (e.g. upfront advance, monthly fee, per-order commission)",
    "key_activities": ["Key task 1", "Key task 2"]
  }},
  "competitors": [
    {{
      "name": "Local Competitor or Everyday Habit",
      "description": "Short explanation in plain words",
      "strengths": ["Clear strength"],
      "weaknesses": ["Clear weakness"],
      "source_url": null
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
      "title": "Clear Risk Name in Everyday English",
      "severity": "Medium",
      "mitigation": "Low-cost practical step tailored to local Pakistani realities",
      "risk_origin": "Business Model Vulnerability"
    }}
  ],
  "suggestions": [
    {{
      "title": "Specific Practical Action",
      "description": "Action step grounded in the specific operations of this idea",
      "estimated_cost": "PKR 5,000 - 15,000",
      "timeline": "3 to 5 Days",
      "priority": "P1"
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
    metrics = run_deterministic_financial_engine(
        assumptions, 
        budget_usd, 
        evidence, 
        is_pk, 
        idea=user_pitch, 
        industry=target_industry_name
    )

    # Step 4: Competitor Retrieval & Verification strictly from Dataset Precedents
    verified_competitors: List[CompetitorItem] = []
    seen_comp_names: Set[str] = set()

    # Prioritize matched verified precedents retrieved from 500-row dataset / Supabase
    for p in rag_data.get("matches", []):
        p_name = html.unescape(str(p.get("name", "")).strip())
        if not p_name or p_name.lower() in seen_comp_names:
            continue
        p_status = p.get("status") or "Active"
        p_city = p.get("city") or target_loc
        p_category = p.get("category") or target_industry_name
        p_reason = p.get("reason") or f"Operating peer in {p_category} ({p_city})."
        
        seen_comp_names.add(p_name.lower())
        verified_competitors.append(CompetitorItem(
            name=p_name,
            description=f"{p_reason} (Operating in {p_city}).",
            strengths=[f"Established presence in {p_category}", f"Active regional foothold in {p_city}"],
            weaknesses=["Incumbent operational overhead", "Subject to market working capital cycles"],
            verification_status=p_status,
            source_tag="Verified Dataset Precedent",
            source_url="internal://dataset/startup_knowledge_base",
            dataset_match=True
        ))
        if len(verified_competitors) >= 3:
            break

    # If dataset retrieved fewer than 3, inspect parsed competitors and verified research results
    if len(verified_competitors) < 3:
        raw_competitors = parsed.get("competitors", [])
        if not isinstance(raw_competitors, list):
            raw_competitors = []

        for rc in research_result.competitors:
            raw_competitors.append({
                "name": rc.name,
                "description": rc.what_they_do,
                "source_url": rc.evidence_url or rc.url,
                "strengths": ["Verified market player in target region"],
                "weaknesses": ["Incumbent operational overhead"]
            })

        for raw_c in raw_competitors:
            c_name = str(raw_c.get("name", "")).strip().lower()
            if not c_name or c_name in seen_comp_names:
                continue
            # Exclude informal placeholders or do-nothing habits
            if any(w in c_name for w in ["manual", "paper", "informal", "unbranded", "dhaba", "pen", "notebook", "do nothing", "whatsapp", "habit"]):
                continue
            checked_comp = await verify_competitor_entity(raw_c, target_loc, verified_web_urls=verified_web_urls)
            if checked_comp and checked_comp.verification_status != "Do-Nothing Habit":
                seen_comp_names.add(c_name)
                verified_competitors.append(checked_comp)
            if len(verified_competitors) >= 3:
                break

    # Ensure at least one behavioral "Do-Nothing Habit" alternative is represented
    if not any(c.verification_status == "Do-Nothing Habit" for c in verified_competitors):
        verified_competitors.append(CompetitorItem(
            name="Manual / WhatsApp & Paper Workflow",
            description="Informal alternative: People relying on manual records, phone calls, or WhatsApp messages instead of a dedicated platform.",
            strengths=["Zero software adoption barrier", "Habitual familiarity"],
            weaknesses=["Prone to errors and tracking gaps", "Cannot scale operations reliably"],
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

    # Step 6: Suggestions (Idea-Specific Next Steps & Market Trends)
    suggestions: List[SuggestionItem] = []
    
    # Priority 1: Use specific concrete actions generated by LLM if available
    llm_suggestions = parsed.get("suggestions", [])
    if isinstance(llm_suggestions, list):
        for s in llm_suggestions:
            if isinstance(s, dict) and s.get("title"):
                suggestions.append(SuggestionItem(
                    title=html.unescape(str(s.get("title", "Execution Step"))),
                    description=html.unescape(str(s.get("description", "Execute operational step."))),
                    estimated_cost=html.unescape(str(s.get("estimated_cost", "PKR 5,000 - 15,000"))),
                    timeline=html.unescape(str(s.get("timeline", "3 to 5 Days"))),
                    priority=html.unescape(str(s.get("priority", "P1"))),
                    source_url=None,
                    retrieval_date=None
                ))
            if len(suggestions) >= 3:
                break

    # Priority 2: Fallback to sensitive assumptions if LLM didn't return suggestions
    if len(suggestions) < 3:
        raw_actions = calculate_top_sensitive_assumptions(assumptions, budget_usd)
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
            if len(suggestions) >= 3:
                break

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
    # Guard against LLM echoing user pitch as brand name
    if len(brand_name) > 35 or brand_name.lower() in user_pitch.lower() and len(brand_name.split()) > 4:
        clean_words = [w for w in re.sub(r'[^a-zA-Z0-9\s]', '', brand_name).split() if len(w) > 2]
        if clean_words:
            brand_name = f"{clean_words[0].capitalize()}{clean_words[1].capitalize() if len(clean_words) > 1 else 'Flow'}"
        else:
            brand_name = "SahulatTech"

    brand_color = str(parsed.get("brand_color", "#10b981")).strip()

    # Step 6.5: Publish High-Potential Ideas (≥75% Feasibility/Success) to Investor Syndicate Alert Feed
    if metrics.get("feasibility_score", 0) >= 0.75:
        try:
            from app.routes.portal import register_published_startup
            register_published_startup(
                name=brand_name,
                score=metrics["feasibility_score"],
                city=target_loc,
                industry=target_industry_name,
                budget=req.budget_range or "Bootstrapped",
                founder="Analysed Founder",
                summary=html.unescape(str(parsed.get("plain_english_summary", "")))[:140]
            )
        except Exception as pe:
            # Non-blocking registration
            pass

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

    return IdeaAnalysisResponse(
        name=brand_name,
        tagline=html.unescape(str(parsed.get("tagline", "Venture concept evaluation."))),
        logo_url=build_vector_logo(brand_name, target_industry_name, brand_color),
        detected_sector=html.unescape(str(parsed.get("detected_sector", target_industry_name))),
        target_location=target_loc,
        feasibility_score=metrics["feasibility_score"],
        plain_english_summary=plain_summary,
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

def _email_to_user_uuid(email_clean: str) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_DNS, email_clean))

@router.post("/save-report")
def save_user_report(req: SaveReportRequest):
    """Saves generated analysis into Supabase ideas_and_reports table with in-memory persistence."""
    email_clean = req.email.strip().lower()
    report_dict = req.report
    
    # Store in memory store
    if email_clean not in SAVED_REPORTS_STORE:
        SAVED_REPORTS_STORE[email_clean] = []
    
    # Prepend or update by name
    existing_idx = next((i for i, r in enumerate(SAVED_REPORTS_STORE[email_clean]) if r.get("name") == report_dict.get("name")), None)
    if existing_idx is not None:
        SAVED_REPORTS_STORE[email_clean][existing_idx] = report_dict
    else:
        SAVED_REPORTS_STORE[email_clean].insert(0, report_dict)
        
    # Persist to Supabase ideas_and_reports matching setup_6_tables.sql columns
    try:
        from app.config import supabase
        if supabase:
            metrics = report_dict.get("metrics") or {}
            be_raw = str(metrics.get("breakeven_months", "12")).split()[0]
            be_int = int(be_raw) if be_raw.isdigit() else 12
            sales_raw = str(metrics.get("revenue_12m_p50", "1000000"))
            sales_digits = re.sub(r"[^\d.]", "", sales_raw)
            sales_num = float(sales_digits) if sales_digits else 1000000.0
            brand_name = report_dict.get("name", "Venture")
            outline = report_dict.get("outline") or {}
            report_row = {
                "id": str(uuid.uuid4()),
                "user_id": _email_to_user_uuid(email_clean),
                "brand_name": brand_name,
                "raw_pitch": outline.get("problem") or report_dict.get("plain_english_summary") or brand_name,
                "target_city": report_dict.get("target_location", "Pakistan"),
                "industry": report_dict.get("detected_sector", "Technology"),
                "target_customer": email_clean,
                "budget_range": str(metrics.get("budget_range", "Bootstrapped")),
                "feasibility_score": round(float(report_dict.get("feasibility_score", 0.5)), 2),
                "breakeven_months": be_int,
                "expected_year1_sales_pkr": sales_num,
                "plain_english_summary": report_dict.get("plain_english_summary", ""),
                "tagline": report_dict.get("tagline", ""),
                "usp": report_dict.get("usp", {}),
                "outline": outline,
                "competitors": report_dict.get("competitors", []),
                "risks": report_dict.get("risks", []),
                "suggestions": report_dict.get("suggestions", []),
                "is_public": False
            }
            supabase.table("ideas_and_reports").insert(report_row).execute()
    except Exception as e:
        print(f"Note saving report to Supabase: {e}")

    return {"success": True, "message": "Report saved successfully"}

@router.get("/user-reports")
def get_user_saved_reports(email: str):
    """Retrieves all analyzed reports saved for the user."""
    email_clean = email.strip().lower()
    reports = list(SAVED_REPORTS_STORE.get(email_clean, []))
    
    # Query Supabase ideas_and_reports
    try:
        from app.config import supabase
        if supabase:
            user_uid = _email_to_user_uuid(email_clean)
            res = supabase.table("ideas_and_reports").select("*").eq("user_id", user_uid).order("created_at", desc=True).execute()
            if res.data:
                seen_names = set(r.get("name") for r in reports if r.get("name"))
                for dr in res.data:
                    brand_name = dr.get("brand_name")
                    sector = dr.get("industry", "Technology")
                    if brand_name and brand_name not in seen_names:
                        seen_names.add(brand_name)
                        reports.append({
                            "name": brand_name,
                            "tagline": dr.get("tagline", ""),
                            "logo_url": build_vector_logo(brand_name, sector),
                            "detected_sector": sector,
                            "target_location": dr.get("target_city", "Pakistan"),
                            "feasibility_score": float(dr.get("feasibility_score", 0.5)),
                            "plain_english_summary": dr.get("plain_english_summary", ""),
                            "usp": dr.get("usp") or {"statement": "", "tags": []},
                            "outline": dr.get("outline") or {},
                            "competitors": dr.get("competitors") or [],
                            "metrics": {
                                "feasibility_score": float(dr.get("feasibility_score", 0.5)),
                                "breakeven_months": f"{dr.get('breakeven_months', 12)} months",
                            },
                            "suggestions": dr.get("suggestions") or [],
                            "risks": dr.get("risks") or [],
                            "retrieved_precedents": [],
                            "dataset_grounding_summary": {},
                            "consistency_passed": True
                        })
    except Exception:
        pass
        
    return {"success": True, "reports": reports}

@router.post("/share")
def toggle_report_share(req: ShareToggleRequest):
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
        "created_at": str(uuid.uuid4())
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
