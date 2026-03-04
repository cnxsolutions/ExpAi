"""
Analytics API — Dashboard stats and historical data.
Simple, cached queries for performance.
"""
from datetime import date, datetime, timedelta
from typing import List

from fastapi import APIRouter, Depends

from app.middleware.auth import CurrentUser, get_current_user, require_role
from app.supabase_client import get_supabase_admin

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


def _sb():
    return get_supabase_admin()


@router.get("/dashboard")
def dashboard_stats(
    current_user: CurrentUser = Depends(require_role("admin")),
):
    """Stats du jour pour le dashboard admin."""
    sb = _sb()
    today = date.today().isoformat()
    tenant_id = str(current_user.tenant_id)

    # Get or compute daily stats (fallback if cache table is unavailable)
    try:
        stats_res = sb.table("daily_stats").select("*").eq("tenant_id", tenant_id).eq(
            "date", today
        ).maybe_single().execute()
        if stats_res.data:
            stats = stats_res.data
        else:
            stats = _compute_daily_stats(sb, tenant_id, today)
    except Exception:
        stats = _compute_daily_stats(sb, tenant_id, today)

    # Get active livreurs count (distinct not supported on some Supabase clients)
    livreurs_res = sb.table("tournees").select("livreur_id").eq(
        "tenant_id", tenant_id
    ).eq("statut", "in_progress").execute()
    active_livreurs = len({r.get("livreur_id") for r in (livreurs_res.data or []) if r.get("livreur_id")})

    # Get failure count today
    failures_res = sb.table("colis").select("id", count="exact").eq("tenant_id", tenant_id).eq(
        "statut", "failed"
    ).gte("last_failed_at", today).execute()
    failed_today = failures_res.count or 0

    # Calculate success rate
    total_delivered = stats.get("colis_delivered", 0)
    total_failed = stats.get("colis_failed", 0) or failed_today
    total_attempts = total_delivered + total_failed
    success_rate = (total_delivered / total_attempts * 100) if total_attempts > 0 else 0

    return {
        "date": today,
        "colis_scanned": stats.get("colis_scanned", 0),
        "colis_delivered": total_delivered,
        "colis_failed": total_failed,
        "tournees_completed": stats.get("tournees_completed", 0),
        "active_livreurs": active_livreurs,
        "success_rate": round(success_rate, 1),
        "total_distance_m": stats.get("total_distance_m", 0),
    }


@router.get("/tournee/{tournee_id}")
def tournee_stats(
    tournee_id: str,
    current_user: CurrentUser = Depends(get_current_user),
):
    """Stats détaillées pour une tournée."""
    sb = _sb()
    tournee_res = sb.table("tournees").select("*").eq("id", tournee_id).eq(
        "tenant_id", str(current_user.tenant_id)
    ).maybe_single().execute()
    if not tournee_res.data:
        return {"error": "Tournée non trouvée"}

    tournee = tournee_res.data

    # Get colis stats for this tournée
    colis_res = sb.table("tournee_colis").select("colis:colis_id(*)").eq(
        "tournee_id", tournee_id
    ).execute()
    colis_list = colis_res.data if colis_res.data else []

    delivered = sum(1 for c in colis_list if c.get("colis", {}).get("statut") == "delivered")
    failed = sum(1 for c in colis_list if c.get("colis", {}).get("statut") == "failed")
    total = len(colis_list)

    return {
        "tournee_id": tournee_id,
        "zone_name": tournee.get("zone_name"),
        "date": tournee.get("date"),
        "statut": tournee.get("statut"),
        "total_colis": total,
        "delivered": delivered,
        "failed": failed,
        "pending": total - delivered - failed,
        "distance_totale_m": tournee.get("distance_totale_m"),
        "success_rate": round((delivered / total * 100) if total > 0 else 0, 1),
    }


@router.get("/livreur/{livreur_id}")
def livreur_stats(
    livreur_id: str,
    days: int = 7,
    current_user: CurrentUser = Depends(get_current_user),
):
    """Stats d'un livreur sur N jours."""
    sb = _sb()
    # Verify livreur belongs to tenant
    livreur_res = sb.table("users").select("id, nom").eq("id", livreur_id).eq(
        "tenant_id", str(current_user.tenant_id)
    ).maybe_single().execute()
    if not livreur_res.data:
        return {"error": "Livreur non trouvé"}

    since_date = (date.today() - timedelta(days=days)).isoformat()

    # Get tournées for this livreur
    tournees_res = sb.table("tournees").select("*").eq("livreur_id", livreur_id).gte(
        "date", since_date
    ).execute()
    tournees = tournees_res.data if tournees_res.data else []

    # Aggregate stats
    total_tournees = len(tournees)
    completed_tournees = sum(1 for t in tournees if t.get("statut") == "completed")
    total_distance = sum(t.get("distance_totale_m") or 0 for t in tournees)

    # Get colis delivered
    tournee_ids = [t["id"] for t in tournees]
    if tournee_ids:
        colis_res = sb.table("tournee_colis").select("colis:colis_id(*)").in_(
            "tournee_id", tournee_ids
        ).execute()
        colis_list = colis_res.data if colis_res.data else []
        total_colis = len(colis_list)
        delivered_colis = sum(1 for c in colis_list if c.get("colis", {}).get("statut") == "delivered")
    else:
        total_colis = 0
        delivered_colis = 0

    return {
        "livreur_id": livreur_id,
        "nom": livreur_res.data.get("nom"),
        "period_days": days,
        "total_tournees": total_tournees,
        "completed_tournees": completed_tournees,
        "total_colis": total_colis,
        "delivered_colis": delivered_colis,
        "success_rate": round((delivered_colis / total_colis * 100) if total_colis > 0 else 0, 1),
        "total_distance_m": total_distance,
    }


@router.get("/historical")
def historical_stats(
    days: int = 7,
    current_user: CurrentUser = Depends(require_role("admin")),
):
    """Historique des stats sur N jours."""
    sb = _sb()
    tenant_id = str(current_user.tenant_id)
    since_date = (date.today() - timedelta(days=days - 1)).isoformat()

    try:
        res = sb.table("daily_stats").select("*").eq("tenant_id", tenant_id).gte(
            "date", since_date
        ).order("date", desc=True).execute()
        if res.data:
            return res.data
    except Exception:
        pass

    # Fallback if daily_stats table/cache is missing: compute day by day from raw data
    out = []
    for i in range(days):
        d = (date.today() - timedelta(days=i)).isoformat()
        computed = _compute_daily_stats(sb, tenant_id, d)
        computed["date"] = d
        out.append(computed)
    return out


def _compute_daily_stats(sb: any, tenant_id: str, date_str: str) -> dict:
    """Fallback: compute stats from raw data."""
    # Get colis for today
    colis_res = sb.table("colis").select("statut, created_at").eq("tenant_id", tenant_id).gte(
        "created_at", date_str
    ).execute()
    colis = colis_res.data if colis_res.data else []

    delivered = sum(1 for c in colis if c.get("statut") == "delivered")
    failed = sum(1 for c in colis if c.get("statut") == "failed")

    # Get completed tournees
    tournees_res = sb.table("tournees").select("id, distance_totale_m").eq("tenant_id", tenant_id).eq(
        "statut", "completed"
    ).eq("date", date_str).execute()
    tournees = tournees_res.data if tournees_res.data else []
    total_distance = sum(t.get("distance_totale_m") or 0 for t in tournees)

    return {
        "colis_scanned": len(colis),
        "colis_delivered": delivered,
        "colis_failed": failed,
        "tournees_completed": len(tournees),
        "total_distance_m": total_distance,
    }
