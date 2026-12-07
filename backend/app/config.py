# backend/app/config.py
import os
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Optional, Dict

_BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Settings(BaseSettings):
    # backend/.env is found regardless of the directory the server is started from
    model_config = SettingsConfigDict(env_file=[".env", "backend/.env", os.path.join(_BACKEND_DIR, ".env")], extra="ignore")

    SUPABASE_URL: str = ""
    SUPABASE_KEY: Optional[str] = None
    SUPABASE_ANON_KEY: Optional[str] = None
    SUPABASE_SERVICE_ROLE_KEY: Optional[str] = None
    GROQ_API_KEY: Optional[str] = None
    GEMINI_API_KEY: Optional[str] = None

    # External research agent
    TAVILY_API_KEY: Optional[str] = None
    RESEARCH_MAX_STEPS: int = 4
    RESEARCH_MAX_TOOL_CALLS: int = 6
    RESEARCH_TOOL_TIMEOUT_SECONDS: float = 8.0
    RESEARCH_TOTAL_BUDGET_SECONDS: float = 20.0
    RESEARCH_MIN_VERIFIED_PEERS: int = 10
    RESEARCH_FETCH_PAGE_MAX_CHARS: int = 2500
    RESEARCH_TRIGGER_MIN_COVERAGE_RATIO: float = 0.05

    # Deterministic metric weights & thresholds
    METRIC_WEIGHTS: Dict[str, float] = {
        "demand": 0.25,
        "affordability": 0.20,
        "competition": 0.15,
        "execution": 0.20,
        "capital_alignment": 0.20,
    }

    SEED_READINESS_WEIGHTS: Dict[str, float] = {
        "execution": 0.40,
        "demand": 0.35,
        "capital_alignment": 0.25,
    }

    INVESTABILITY_WEIGHTS: Dict[str, float] = {
        "market_size_factor": 0.35,
        "demand": 0.30,
        "competition": 0.20,
        "affordability": 0.15,
    }

settings = Settings()

if not settings.SUPABASE_KEY:
    settings.SUPABASE_KEY = (
        settings.SUPABASE_ANON_KEY
        or settings.SUPABASE_SERVICE_ROLE_KEY
        or os.getenv("SUPABASE_KEY", "")
        or os.getenv("SUPABASE_ANON_KEY", "")
    )

# Direct supabase client export
try:
    from supabase import create_client, Client
    if settings.SUPABASE_URL and settings.SUPABASE_KEY:
        supabase = create_client(settings.SUPABASE_URL, settings.SUPABASE_KEY)
    else:
        supabase = None
except Exception:
    supabase = None
