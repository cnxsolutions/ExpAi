import logging
from dataclasses import dataclass
from typing import Literal
from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from supabase import create_client

from app.config import settings
from app.supabase_client import get_supabase_admin

logger = logging.getLogger(__name__)
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


@dataclass
class CurrentUser:
    """Lightweight user object returned by auth dependency."""
    id: UUID
    tenant_id: UUID
    email: str
    role: str
    nom: str | None = None


def _decode_supabase_token(token: str) -> dict:
    """Verifies a Supabase-issued JWT (HS256, audience='authenticated')."""
    try:
        payload = jwt.decode(
            token,
            settings.SUPABASE_JWT_SECRET,
            algorithms=["HS256"],
            audience="authenticated",
        )
        return payload
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Supabase token",
            headers={"WWW-Authenticate": "Bearer"},
        )


def get_current_user(token: str = Depends(oauth2_scheme)) -> CurrentUser:
    """
    FastAPI dependency: validates the Supabase JWT via SDK → resolves to CurrentUser.
    Uses sb.auth.get_user(token) — no SUPABASE_JWT_SECRET needed.
    """
    # 1. Validate token against Supabase Auth
    try:
        sb_anon = create_client(settings.SUPABASE_URL, settings.SUPABASE_ANON_KEY)
        auth_res = sb_anon.auth.get_user(token)
        supabase_uid = auth_res.user.id if auth_res and auth_res.user else None
    except Exception as e:
        logger.warning(f"Token validation failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not supabase_uid:
        raise HTTPException(status_code=401, detail="Invalid token payload")

    # 2. Fetch user data from our users table
    try:
        sb = get_supabase_admin()
        res = sb.table("users").select("id, tenant_id, email, role, nom").eq("id", str(supabase_uid)).maybe_single().execute()
    except Exception as e:
        logger.error(f"Error fetching user from Supabase: {e}")
        raise HTTPException(status_code=500, detail="Erreur serveur lors de la vérification du compte")

    if not res.data:
        raise HTTPException(status_code=401, detail="Utilisateur non trouvé dans LivrAI")

    u = res.data
    return CurrentUser(
        id=UUID(u["id"]),
        tenant_id=UUID(u["tenant_id"]),
        email=u["email"],
        role=u["role"],
        nom=u.get("nom"),
    )


def require_role(*roles: Literal["admin", "livreur"]):
    """FastAPI dependency factory for role-based access control."""
    def _guard(current_user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if current_user.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Accès refusé. Rôles requis: {roles}",
            )
        return current_user
    return _guard
