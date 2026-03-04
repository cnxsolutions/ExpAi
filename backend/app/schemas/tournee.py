from datetime import date as DateType
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, Field


# ── Tournée Setup (admin pre-configures zone before scanning) ─────────────────
class TourneeSetup(BaseModel):
    zone_name: str = Field(..., examples=["Zone Nord"])
    date: DateType = Field(..., examples=["2026-03-15"])
    accepted_cp: List[str] = Field(
        default=[],
        examples=[["75001", "75002", "75003"]],
        description="Liste des codes postaux acceptés. Vide = accepte tout.",
    )
    max_colis: int = Field(default=50, ge=1, le=300)


# ── Assign livreur ────────────────────────────────────────────────────────────
class TourneeAssign(BaseModel):
    livreur_id: UUID


# ── Response schemas ──────────────────────────────────────────────────────────
class ColisInTournee(BaseModel):
    id: UUID
    nom: str
    adresse: str
    adresse_normalisee: Optional[str] = None
    code_postal: str
    ville: str
    instructions: Optional[str] = None
    telephone: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    statut: str
    image_url: Optional[str] = None
    time_window_start: Optional[str] = None
    time_window_end: Optional[str] = None

    model_config = {"from_attributes": True}


class TourneeSummary(BaseModel):
    """Lightweight summary for admin list view."""
    id: UUID
    zone_name: Optional[str] = None
    date: DateType
    statut: str
    max_colis: int
    colis_count: int          # Filled dynamically
    livreur_nom: Optional[str] = None
    distance_totale_m: Optional[int] = None

    model_config = {"from_attributes": True}


class TourneeResponse(BaseModel):
    id: UUID
    zone_name: Optional[str] = None
    date: DateType
    statut: str
    accepted_cp: List[str] = []
    max_colis: int
    livreur_id: Optional[UUID] = None
    distance_totale_m: Optional[int] = None
    colis: List[ColisInTournee] = []

    model_config = {"from_attributes": True}
