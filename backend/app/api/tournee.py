"""
Tournée API — fully migrated to Supabase SDK (no SQLAlchemy).
"""
from datetime import date as DateType
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from app.middleware.auth import CurrentUser, get_current_user, require_role
from app.supabase_client import get_supabase_admin
from app.schemas.tournee import TourneeAssign, TourneeSetup
from app.services.distance_matrix import compute_distance_matrix
from app.services.optimizer import optimize_route

router = APIRouter(prefix="/api/tournees", tags=["tournees"])


def _sb():
    return get_supabase_admin()


def _get_tenant_tournee(tournee_id: str, tenant_id: UUID) -> dict:
    res = _sb().table("tournees").select("*").eq("id", tournee_id).eq("tenant_id", str(tenant_id)).maybe_single().execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Tournée non trouvée")
    return res.data


# ── PHASE 1: Setup ────────────────────────────────────────────────────────────

@router.post("/setup", status_code=201)
def setup_tournee(
    payload: TourneeSetup,
    current_user: CurrentUser = Depends(require_role("admin")),
):
    """Admin pre-configures a tournée zone template."""
    sb = _sb()
    res = sb.table("tournees").insert({
        "tenant_id": str(current_user.tenant_id),
        "zone_name": payload.zone_name,
        "date": "2099-12-31", # Master template date
        "accepted_cp": payload.accepted_cp,
        "max_colis": payload.max_colis,
        "statut": "draft",
    }).execute()
    
    # Immediately instantiate it for today
    from app.services.auto_assign import ensure_daily_tournees
    ensure_daily_tournees(str(current_user.tenant_id), str(DateType.today().isoformat()), sb)
    
    return res.data[0] if res.data else {}


# ── PHASE 2: Admin dashboard ──────────────────────────────────────────────────

@router.get("")
def list_tournees(
    date_filter: Optional[str] = None,
    current_user: CurrentUser = Depends(get_current_user),
):
    """List all tournées for the day. Auto-generates from templates if none exist."""
    sb = _sb()
    filter_date = date_filter or DateType.today().isoformat()
    
    # Ensure daily tournées exist before fetching
    if current_user.role == "admin":
        from app.services.auto_assign import ensure_daily_tournees
        ensure_daily_tournees(str(current_user.tenant_id), filter_date, sb)

    query = sb.table("tournees").select("*").eq("tenant_id", str(current_user.tenant_id)).eq("date", filter_date)

    if current_user.role == "livreur":
        query = query.eq("livreur_id", str(current_user.id)).in_("statut", ["draft", "optimized", "ready", "in_progress", "completed"])

    tournees_res = query.order("created_at").execute()
    tournees = tournees_res.data or []
    if not tournees:
        return []

    # Fetch colis counts per tournée
    tournee_ids = [t["id"] for t in tournees]
    counts_res = sb.table("tournee_colis").select("tournee_id").in_("tournee_id", tournee_ids).execute()
    count_map: dict = {}
    for row in (counts_res.data or []):
        tid = row["tournee_id"]
        count_map[tid] = count_map.get(tid, 0) + 1

    # Fetch livreur names
    livreur_ids = list({t["livreur_id"] for t in tournees if t.get("livreur_id")})
    livreur_map: dict = {}
    if livreur_ids:
        livreurs_res = sb.table("users").select("id, nom").in_("id", livreur_ids).execute()
        livreur_map = {u["id"]: u["nom"] for u in (livreurs_res.data or [])}

    return [
        {
            "id": t["id"],
            "zone_name": t.get("zone_name"),
            "date": t["date"],
            "statut": t["statut"],
            "max_colis": t.get("max_colis", 50),
            "colis_count": count_map.get(t["id"], 0),
            "livreur_nom": livreur_map.get(t.get("livreur_id")),
            "distance_totale_m": t.get("distance_totale_m"),
        }
        for t in tournees
    ]


@router.get("/livreurs")
def list_livreurs(current_user: CurrentUser = Depends(require_role("admin"))):
    """List available livreurs for assignment (admin only)."""
    sb = _sb()
    res = sb.table("users").select("id, nom, email").eq("tenant_id", str(current_user.tenant_id)).eq("role", "livreur").execute()
    return res.data or []


@router.get("/templates")
def list_templates(current_user: CurrentUser = Depends(require_role("admin"))):
    """List master templates for UI management."""
    sb = _sb()
    res = sb.table("tournees").select("*").eq("tenant_id", str(current_user.tenant_id)).eq("date", "2099-12-31").execute()
    return res.data or []


@router.delete("/{tournee_id}")
def delete_tournee(
    tournee_id: str,
    current_user: CurrentUser = Depends(require_role("admin"))
):
    """Delete a tournée (or template)."""
    sb = _sb()
    _get_tenant_tournee(tournee_id, current_user.tenant_id)
    sb.table("tournees").delete().eq("id", tournee_id).execute()
    return {"status": "deleted"}


@router.get("/{tournee_id}")
def get_tournee(
    tournee_id: str,
    current_user: CurrentUser = Depends(get_current_user),
):
    tournee = _get_tenant_tournee(tournee_id, current_user.tenant_id)

    if current_user.role == "livreur" and tournee.get("livreur_id") != str(current_user.id):
        raise HTTPException(status_code=403, detail="Cette tournée ne vous est pas assignée")

    return _build_response(tournee)


# ── PHASE 3: Optimize + Assign ────────────────────────────────────────────────

@router.post("/{tournee_id}/optimize")
def optimize_tournee(
    tournee_id: str,
    current_user: CurrentUser = Depends(require_role("admin")),
):
    """Run OR-Tools VRPTW optimization on the tournée's colis."""
    sb = _sb()
    tournee = _get_tenant_tournee(tournee_id, current_user.tenant_id)

    # Get linked colis sorted by their current order
    links_res = (
        sb.table("tournee_colis")
        .select("colis_id, position_ordre, colis:colis_id(*)")
        .eq("tournee_id", tournee_id)
        .order("position_ordre")
        .execute()
    )
    links = links_res.data or []
    if len(links) < 2:
        raise HTTPException(status_code=422, detail="Au moins 2 colis requis pour optimiser")

    colis_list = [l["colis"] for l in links]
    has_coords = all(c.get("lat") and c.get("lng") for c in colis_list)
    if not has_coords:
        missing = sum(1 for c in colis_list if not c.get("lat"))
        raise HTTPException(status_code=422, detail=f"{missing} colis sans GPS — géocodage requis avant optimisation")

    # Get depot coords
    tenant_res = sb.table("tenants").select("depot_lat, depot_lng").eq("id", str(current_user.tenant_id)).maybe_single().execute()
    depot_lat = float(tenant_res.data["depot_lat"]) if tenant_res.data and tenant_res.data.get("depot_lat") else 48.8566
    depot_lng = float(tenant_res.data["depot_lng"]) if tenant_res.data and tenant_res.data.get("depot_lng") else 2.3522

    points = [(depot_lat, depot_lng)] + [(float(c["lat"]), float(c["lng"])) for c in colis_list]
    matrix = compute_distance_matrix(points)

    time_windows = [(0, 86400)]
    for c in colis_list:
        start = _time_to_seconds(str(c.get("time_window_start") or "08:00"))
        end = _time_to_seconds(str(c.get("time_window_end") or "20:00"))
        time_windows.append((start, end))

    ordered_indices, solver_distance = optimize_route(matrix, time_windows)
    ordered_colis_ids = [str(colis_list[i - 1]["id"]) for i in ordered_indices if i > 0]

    # Update positions in tournee_colis
    for pos, colis_id in enumerate(ordered_colis_ids, 1):
        sb.table("tournee_colis").update({"position_ordre": pos}).eq("tournee_id", tournee_id).eq("colis_id", colis_id).execute()

    total_m = solver_distance

    updated = sb.table("tournees").update({
        "ordre_json": ordered_colis_ids,
        "distance_totale_m": int(total_m),
        "statut": "optimized",
    }).eq("id", tournee_id).execute()

    return _build_response(updated.data[0] if updated.data else tournee)


@router.patch("/{tournee_id}/assign")
def assign_livreur(
    tournee_id: str,
    payload: TourneeAssign,
    current_user: CurrentUser = Depends(require_role("admin")),
):
    sb = _sb()
    tournee = _get_tenant_tournee(tournee_id, current_user.tenant_id)

    # Verify livreur belongs to tenant
    livreur_res = sb.table("users").select("id").eq("id", str(payload.livreur_id)).eq("tenant_id", str(current_user.tenant_id)).eq("role", "livreur").maybe_single().execute()
    if not livreur_res.data:
        raise HTTPException(status_code=404, detail="Livreur non trouvé")

    new_statut = "ready" if tournee["statut"] == "optimized" else tournee["statut"]
    updated = sb.table("tournees").update({
        "livreur_id": str(payload.livreur_id),
        "statut": new_statut,
    }).eq("id", tournee_id).execute()

    return _build_response(updated.data[0] if updated.data else tournee)


@router.patch("/{tournee_id}/ready")
def mark_ready(
    tournee_id: str,
    current_user: CurrentUser = Depends(require_role("admin")),
):
    tournee = _get_tenant_tournee(tournee_id, current_user.tenant_id)
    if not tournee.get("livreur_id"):
        raise HTTPException(status_code=422, detail="Assignez un livreur avant de marquer comme prête")
    sb = _sb()
    updated = sb.table("tournees").update({"statut": "ready"}).eq("id", tournee_id).execute()
    return _build_response(updated.data[0] if updated.data else tournee)


# ── PHASE 4: Livreur starts delivery ─────────────────────────────────────────

@router.patch("/{tournee_id}/start")
def start_tournee(
    tournee_id: str,
    current_user: CurrentUser = Depends(require_role("livreur")),
):
    tournee = _get_tenant_tournee(tournee_id, current_user.tenant_id)

    if tournee.get("livreur_id") != str(current_user.id):
        raise HTTPException(status_code=403, detail="Cette tournée ne vous est pas assignée")
    if tournee["statut"] != "ready":
        raise HTTPException(status_code=422, detail=f"La tournée doit être en statut 'ready' (actuel: {tournee['statut']})")

    sb = _sb()
    updated = sb.table("tournees").update({"statut": "in_progress"}).eq("id", tournee_id).execute()
    return _build_response(updated.data[0] if updated.data else tournee)


# ── Helpers ───────────────────────────────────────────────────────────────────

def _build_response(tournee: dict) -> dict:
    """Build full tournée response with ordered colis list."""
    sb = _sb()
    links_res = sb.table("tournee_colis").select("position_ordre, colis:colis_id(*)").eq("tournee_id", tournee["id"]).order("position_ordre").execute()
    colis_items = []
    for link in (links_res.data or []):
        c = link.get("colis") or {}
        colis_items.append({
            "id": c.get("id"),
            "nom": c.get("nom"),
            "adresse": c.get("adresse"),
            "adresse_normalisee": c.get("adresse_normalisee"),
            "code_postal": c.get("code_postal"),
            "ville": c.get("ville"),
            "instructions": c.get("instructions"),
            "telephone": c.get("telephone"),
            "lat": c.get("lat"),
            "lng": c.get("lng"),
            "statut": c.get("statut"),
            "image_url": c.get("image_url"),
            "time_window_start": c.get("time_window_start"),
            "time_window_end": c.get("time_window_end"),
        })

    return {
        "id": tournee["id"],
        "zone_name": tournee.get("zone_name"),
        "date": tournee["date"],
        "statut": tournee["statut"],
        "accepted_cp": tournee.get("accepted_cp") or [],
        "max_colis": tournee.get("max_colis", 50),
        "livreur_id": tournee.get("livreur_id"),
        "distance_totale_m": tournee.get("distance_totale_m"),
        "colis": colis_items,
    }


def _time_to_seconds(t: str) -> int:
    h, m = t.split(":")[:2]
    return int(h) * 3600 + int(m) * 60
