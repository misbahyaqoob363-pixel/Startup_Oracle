# backend/app/main.py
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
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    print(f"[Unhandled Server Exception]: {exc}")
    return JSONResponse(
        status_code=500,
        content={"detail": f"Internal Server Error: {str(exc)}"},
        headers={"Access-Control-Allow-Origin": request.headers.get("origin", "http://localhost:3000")}
    )

app.include_router(predict.router)
app.include_router(rag.router)
app.include_router(simulate.router)
app.include_router(portal.router)
app.include_router(auth.router)

@app.get("/")
def read_root():
    return {"status": "healthy", "service": "Startup Oracle Engine", "version": "2.0.0"}