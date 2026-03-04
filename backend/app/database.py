"""
database.py — Provides SQLAlchemy Base for model declarations only.
No engine is created at startup — all actual DB ops use Supabase SDK via supabase_client.py.
The Base object is only used for model class definitions (no table creation or queries).
"""
from sqlalchemy.orm import declarative_base

Base = declarative_base()
SessionLocal = None


def get_db():
    raise RuntimeError("SQLAlchemy is not used. Use app.supabase_client instead.")
