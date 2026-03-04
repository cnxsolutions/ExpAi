from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.api import auth, colis, tournee, admin, analytics, exports
from app.api import settings as settings_api

app = FastAPI(
    title="LivrAI API",
    description="Multi-tenant SaaS delivery optimization — OCR + OR-Tools",
    version="1.0.0",
    docs_url="/api/docs" if settings.APP_ENV != "production" else None,  # Hide docs in prod
    redoc_url="/api/redoc" if settings.APP_ENV != "production" else None,
)

# SEC-03: CORS — explicit origins only in production
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Platform-Key"],
)

app.include_router(auth.router)
app.include_router(colis.router)
app.include_router(tournee.router)
app.include_router(admin.router)
app.include_router(analytics.router)
app.include_router(exports.router)
app.include_router(settings_api.router)


@app.get("/api/health", tags=["health"])
def health():
    return {"status": "ok", "app": settings.APP_NAME}
