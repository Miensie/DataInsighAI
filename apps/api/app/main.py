from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .db import Base, engine
from .routers import admin, analyses, replay, shares, assistant, auth, billing, charts, datasets, ml_models, organization, projects, reports, team


@asynccontextmanager
async def lifespan(app: FastAPI):
    s = get_settings()
    s.validate_for_runtime()
    if s.env != "production":  # en production : migrations Alembic (`alembic upgrade head`)
        Base.metadata.create_all(engine)
    from .ai.providers import provider_status
    if not provider_status()["configured"]:  # message destiné à l'administrateur (journaux), jamais aux utilisateurs
        import logging
        logging.getLogger("datainsight").warning(
            "Assistant IA désactivé : définir AI_PROVIDER, AI_MODEL et la clé du fournisseur (ex. GEMINI_API_KEY).")
    yield


app = FastAPI(title="DataEasy API", version="0.1.0", lifespan=lifespan)
_s = get_settings()
app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in _s.allowed_origins.split(",") if o.strip()],
                   allow_credentials=True, allow_methods=["*"], allow_headers=["*"])


@app.middleware("http")
async def security_headers(request, call_next):
    resp = await call_next(request)
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("X-Frame-Options", "DENY")
    resp.headers.setdefault("Referrer-Policy", "same-origin")
    resp.headers.setdefault("Cache-Control", "no-store")
    return resp


@app.get("/health", tags=["meta"])
def health():
    return {"status": "ok"}


for r in (auth.router, projects.router, datasets.router, analyses.router, charts.router, billing.router, assistant.router, reports.router, organization.router, ml_models.router, team.router, admin.router, shares.router, replay.router):
    app.include_router(r)
