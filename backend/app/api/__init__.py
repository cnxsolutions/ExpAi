from app.api.auth import router as auth_router
from app.api.colis import router as colis_router
from app.api.tournee import router as tournee_router
from app.api.admin import router as admin_router

__all__ = ["auth_router", "colis_router", "tournee_router", "admin_router"]
