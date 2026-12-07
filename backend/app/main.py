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
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    print(f"[Unhandled Server Exception]: {exc}")
    return JSONResponse(
        status_code=500,
        content={"detail": "Something went wrong on our side. Please try again."},
        headers={"Access-Control-Allow-Origin": origin} if (origin := request.headers.get("origin")) in ALLOWED_ORIGINS else {}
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