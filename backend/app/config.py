from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Supabase (replaces raw PostgreSQL + MinIO + custom JWT)
    SUPABASE_URL: str = "https://your-project.supabase.co"
    SUPABASE_ANON_KEY: str = ""          # Public key (used in mobile SDK)
    SUPABASE_SERVICE_KEY: str = ""       # Service role key (used in backend only)
    SUPABASE_JWT_SECRET: str = ""        # Found in Supabase > Settings > API > JWT Secret

    # Direct DB connection (for SQLAlchemy + OR-Tools pipeline)
    # Use the Supabase "Direct connection" string from Settings > Database
    DATABASE_URL: str = ""  # Not required — all DB ops use Supabase SDK

    # OpenAI
    OPENAI_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-4o-mini"

    # OSRM local
    OSRM_URL: str = "http://localhost:5000"

    # Geocoding
    GEOCODING_PROVIDER: str = "nominatim"
    GOOGLE_GEOCODING_KEY: str = ""

    # App
    APP_ENV: str = "development"
    APP_NAME: str = "LivrAI"

    # SEC-01: Platform-level API key for tenant creation (server-to-server)
    PLATFORM_API_KEY: str = "change_me_to_a_64_char_random_secret"

    # SEC-03: Explicit CORS origins (comma-separated in .env)
    ALLOWED_ORIGINS: List[str] = ["http://localhost:3000", "http://localhost:8081"]


settings = Settings()
