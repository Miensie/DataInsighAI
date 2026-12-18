from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .db import Base, engine
from .routers import admin, analyses, replay, shares, assistant, auth, billing, charts, datasets, ml_models, organization, projects, reports, team
from datainsight_engine.i18n import T, TF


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
            T("Assistant IA désactivé : définir AI_PROVIDER, AI_MODEL et la clé du fournisseur (ex. GEMINI_API_KEY)."))
    yield


from .monitoring import init_monitoring  # noqa: E402

init_monitoring(get_settings().sentry_dsn, get_settings().env)  # avant la création de l'application
_prod = get_settings().env == "production"  # documentation de l'API masquée en ligne
app = FastAPI(title="DataEasy API", version="0.1.0", lifespan=lifespan,
              docs_url=None if _prod else "/docs", redoc_url=None if _prod else "/redoc",
              openapi_url=None if _prod else "/openapi.json")


class LangMiddleware:
    """Langue des textes renvoyés (messages, interprétations, rapports) : en-tête X-Lang envoyé par l'application."""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http":
            from datainsight_engine.i18n import set_lang
            headers = dict(scope.get("headers") or [])
            set_lang((headers.get(b"x-lang") or b"fr").decode("latin-1"))
        await self.app(scope, receive, send)


app.add_middleware(LangMiddleware)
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


@app.get("/public/config", tags=["meta"])
def public_config():
    """Réglages publics lus par le navigateur (le DSN Sentry du site est public par conception)."""
    return {"sentry_dsn": get_settings().sentry_dsn_web or None, "environment": get_settings().env}


for r in (auth.router, projects.router, datasets.router, analyses.router, charts.router, billing.router, assistant.router, reports.router, organization.router, ml_models.router, team.router, admin.router, shares.router, replay.router):
    app.include_router(r)
