import uuid
import base64
from datetime import datetime, timezone
from typing import List
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from app.middleware.auth import CurrentUser, get_current_user, require_role
from app.supabase_client import get_supabase_admin
from app.services.pipeline import process_bordereau

router = APIRouter(prefix="/api/colis", tags=["colis"])

MAX_IMAGE_SIZE = 10 * 1024 * 1024  # 10 MB

_MAGIC_BYTES = {
    b"\xff\xd8\xff": "image/jpeg",
    b"\x89PNG": "image/png",
    b"RIFF": "image/webp",
}


def _validate_image(data: bytes) -> None:
    for magic in _MAGIC_BYTES:
        if data[:len(magic)] == magic:
            return
    raise HTTPException(status_code=400, detail="Format d'image invalide (JPEG, PNG ou WEBP requis)")


def _get_sb():
    return get_supabase_admin()


@router.post("/scan", status_code=201)
async def scan_bordereau(
    file: UploadFile = File(...),
    current_user: CurrentUser = Depends(require_role("admin")),
):
    """Upload a bordereau image → OCR pipeline → auto-assign to matching tournée."""
    image_bytes = await file.read()

    if len(image_bytes) > MAX_IMAGE_SIZE:
        raise HTTPException(status_code=413, detail="Image trop grande (max 10 MB)")
    _validate_image(image_bytes)

    # Fetch tenant's OpenAI key override (optional)
    sb = _get_sb()
    tenant_res = sb.table("tenants").select("api_key_openai").eq(
        "id", str(current_user.tenant_id)
    ).maybe_single().execute()
    openai_key = tenant_res.data.get("api_key_openai") if tenant_res.data else None

    try:
        result = process_bordereau(
            image_bytes=image_bytes,
            filename=file.filename or f"{uuid.uuid4()}.jpg",
            tenant_id=str(current_user.tenant_id),
            openai_key=openai_key,
            sb=sb,
        )
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e))

    # Count colis in assigned tournée (for fill indicator on mobile)
    colis_count = None
    tournee_max = None
    if result.assigned_tournee_id:
        count_res = sb.table("tournee_colis").select(
            "colis_id", count="exact"
        ).eq("tournee_id", result.assigned_tournee_id).execute()
        colis_count = count_res.count or 0
        if result.assigned_tournee:
            tournee_max = result.assigned_tournee.get("max_colis") or 50

    return {
        "colis": result.colis,
        "assigned": result.assigned_tournee is not None,
        "tournee_name": result.assigned_tournee_name,
        "tournee_id": result.assigned_tournee_id,
        "tournee_fill": colis_count,
        "tournee_max": tournee_max,
        "warning": result.warning,
    }


@router.get("", response_model=List[dict])
def list_colis(
    statut: str | None = None,
    skip: int = 0,
    limit: int = 50,
    current_user: CurrentUser = Depends(get_current_user),
):
    """List all colis for the current tenant."""
    sb = _get_sb()
    query = sb.table("colis").select("*").eq("tenant_id", str(current_user.tenant_id)).order("created_at", desc=True).range(skip, skip + limit - 1)
    if statut:
        query = query.eq("statut", statut)
    res = query.execute()
    return res.data or []


@router.get("/{colis_id}")
def get_colis(
    colis_id: UUID,
    current_user: CurrentUser = Depends(get_current_user),
):
    sb = _get_sb()
    res = sb.table("colis").select("*").eq("id", str(colis_id)).eq("tenant_id", str(current_user.tenant_id)).maybe_single().execute()
    if not res or not res.data:
        raise HTTPException(status_code=404, detail="Colis non trouvé")
    return res.data


@router.patch("/{colis_id}/notes")
def update_notes(
    colis_id: str,
    body: dict,
    current_user: CurrentUser = Depends(require_role("admin")),
):
    """Update instructions and time window after scan (post-scan manual notes)."""
    sb = _get_sb()
    check = sb.table("colis").select("id").eq("id", colis_id).eq(
        "tenant_id", str(current_user.tenant_id)
    ).maybe_single().execute()
    if not check or not check.data:
        raise HTTPException(status_code=404, detail="Colis non trouvé")

    patch: dict = {}
    if "instructions" in body:
        patch["instructions"] = body["instructions"] or None
    if "time_window_start" in body:
        patch["time_window_start"] = body["time_window_start"] or None
    if "time_window_end" in body:
        patch["time_window_end"] = body["time_window_end"] or None

    if not patch:
        raise HTTPException(status_code=400, detail="Aucun champ à mettre à jour")

    res = sb.table("colis").update(patch).eq("id", colis_id).execute()
    return res.data[0] if res.data else {}


@router.patch("/{colis_id}/deliver")
def mark_delivered(
    colis_id: str,
    current_user: CurrentUser = Depends(get_current_user),
):
    """Livreur marks a colis as delivered."""
    sb = _get_sb()
    check = sb.table("colis").select("id").eq("id", colis_id).eq("tenant_id", str(current_user.tenant_id)).maybe_single().execute()
    if not check or not check.data:
        raise HTTPException(status_code=404, detail="Colis non trouvé")
    res = sb.table("colis").update({"statut": "delivered"}).eq("id", colis_id).execute()
    return res.data[0] if res.data else {}


@router.delete("/{colis_id}", status_code=204)
def delete_colis(
    colis_id: str,
    current_user: CurrentUser = Depends(require_role("admin")),
):
    """RGPD-01 — Right to erasure. Admin only."""
    sb = _get_sb()
    # Get colis for image cleanup
    check = sb.table("colis").select("id, image_url").eq("id", colis_id).eq("tenant_id", str(current_user.tenant_id)).maybe_single().execute()
    if not check.data:
        raise HTTPException(status_code=404, detail="Colis non trouvé")

    # Delete image from Supabase Storage
    image_url = check.data.get("image_url")
    if image_url:
        try:
            parts = image_url.split("/bordereaux/")
            if len(parts) == 2:
                sb.storage.from_("bordereaux").remove([parts[1]])
        except Exception:
            pass

    sb.table("colis").delete().eq("id", colis_id).execute()


# ── Delivery Failures ───────────────────────────────────────────────────────────

@router.patch("/{colis_id}/fail")
def mark_failed(
    colis_id: str,
    body: dict,
    current_user: CurrentUser = Depends(get_current_user),
):
    """Signaler un échec de livraison (livreur)."""
    sb = _get_sb()
    check = sb.table("colis").select("id, statut, failure_attempts").eq("id", colis_id).eq(
        "tenant_id", str(current_user.tenant_id)
    ).maybe_single().execute()
    if not check or not check.data:
        raise HTTPException(status_code=404, detail="Colis non trouvé")

    reason = body.get("reason", "other")
    details = body.get("details", "")
    photo_data = body.get("photo")  # Base64 or URL

    if reason not in ["absent", "wrong_address", "damaged", "refused", "other"]:
        raise HTTPException(status_code=400, detail="Raison invalide")

    # Resolve related tournee (if linked) for failure history
    link_res = (
        sb.table("tournee_colis")
        .select("tournee_id")
        .eq("colis_id", colis_id)
        .limit(1)
        .maybe_single()
        .execute()
    )
    tournee_id = link_res.data.get("tournee_id") if link_res and link_res.data else None

    # Upload failure photo if provided
    photo_url = None
    if photo_data:
        try:
            if isinstance(photo_data, str) and photo_data.startswith("http"):
                photo_url = photo_data
            else:
                filename = f"failure_{colis_id}_{uuid.uuid4().hex[:8]}.jpg"
                raw = photo_data if isinstance(photo_data, bytes) else str(photo_data)
                if isinstance(raw, str):
                    raw = raw.split(",")[-1]  # supports data URLs
                    raw = base64.b64decode(raw)
                sb.storage.from_("proofs").upload(filename, raw)
                photo_url = sb.storage.from_("proofs").get_public_url(filename)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Erreur upload photo: {e}")

    # Create failure record
    failure_data = {
        "colis_id": colis_id,
        "tournee_id": tournee_id,
        "reason": reason,
        "details": details,
        "photo_url": photo_url,
    }
    sb.table("delivery_failures").insert(failure_data).execute()

    # Update colis status and attempt count
    current_attempts = check.data.get("failure_attempts", 0) or 0
    failed_at = datetime.now(timezone.utc).isoformat()
    sb.table("colis").update({
        "statut": "failed",
        "failure_attempts": current_attempts + 1,
        "last_failed_at": failed_at,
    }).eq("id", colis_id).execute()

    return {"status": "failed", "attempts": current_attempts + 1}


@router.get("/failed")
def list_failed(
    current_user: CurrentUser = Depends(require_role("admin")),
):
    """Liste des colis échoués à replanifier (admin only)."""
    sb = _get_sb()
    res = sb.table("colis").select(
        "id,nom,adresse,code_postal,ville,telephone,failure_attempts,last_failed_at"
    ).eq("tenant_id", str(current_user.tenant_id)).eq(
        "statut", "failed"
    ).order("last_failed_at", desc=True).execute()
    failed_colis = res.data or []
    if not failed_colis:
        return []

    colis_ids = [c["id"] for c in failed_colis]
    failures = (
        sb.table("delivery_failures")
        .select("colis_id,reason,details,photo_url,created_at")
        .in_("colis_id", colis_ids)
        .order("created_at", desc=True)
        .execute()
    ).data or []

    latest_by_colis: dict = {}
    for f in failures:
        cid = f.get("colis_id")
        if cid and cid not in latest_by_colis:
            latest_by_colis[cid] = f

    enriched = []
    for c in failed_colis:
        lf = latest_by_colis.get(c["id"], {})
        enriched.append({
            "id": c["id"],
            "nom": c.get("nom"),
            "adresse": c.get("adresse"),
            "code_postal": c.get("code_postal"),
            "ville": c.get("ville"),
            "telephone": c.get("telephone"),
            "failure_attempts": c.get("failure_attempts", 0) or 0,
            "last_failed_at": c.get("last_failed_at"),
            "reason": lf.get("reason"),
            "details": lf.get("details"),
            "photo_url": lf.get("photo_url"),
        })
    return enriched


@router.post("/{colis_id}/retry")
def retry_colis(
    colis_id: str,
    current_user: CurrentUser = Depends(require_role("admin")),
):
    """Replanifier un colis échoué."""
    sb = _get_sb()
    check = sb.table("colis").select("id, statut").eq("id", colis_id).eq(
        "tenant_id", str(current_user.tenant_id)
    ).maybe_single().execute()
    if not check or not check.data:
        raise HTTPException(status_code=404, detail="Colis non trouvé")
    if check.data["statut"] != "failed":
        raise HTTPException(status_code=400, detail="Le colis n'est pas en échec")

    # Reset status to pending for reassignment
    res = sb.table("colis").update({"statut": "pending"}).eq("id", colis_id).execute()
    return res.data[0] if res.data else {}


# ── Delivery Proofs ─────────────────────────────────────────────────────────────

@router.post("/{colis_id}/proof")
async def upload_proof(
    colis_id: str,
    file: UploadFile = File(...),
    lat: float | None = None,
    lng: float | None = None,
    current_user: CurrentUser = Depends(get_current_user),
):
    """Upload preuve de livraison photo."""
    sb = _get_sb()
    check = sb.table("colis").select("id").eq("id", colis_id).eq(
        "tenant_id", str(current_user.tenant_id)
    ).maybe_single().execute()
    if not check or not check.data:
        raise HTTPException(status_code=404, detail="Colis non trouvé")

    image_bytes = await file.read()
    if len(image_bytes) > MAX_IMAGE_SIZE:
        raise HTTPException(status_code=413, detail="Image trop grande (max 10 MB)")
    _validate_image(image_bytes)

    # Upload to Supabase Storage
    filename = f"proof_{colis_id}_{uuid.uuid4().hex[:8]}.jpg"
    try:
        sb.storage.from_("proofs").upload(filename, image_bytes)
        photo_url = sb.storage.from_("proofs").get_public_url(filename)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur upload: {e}")

    # Store proof record
    proof_data = {
        "colis_id": colis_id,
        "photo_url": photo_url,
        "lat": lat,
        "lng": lng,
    }
    sb.table("delivery_proofs").insert(proof_data).execute()

    return {"photo_url": photo_url}


@router.get("/{colis_id}/proof")
def get_proof(
    colis_id: str,
    current_user: CurrentUser = Depends(get_current_user),
):
    """Récupérer preuve de livraison."""
    sb = _get_sb()
    # Verify colis belongs to tenant
    check = sb.table("colis").select("id").eq("id", colis_id).eq(
        "tenant_id", str(current_user.tenant_id)
    ).maybe_single().execute()
    if not check or not check.data:
        raise HTTPException(status_code=404, detail="Colis non trouvé")

    res = sb.table("delivery_proofs").select("*").eq("colis_id", colis_id).order(
        "captured_at", desc=True
    ).limit(1).maybe_single().execute()
    return res.data if res.data else {"message": "Aucune preuve trouvée"}
