from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.pool import NullPool

from .config import get_settings


def engine_options(url: str, transaction_pooler: bool = False) -> dict:
    """Options du moteur selon la base.
    Pooler en mode transaction (Supabase/PgBouncer, port 6543) : pas de requêtes préparées (psycopg 3 :
    prepare_threshold=None) et pas de pool côté application (NullPool), comme le recommandent Render et Supabase."""
    if url.startswith("sqlite"):
        return {"connect_args": {"check_same_thread": False}, "pool_pre_ping": True}
    if transaction_pooler or ":6543/" in url or url.endswith(":6543"):
        return {"connect_args": {"prepare_threshold": None}, "poolclass": NullPool}
    return {"pool_pre_ping": True}


_s = get_settings()
engine = create_engine(_s.database_url, **engine_options(_s.database_url, _s.db_transaction_pooler))
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
