"""
Exports API — CSV generation for admin reports.
Simple streaming CSV exports.
"""
from datetime import date, timedelta
from typing import Optional
from io import StringIO
import csv

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from app.middleware.auth import CurrentUser, require_role
from app.supabase_client import get_supabase_admin

router = APIRouter(prefix="/api/exports", tags=["exports"])


def _sb():
    return get_supabase_admin()


@router.get("/colis")
def export_colis(
    date_filter: Optional[str] = None,
    current_user: CurrentUser = Depends(require_role("admin")),
):
    """Export CSV des colis pour une date."""
    sb = _sb()

    # Query colis
    query = sb.table("colis").select("*").eq("tenant_id", str(current_user.tenant_id))
    if date_filter:
        start = f"{date_filter}T00:00:00"
        end = f"{date_filter}T23:59:59.999999"
        query = query.gte("created_at", start).lte("created_at", end)
    res = query.order("created_at", desc=True).execute()
    colis = res.data or []

    # CSV headers
    fields = ["id", "nom", "adresse", "code_postal", "ville", "statut", "created_at", "time_window_start", "time_window_end"]

    # Generate CSV
    buffer = StringIO(newline="")
    writer = csv.writer(buffer)
    writer.writerow(fields)
    for c in colis:
        writer.writerow([c.get(f, "") for f in fields])

    buffer.seek(0)

    filename = f"livrai_colis_{date_filter or date.today()}.csv"
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@router.get("/tournees")
def export_tournees(
    date_filter: Optional[str] = None,
    current_user: CurrentUser = Depends(require_role("admin")),
):
    """Export CSV des tournées pour une date."""
    sb = _sb()

    # Query tournees
    query = sb.table("tournees").select("*").eq("tenant_id", str(current_user.tenant_id))
    if date_filter:
        query = query.eq("date", date_filter)
    res = query.order("created_at", desc=True).execute()
    tournees = res.data or []

    # Get colis count per tournee
    tournee_ids = [t["id"] for t in tournees]
    counts = {}
    if tournee_ids:
        counts_res = sb.table("tournee_colis").select("tournee_id", count="exact").in_(
            "tournee_id", tournee_ids
        ).execute()
        for row in (counts_res.data or []):
            tid = row["tournee_id"]
            counts[tid] = counts.get(tid, 0) + 1

    # CSV headers
    fields = ["id", "zone_name", "date", "statut", "livreur_id", "distance_totale_m"]

    # Generate CSV
    buffer = StringIO(newline="")
    writer = csv.writer(buffer)
    writer.writerow([*fields, "colis_count"])
    for t in tournees:
        writer.writerow([*(t.get(f, "") for f in fields), counts.get(t["id"], 0)])

    buffer.seek(0)

    filename = f"livrai_tournees_{date_filter or date.today()}.csv"
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@router.get("/livreurs")
def export_livreurs(
    livreur_id: str,
    days: int = 30,
    current_user: CurrentUser = Depends(require_role("admin")),
):
    """Export CSV des stats d'un livreur sur N jours."""
    sb = _sb()

    # Verify livreur belongs to tenant
    livreur_res = sb.table("users").select("id, nom").eq("id", livreur_id).eq(
        "tenant_id", str(current_user.tenant_id)
    ).maybe_single().execute()
    if not livreur_res.data:
        return {"error": "Livreur non trouvé"}

    since_date = (date.today() - timedelta(days=days)).isoformat()

    # Get tournees
    tournees_res = sb.table("tournees").select("*").eq("livreur_id", livreur_id).gte(
        "date", since_date
    ).execute()
    tournees = tournees_res.data or []

    # Get colis count
    tournee_ids = [t["id"] for t in tournees]
    total_colis = 0
    delivered_colis = 0

    if tournee_ids:
        colis_res = sb.table("tournee_colis").select("colis:colis_id(*)").in_(
            "tournee_id", tournee_ids
        ).execute()
        for link in (colis_res.data or []):
            colis = link.get("colis") or {}
            total_colis += 1
            if colis.get("statut") == "delivered":
                delivered_colis += 1

    # Generate simple CSV
    buffer = StringIO(newline="")
    writer = csv.writer(buffer)
    writer.writerow(["metric", "value"])
    writer.writerow(["livreur", livreur_res.data.get("nom")])
    writer.writerow(["period", f"{days} days"])
    writer.writerow(["total_tournees", len(tournees)])
    writer.writerow(["total_colis", total_colis])
    writer.writerow(["delivered_colis", delivered_colis])
    writer.writerow(["success_rate", round((delivered_colis / total_colis * 100) if total_colis > 0 else 0, 1)])

    buffer.seek(0)

    filename = f"livrai_livreur_{livreur_id}_{days}d.csv"
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )
