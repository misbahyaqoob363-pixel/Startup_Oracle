# backend/app/main.py
import os
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.routes import predict, rag, simulate, portal, auth

app = FastAPI(
    title="Startup Oracle Core Engine",
    description="AI-Powered Business Validation & Decision Support Platform",
    version="2.0.0"
)

# Explicit origins prevent browser CORS blocks
_default_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3001",
]
# Add deployed frontends with CORS_ORIGINS="https://app.example.com,https://staging.example.com"
_extra_origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]
ALLOWED_ORIGINS = _default_origins + _extra_origins

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    print(f"[Unhandled Server Exception]: {exc}")
    origin = request.headers.get("origin")
    allow_origin = origin if (origin in ALLOWED_ORIGINS or (origin and origin.endswith(".vercel.app"))) else None
    return JSONResponse(
        status_code=500,
        content={"detail": "Something went wrong on our side. Please try again."},
        headers={"Access-Control-Allow-Origin": allow_origin} if allow_origin else {}
    )

app.include_router(predict.router)
app.include_router(rag.router)
app.include_router(simulate.router)
app.include_router(portal.router)
app.include_router(auth.router)

@app.get("/")
def read_root():
    from app.config import settings, supabase
    return {
        "status": "healthy",
        "service": "Startup Oracle Engine",
        "version": "2.1.0",
        "capabilities": {
            "llm": bool(settings.GROQ_API_KEY or settings.GEMINI_API_KEY),
            "live_research": bool(settings.TAVILY_API_KEY),
            "supabase": supabase is not None,
        },
    }


@app.get("/health")
def health():
    """Live status for each part of the system (used by the /walkthrough architecture diagram)."""
    import time
    from app import network, store
    from app.config import settings, supabase

    started = time.perf_counter()
    try:
        store.ping()
        db = {"status": "ok"}
    except Exception:
        db = {"status": "down"}
    db["latency_ms"] = round((time.perf_counter() - started) * 1000, 2)
    db["engine"] = "sqlite"

    providers = [name for name, key in (("groq", settings.GROQ_API_KEY), ("gemini", settings.GEMINI_API_KEY)) if key]
    provider = providers[0] if providers else None
    checks = {
        "api": {"status": "ok"},
        "database": db,
        "llm": {"status": "ok" if provider else "not_configured", "provider": provider,
                "providers": providers, "fallback": "offline sector playbooks"},
        "live_research": {"status": "ok" if settings.TAVILY_API_KEY else "not_configured", "provider": "tavily"},
        "supabase": {"status": "ok" if supabase is not None else "not_configured"},
        "network": {"status": "ok", "simulated_investors": len(network.SYNTHETIC_INVESTORS),
                    "simulated_talent": len(network.SYNTHETIC_TALENT)},
    }
    return {"status": "ok" if db["status"] == "ok" else "degraded", "version": "2.1.0", "checks": checks}
