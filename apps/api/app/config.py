from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: str = "development"
    database_url: str = "sqlite:///./datainsight.db"
    db_transaction_pooler: bool = False  # forcé à vrai si le port est 6543 (pooler Supabase en mode transaction)
    secret_key: str = "dev-insecure-change-me"
    access_token_minutes: int = 15
    refresh_token_days: int = 7
    cookie_secure: bool = False
    allowed_origins: str = "http://localhost:3000"
    storage_backend: str = "local"  # local | s3
    storage_dir: str = "./storage"
    s3_bucket: str = ""
    s3_endpoint_url: str = ""
    s3_force_path_style: bool = False  # true pour Supabase Storage (URL du type …/storage/v1/s3/<bucket>/<clé>)
    max_rows: int = 1_000_000
    refresh_cookie_path: str = "/auth"  # "/api/auth" derrière le proxy Next.js
    # --- Paiement Chariow (vide = paiement désactivé) ---
    chariow_api_key: str = ""          # sk_... (portées nécessaires : checkout.write, sales.read)
    chariow_pulse_secret: str = ""     # whsec_... propre au Pulse (différent de la clé API)
    chariow_api_base: str = "https://api.chariow.com/v1"
    # Pass vendus, au format JSON : [{"id":"starter_30j","plan":"STARTER","days":30,"product_id":"prd_...",
    #   "label":"Starter - 30 jours","price":"7 000 FCFA","price_note":"environ 11 $"}, ...]  (le prix affiché doit être celui du produit Chariow)
    chariow_offers: str = "[]"
    # --- E-mails transactionnels via l'API HTTPS de Resend (vide = aucun envoi, message dans les journaux) ---
    resend_api_key: str = ""           # re_... (Render gratuit bloque le SMTP : on passe par HTTPS)
    resend_api_base: str = "https://api.resend.com"
    mail_from: str = ""                # ex. DataEasy <contact@inovgen.app> (domaine vérifié dans Resend)
    # --- Tâches planifiées appelées de l'extérieur (ex. rappels de fin de pass) ---
    cron_secret: str = ""              # valeur de l'en-tête X-Cron-Secret ; vide = point d'entrée désactivé
    # --- Sécurité des comptes ---
    require_email_verification: bool = True  # n'a d'effet que si l'envoi d'e-mails (Resend) est configuré
    login_max_failures: int = 5              # échecs tolérés sur un même e-mail avant blocage temporaire
    login_lock_minutes: int = 15
    # --- Administration : adresses e-mail (séparées par des virgules) qui ont accès à la page de suivi /admin ---
    admin_emails: str = ""
    # Suivi des erreurs (Sentry). Vide = désactivé. Le DSN « web » est public par nature (lu par le navigateur).
    sentry_dsn: str = ""
    sentry_dsn_web: str = ""
    domain: str = "http://localhost:3000"  # origine publique du site (pour return_url)
    # --- Assistant IA (vide = assistant désactivé) ---
    ai_provider: str = ""            # anthropic | openai | gemini  (openai couvre aussi les API compatibles via ai_base_url)
    ai_model: str = ""               # identifiant exact du modèle chez le fournisseur (aucune valeur par défaut)
    anthropic_api_key: str = ""
    openai_api_key: str = ""
    gemini_api_key: str = ""         # clé Google AI Studio
    # À mettre à true si l'offre du fournisseur l'autorise à réutiliser les données (ex. quota GRATUIT de Gemini) :
    # l'écran de consentement le signale alors explicitement.
    ai_provider_may_train: bool = False
    ai_base_url: str = ""            # optionnel : fournisseur compatible OpenAI
    ai_max_output_tokens: int = 4096   # les modèles « qui raisonnent » (Gemini récents) consomment aussi ce budget
    ai_max_tool_rounds: int = 6      # nombre maximal d'allers-retours outil par question
    ai_timeout_seconds: float = 60.0

    @field_validator("database_url")
    @classmethod
    def _psycopg3(cls, v: str) -> str:
        """Render/Heroku fournissent « postgres:// » ; SQLAlchemy a besoin du pilote installé (psycopg 3)."""
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                return "postgresql+psycopg://" + v[len(prefix):]
        return v

    def validate_for_runtime(self) -> None:
        # Sûr par défaut : la clé de développement n'est acceptée qu'en développement et en test, quel que soit ENV ailleurs
        if self.env not in ("development", "test") and (self.secret_key.startswith("dev-") or len(self.secret_key) < 32):
            raise RuntimeError("SECRET_KEY invalide hors développement (>= 32 caractères, non par défaut).")
        if self.env == "production":
            if self.secret_key.startswith("dev-") or len(self.secret_key) < 32:
                raise RuntimeError("SECRET_KEY invalide en production (>= 32 caractères, non par défaut).")
            if not self.cookie_secure:
                raise RuntimeError("COOKIE_SECURE doit être true en production.")


@lru_cache
def get_settings() -> Settings:
    return Settings()
