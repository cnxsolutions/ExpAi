from uuid import UUID
from datetime import datetime, time
from typing import Optional
from pydantic import BaseModel


class ColisOCR(BaseModel):
    """Raw output from OCR module."""
    nom: str
    adresse: str
    code_postal: str
    ville: str
    instructions: str
    telephone: str


class AdresseNormalisee(BaseModel):
    """Output from normalizer module."""
    adresse_normalisee: str
    code_postal: str
    ville: str


class ColisCreate(BaseModel):
    """Used when manually creating a colis (no scan)."""
    nom: str
    adresse: str
    code_postal: str
    ville: str
    instructions: Optional[str] = ""
    telephone: Optional[str] = ""


class ColisResponse(BaseModel):
    id: UUID
    tenant_id: UUID
    nom: str
    adresse: str
    code_postal: str
    ville: str
    instructions: str
    telephone: str
    adresse_normalisee: Optional[str]
    lat: Optional[float]
    lng: Optional[float]
    time_window_start: Optional[time]
    time_window_end: Optional[time]
    statut: str
    image_url: Optional[str]
    created_at: datetime

    model_config = {"from_attributes": True}


class ScanResponse(BaseModel):
    colis: ColisResponse
    ocr_raw: ColisOCR
