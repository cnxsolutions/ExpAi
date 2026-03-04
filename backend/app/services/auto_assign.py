"""
Auto-Assign — assigne automatiquement un colis à la meilleure tournée disponible.

Critères de matching (par priorité) :
1. Même tenant
2. Date = aujourd'hui
3. Code postal du colis dans accepted_cp (si vide → accepte tout)
4. Nombre de colis actuel < max_colis
5. Statut = 'draft'

Retourne le dict tournée ou None si aucune disponible.
Uses Supabase SDK — no SQLAlchemy.
"""

from datetime import date
from typing import Optional

from supabase import Client


def ensure_daily_tournees(tenant_id: str, target_date: str, sb: Client) -> None:
    """Clones missing master templates (2099-12-31) to target_date."""
    templates = sb.table("tournees").select("*").eq("tenant_id", tenant_id).eq("date", "2099-12-31").execute()
    if not templates.data:
        return
        
    existing = sb.table("tournees").select("zone_name").eq("tenant_id", tenant_id).eq("date", target_date).execute()
    existing_zones = {e.get("zone_name") for e in (existing.data or []) if e.get("zone_name")}
        
    for t in templates.data:
        if t.get("zone_name") and t.get("zone_name") not in existing_zones:
            try:
                sb.table("tournees").insert({
                    "tenant_id": tenant_id,
                    "zone_name": t.get("zone_name"),
                    "accepted_cp": t.get("accepted_cp"),
                    "max_colis": t.get("max_colis"),
                    "date": target_date,
                    "statut": "draft"
                }).execute()
            except Exception:
                pass


def auto_assign(
    colis_id: str,
    colis_code_postal: str,
    tenant_id: str,
    sb: Client,
) -> Optional[dict]:
    """
    Finds the best open tournée for a freshly scanned colis.
    Assigns it and returns the tournée dict, or None if no match.
    """
    today = date.today().isoformat()
    ensure_daily_tournees(tenant_id, today, sb)

    # Find all 'draft' tournées for this tenant on today's date
    candidates_res = sb.table("tournees").select(
        "id, zone_name, accepted_cp, max_colis, statut"
    ).eq("tenant_id", tenant_id).eq("statut", "draft").eq("date", today).execute()

    candidates = candidates_res.data or []
    if not candidates:
        return None

    # Count colis per tournée in one query
    tournee_ids = [t["id"] for t in candidates]
    counts_res = sb.table("tournee_colis").select("tournee_id").in_("tournee_id", tournee_ids).execute()

    count_map: dict = {}
    for row in (counts_res.data or []):
        tid = row["tournee_id"]
        count_map[tid] = count_map.get(tid, 0) + 1

    best: Optional[dict] = None
    best_count: int = 0

    for tournee in candidates:
        accepted = tournee.get("accepted_cp") or []
        if accepted and colis_code_postal not in accepted:
            continue

        current_count = count_map.get(tournee["id"], 0)
        max_cap = tournee.get("max_colis") or 50

        if current_count >= max_cap:
            continue

        if best is None:
            best = tournee
            best_count = current_count
        else:
            best_is_generic = not (best.get("accepted_cp") or [])
            this_is_specific = bool(accepted)
            if this_is_specific and best_is_generic:
                best = tournee
                best_count = current_count
            elif current_count > best_count:
                best = tournee
                best_count = current_count

    if best is None:
        return None

    # Assign: create tournee_colis record
    new_position = count_map.get(best["id"], 0) + 1
    sb.table("tournee_colis").insert({
        "tournee_id": best["id"],
        "colis_id": colis_id,
        "position_ordre": new_position,
    }).execute()

    # Update colis status
    sb.table("colis").update({"statut": "assigned"}).eq("id", colis_id).execute()

    return best
