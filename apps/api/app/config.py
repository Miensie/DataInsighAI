from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: str = "development"
    database_url: str = "sqlite:///./datainsight.db"
    secret_key: str = "dev-insecure-change-me"
    access_token_minutes: int = 15
    refresh_token_days: int = 7
    cookie_secure: bool = False
    allowed_origins: str = "http://localhost:3000"
    storage_backend: str = "local"  # local | s3
    storage_dir: str = "./storage"
    s3_bucket: str = ""
    s3_endpoint_url: str = ""
    max_rows: int = 1_000_000
    refresh_cookie_path: str = "/auth"  # "/api/auth" derrière le proxy Next.js
    novakou_starter_link_id: str = ""
    novakou_starter_link_slug: str = ""
    novakou_starter_webhook_secret: str = ""
    novakou_professional_link_id: str = ""
    novakou_professional_link_slug: str = ""
    novakou_professional_webhook_secret: str = ""
    novakou_business_link_id: str = ""
    novakou_business_link_slug: str = ""
    novakou_business_webhook_secret: str = ""

    def validate_for_runtime(self) -> None:
        if self.env == "production":
            if self.secret_key.startswith("dev-") or len(self.secret_key) < 32:
                raise RuntimeError("SECRET_KEY invalide en production (>= 32 caractères, non par défaut).")
            if not self.cookie_secure:
                raise RuntimeError("COOKIE_SECURE doit être true en production.")


@lru_cache
def get_settings() -> Settings:
    return Settings()
