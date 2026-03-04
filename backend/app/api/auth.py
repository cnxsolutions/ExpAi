"""
Auth API — fully migrated to Supabase SDK (no SQLAlchemy).
"""
import logging

from fastapi import APIRouter, Depends, HTTPException, status
from supabase import create_client

from app.config import settings
from app.middleware.auth import CurrentUser, get_current_user, require_role
from app.schemas.auth import LoginRequest, TokenResponse, UserCreate, UserResponse
from app.supabase_client import get_supabase_admin

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest):
    """Proxy to Supabase Auth sign-in. Returns a Supabase JWT."""
    sb = create_client(settings.SUPABASE_URL, settings.SUPABASE_ANON_KEY)
    try:
        res = sb.auth.sign_in_with_password({"email": payload.email, "password": payload.password})
    except Exception as e:
        logger.error(f"Supabase login error: {type(e).__name__}: {e}")
        raise HTTPException(status_code=401, detail=f"Identifiants invalides: {str(e)}")

    if not res.session:
        raise HTTPException(status_code=401, detail="Identifiants invalides")

    # Fetch role/nom from our users table via service client
    try:
        sb_admin = get_supabase_admin()
        user_res = sb_admin.table("users").select("role, nom").eq("id", str(res.user.id)).maybe_single().execute()
        role = user_res.data["role"] if user_res.data else "livreur"
        nom = user_res.data["nom"] if user_res.data else None
    except Exception as e:
        logger.warning(f"Could not fetch user from DB: {e}. Using defaults.")
        role = "livreur"
        nom = None

    return TokenResponse(
        access_token=res.session.access_token,
        role=role,
        user_id=res.user.id,
        nom=nom,
    )


@router.post("/register", response_model=UserResponse, status_code=201)
def register(
    payload: UserCreate,
    current_user: CurrentUser = Depends(require_role("admin")),
):
    """Admin-only: create a Supabase auth user + mirror in our users table."""
    sb_admin = get_supabase_admin()
    sb_auth = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_KEY)

    try:
        res = sb_auth.auth.admin.create_user({
            "email": payload.email,
            "password": payload.password,
            "email_confirm": True,
            "app_metadata": {
                "tenant_id": str(current_user.tenant_id),
                "role": payload.role,
            },
        })
    except Exception as e:
        raise HTTPException(status_code=409, detail=f"Erreur création Supabase: {e}")

    supabase_uid = str(res.user.id)

    # Check if already mirrored
    existing = sb_admin.table("users").select("id").eq("id", supabase_uid).maybe_single().execute()
    if existing.data:
        raise HTTPException(status_code=409, detail="Utilisateur déjà enregistré")

    user_data = {
        "id": supabase_uid,
        "tenant_id": str(current_user.tenant_id),
        "email": payload.email,
        "role": payload.role,
        "nom": payload.nom,
    }
    result = sb_admin.table("users").insert(user_data).execute()
    return result.data[0] if result.data else user_data


@router.get("/me", response_model=UserResponse)
def me(current_user: CurrentUser = Depends(get_current_user)):
    return {
        "id": str(current_user.id),
        "tenant_id": str(current_user.tenant_id),
        "email": current_user.email,
        "role": current_user.role,
        "nom": current_user.nom,
    }


@router.delete("/me", status_code=204)
def delete_account(current_user: CurrentUser = Depends(get_current_user)):
    """RGPD-01 — Right to erasure (Art. 17)."""
    sb_auth = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_KEY)
    try:
        sb_auth.auth.admin.delete_user(str(current_user.id))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur suppression compte: {e}")

    sb_admin = get_supabase_admin()
    sb_admin.table("users").delete().eq("id", str(current_user.id)).execute()
