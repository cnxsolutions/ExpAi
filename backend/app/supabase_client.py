"""
Supabase client singleton — replaces SQLAlchemy for all DB operations.
Uses the Supabase Python SDK which communicates via REST/PostgREST API.
No DATABASE_URL or direct PostgreSQL connection needed.
"""
from supabase import create_client, Client
from app.config import settings


def get_supabase() -> Client:
    """Returns a Supabase client using the anon key (respects RLS)."""
    return create_client(settings.SUPABASE_URL, settings.SUPABASE_ANON_KEY)


def get_supabase_admin() -> Client:
    """Returns a Supabase client using the service role key (bypasses RLS)."""
    return create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_KEY)
