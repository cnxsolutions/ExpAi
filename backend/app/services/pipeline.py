"""
Pipeline orchestrator — full scan flow using Supabase SDK only.

Flow:
  image → OCR → normalize → dedup → geocode → time_window → DB → auto_assign
"""

import uuid

from supabase import Client

from app.config import settings
from app.services.ocr_service import extract_from_image
from app.services.normalizer import normalize_address
from app.services.dedup_service import compute_hash
from app.services.geocoder import geocode
from app.services.time_window import extract_time_window
from app.services.auto_assign import auto_assign

STORAGE_BUCKET = "bordereaux"


class PipelineResult:
    """Structured result from the pipeline — includes auto-assignment info."""

    def __init__(
        self,
        colis: dict,
        assigned_tournee: dict | None,
        warning: str | None = None,
    ):
        self.colis = colis
        self.assigned_tournee = assigned_tournee
        self.assigned_tournee_name: str | None = (
            assigned_tournee.get("zone_name") if assigned_tournee else None
        )
        self.assigned_tournee_id: str | None = (
            assigned_tournee.get("id") if assigned_tournee else None
        )
        self.warning = warning


def process_bordereau(
    image_bytes: bytes,
    filename: str,
    tenant_id: str,
    openai_key: str | None,
    sb: Client,
) -> PipelineResult:
    """
    Full pipeline: image → OCR → normalize → dedup → geocode → time_window → DB → auto_assign.
    Returns PipelineResult with colis dict + assignment info.
    Raises ValueError on duplicate colis.
    """
    # ── 1. OCR ──────────────────────────────────────────────────────────────────
    ocr = extract_from_image(image_bytes, openai_key, sb=sb)

    # ── 2. Normalize address ────────────────────────────────────────────────────
    normalized = normalize_address(
        adresse=ocr.adresse,
        code_postal=ocr.code_postal,
        ville=ocr.ville,
        openai_key=openai_key,
        sb=sb,
    )

    # ── 3. Hash (dedup) ─────────────────────────────────────────────────────────
    hash_colis = compute_hash(
        nom=ocr.nom,
        adresse=normalized.adresse_normalisee,
        code_postal=normalized.code_postal,
        ville=normalized.ville,
    )

    # Check duplicate
    existing = sb.table("colis").select("id").eq("hash_colis", hash_colis).eq(
        "tenant_id", tenant_id
    ).maybe_single().execute()

    if existing and existing.data:
        raise ValueError(f"Colis déjà existant (doublon hash: {hash_colis})")

    # ── 4. Geocode (non-blocking) ───────────────────────────────────────────────
    adresse_complete = (
        f"{normalized.adresse_normalisee}, {normalized.code_postal} {normalized.ville}, France"
    )
    try:
        lat, lng = geocode(adresse_complete, sb)
    except Exception:
        lat, lng = None, None

    # ── 5. Time window ──────────────────────────────────────────────────────────
    time_start, time_end = extract_time_window(ocr.instructions)

    # ── 6. Upload image to Supabase Storage ─────────────────────────────────────
    image_url = _upload_to_supabase(image_bytes, filename, tenant_id, sb)

    # ── 7. Persist colis ────────────────────────────────────────────────────────
    colis_payload = {
        "tenant_id": tenant_id,
        "hash_colis": hash_colis,
        "nom": ocr.nom,
        "adresse": ocr.adresse,
        "code_postal": normalized.code_postal,
        "ville": normalized.ville,
        "instructions": ocr.instructions or None,
        "telephone": ocr.telephone or None,
        "adresse_normalisee": normalized.adresse_normalisee,
        "lat": lat,
        "lng": lng,
        # Convert time objects → "HH:MM:SS" strings for JSON serialization
        "time_window_start": time_start.isoformat() if time_start else None,
        "time_window_end": time_end.isoformat() if time_end else None,
        "statut": "pending",
        "image_url": image_url,
    }

    res = sb.table("colis").insert(colis_payload).execute()
    colis = res.data[0] if res.data else colis_payload

    # ── 8. Auto-assign to a matching tournée ────────────────────────────────────
    assigned = auto_assign(
        colis_id=colis["id"],
        colis_code_postal=normalized.code_postal,
        tenant_id=tenant_id,
        sb=sb,
    )

    warning = None
    if assigned is None:
        warning = f"Aucune tournée compatible pour le CP {normalized.code_postal}"
    else:
        # Refresh colis with updated status
        refreshed = sb.table("colis").select("*").eq("id", colis["id"]).maybe_single().execute()
        if refreshed.data:
            colis = refreshed.data

    return PipelineResult(colis=colis, assigned_tournee=assigned, warning=warning)


def _upload_to_supabase(
    image_bytes: bytes,
    filename: str,
    tenant_prefix: str,
    sb: Client,
) -> str | None:
    try:
        file_key = f"{tenant_prefix}/{uuid.uuid4()}-{filename}"
        sb.storage.from_(STORAGE_BUCKET).upload(
            path=file_key,
            file=image_bytes,
            file_options={"content-type": "image/jpeg"},
        )
        return sb.storage.from_(STORAGE_BUCKET).get_public_url(file_key)
    except Exception:
        return None
