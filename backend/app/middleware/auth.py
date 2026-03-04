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
    FastAPI dependency: validates the Supabase JWT → resolves to CurrentUser.
    Strategy 1: Validate via Supabase SDK (most accurate).
    Strategy 2: Decode JWT directly using service key for offline/timeout resilience.
    """
    supabase_uid = None

    # 1a. Try Supabase SDK validation first
    try:
        sb_anon = create_client(settings.SUPABASE_URL, settings.SUPABASE_ANON_KEY)
        auth_res = sb_anon.auth.get_user(token)
        if auth_res and auth_res.user:
            supabase_uid = auth_res.user.id
            logger.debug(f"Auth via SDK: uid={supabase_uid}")
    except Exception as e:
        logger.warning(f"SDK auth failed, trying direct JWT decode: {e}")

    # 1b. Fallback: decode JWT claims directly (no network call)
    if not supabase_uid:
        try:
            from jose import jwt as jose_jwt, JWTError
            # Supabase JWTs use the JWT secret from project settings
            claims = jose_jwt.decode(
                token,
                settings.SUPABASE_JWT_SECRET,
                algorithms=["HS256"],
                audience="authenticated",
                options={"verify_exp": True},
            )
            supabase_uid = claims.get("sub")
            logger.debug(f"Auth via JWT decode: uid={supabase_uid}")
        except Exception as e2:
            logger.warning(f"JWT decode also failed: {e2}")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token invalide ou expiré",
                headers={"WWW-Authenticate": "Bearer"},
            )

    if not supabase_uid:
        raise HTTPException(status_code=401, detail="Impossible d'identifier l'utilisateur depuis le token")

    # 2. Fetch user data from our users table using service key (bypasses RLS)
    try:
        sb_admin = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_KEY)
        res = sb_admin.table("users").select("id, tenant_id, email, role, nom").eq("id", str(supabase_uid)).limit(1).execute()
        logger.debug(f"users lookup result: data={res.data}")
    except Exception as e:
        logger.error(f"Error fetching user from Supabase: {e}")
        raise HTTPException(status_code=500, detail="Erreur serveur lors de la vérification du compte")

    if not res or not res.data:
        logger.warning(f"User {supabase_uid} not found in users table")
        raise HTTPException(status_code=401, detail="Utilisateur non trouvé dans LivrAI")

    u = res.data[0]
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
