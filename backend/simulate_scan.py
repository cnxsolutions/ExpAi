"""
simulate_scan.py — Simulation multi-zones avec comparaison avant/après optimisation.

Crée 3 zones distinctes (Nord Aube, Sud Aube, Yonne) avec des codes postaux filtrés,
injecte des colis réalistes, puis compare la distance totale sans optimisation (ordre
aléatoire) vs avec optimisation OR-Tools VRPTW.

Usage:
    cd backend
    .\\venv\\Scripts\\activate
    $env:SIM_EMAIL="admin@exemple.com"; $env:SIM_PASSWORD="motdepasse"; python simulate_scan.py

Pré-requis: backend uvicorn tournant sur localhost:8000
"""

import os, sys, uuid, hashlib, math, requests
from datetime import date
from dotenv import load_dotenv
from app.services.distance_matrix import compute_distance_matrix

load_dotenv()

API      = "http://localhost:8000"
EMAIL    = os.getenv("SIM_EMAIL",    "admin@test.com")
PASSWORD = os.getenv("SIM_PASSWORD", "123admin")

# ── Zones à créer ─────────────────────────────────────────────────────────────
ZONES = [
    {
        "zone_name":   "Nord Aube",
        "accepted_cp": ["10000", "10100", "10140", "10150", "10160", "10170", "10120"],
        "max_colis":   30,
        "depot":       (48.2973, 4.0744),  # Troyes
    },
    {
        "zone_name":   "Sud Aube",
        "accepted_cp": ["10200", "10300", "10340", "10360", "10400", "10430", "10500"],
        "max_colis":   30,
        "depot":       (48.1500, 4.2000),  # Bar-sur-Aube
    },
    {
        "zone_name":   "Yonne Nord (89)",
        "accepted_cp": ["89000", "89100", "89130", "89140", "89150", "89190", "89290"],
        "max_colis":   30,
        "depot":       (47.7981, 3.5671),  # Auxerre
    },
]

# ── Colis fictifs avec adresses réalistes ────────────────────────────────────
# Chacun porte un CP qui correspond à une zone précise
FAKE_COLIS = [
    # ── Nord Aube (10XXX / Troyes centre + environs) ─────────────────────────
    {"nom": "Marie Gallet",     "adresse": "12 Rue Émile Zola",         "code_postal": "10000", "ville": "Troyes"},
    {"nom": "Jean-Pierre Huot", "adresse": "45 Rue de la Paix",         "code_postal": "10000", "ville": "Troyes"},
    {"nom": "Sylvie Renard",    "adresse": "8 Boulevard Victor Hugo",   "code_postal": "10000", "ville": "Troyes"},
    {"nom": "Alain Tessier",    "adresse": "3 Rue du Temple",           "code_postal": "10000", "ville": "Troyes"},
    {"nom": "Nathalie Poiret",  "adresse": "22 Avenue Général-de-Gaulle","code_postal": "10000", "ville": "Troyes"},
    {"nom": "Thierry Mignot",   "adresse": "14 Rue Voltaire",           "code_postal": "10100", "ville": "Romilly-sur-Seine"},
    {"nom": "Sandra Leblanc",   "adresse": "6 Place de la République",  "code_postal": "10100", "ville": "Romilly-sur-Seine"},
    {"nom": "Francis Collet",   "adresse": "19 Rue Carnot",             "code_postal": "10140", "ville": "Vendeuvre-sur-Barse"},
    {"nom": "Christine Morel",  "adresse": "5 Route de Troyes",         "code_postal": "10150", "ville": "Charmont-sous-Barbuise"},
    {"nom": "Patrick Duval",    "adresse": "30 Rue de l'Église",        "code_postal": "10160", "ville": "Aix-Villemaur-Pâlis"},
    {"nom": "Élise Marchand",   "adresse": "2 Chemin des Prés",         "code_postal": "10170", "ville": "Pont-Sainte-Marie"},
    {"nom": "Robert Barre",     "adresse": "11 Impasse des Lilas",      "code_postal": "10120", "ville": "Saint-André-les-Vergers"},

    # ── Sud Aube (10200-10500 / Bar-sur-Aube, Troyes Sud) ────────────────────
    {"nom": "Hélène Aubert",    "adresse": "9 Rue Nationale",           "code_postal": "10200", "ville": "Bar-sur-Aube"},
    {"nom": "Denis Prévot",     "adresse": "25 Avenue Nationale",       "code_postal": "10200", "ville": "Bar-sur-Aube"},
    {"nom": "Isabelle Caron",   "adresse": "7 Rue des Vignes",          "code_postal": "10300", "ville": "Sainte-Savine"},
    {"nom": "Gilles Perrin",    "adresse": "42 Rue Jules Ferry",        "code_postal": "10300", "ville": "Sainte-Savine"},
    {"nom": "Martine Dupuis",   "adresse": "1 Place du Marché",         "code_postal": "10340", "ville": "Les Riceys"},
    {"nom": "Laurent Faure",    "adresse": "18 Rue du Château",         "code_postal": "10360", "ville": "Essoyes"},
    {"nom": "Véronique Schmitt","adresse": "4 Impasse du Moulin",       "code_postal": "10400", "ville": "Nogent-sur-Seine"},
    {"nom": "Bruno Lefèvre",    "adresse": "33 Rue de la Mairie",       "code_postal": "10430", "ville": "Rosières-près-Troyes"},
    {"nom": "Anne-Marie Picard","adresse": "15 Allée des Roses",        "code_postal": "10500", "ville": "Brienne-le-Château"},
    {"nom": "Michel Carpentier","adresse": "27 Rue du Maréchal-Foch",   "code_postal": "10200", "ville": "Bar-sur-Aube"},

    # ── Yonne Nord (89XXX / Auxerre + périphérie) ────────────────────────────
    {"nom": "Françoise Girard", "adresse": "56 Rue du Temple",          "code_postal": "89000", "ville": "Auxerre"},
    {"nom": "Sébastien Roux",   "adresse": "8 Boulevard Vauban",        "code_postal": "89000", "ville": "Auxerre"},
    {"nom": "Corinne Blanc",    "adresse": "3 Rue Paul-Doumer",         "code_postal": "89000", "ville": "Auxerre"},
    {"nom": "Xavier Lemaire",   "adresse": "17 Rue des Cordeliers",     "code_postal": "89000", "ville": "Auxerre"},
    {"nom": "Monique Bertrand", "adresse": "9 Rue de l'Yonne",          "code_postal": "89100", "ville": "Sens"},
    {"nom": "Didier Fontaine",  "adresse": "44 Grande Rue",             "code_postal": "89100", "ville": "Sens"},
    {"nom": "Claire Pichon",    "adresse": "2 Rue du Général-Leclerc",  "code_postal": "89130", "ville": "Toucy"},
    {"nom": "Henri Moreau",     "adresse": "6 Place de la Liberté",     "code_postal": "89140", "ville": "Pont-sur-Yonne"},
    {"nom": "Agnès Fournier",   "adresse": "14 Rue de la Poste",        "code_postal": "89150", "ville": "Saint-Florentin"},
    {"nom": "Olivier Petit",    "adresse": "31 Chemin de la Forêt",     "code_postal": "89190", "ville": "Villeneuve-l'Archevêque"},
    {"nom": "Pauline Garnier",  "adresse": "20 Rue du Commerce",        "code_postal": "89290", "ville": "Champs-sur-Yonne"},
]


# ── Helpers ───────────────────────────────────────────────────────────────────

def step(n: str): print(f"\n{'─'*60}\n  {n}")
def ok(msg: str): print(f"  ✓  {msg}")
def warn(msg: str): print(f"  !  {msg}")
def die(msg: str): print(f"\n  ERR  {msg}\n"); sys.exit(1)


def haversine_km(lat1, lon1, lat2, lon2) -> float:
    """Straight-line distance in km between two GPS points."""
    R = 6371
    φ1, φ2 = math.radians(lat1), math.radians(lat2)
    dφ = math.radians(lat2 - lat1)
    dλ = math.radians(lon2 - lon1)
    a = math.sin(dφ/2)**2 + math.cos(φ1)*math.cos(φ2)*math.sin(dλ/2)**2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))


def naive_distance_km(colis_list: list, depot_lat: float, depot_lng: float) -> float:
    """Compute route distance for unoptimized (insertion order) list.
    Applies same 1.35 tortuosity factor as the haversine fallback in distance_matrix.py."""
    TORTUOSITY = 1.35
    lats = [c.get("lat") for c in colis_list]
    lngs = [c.get("lng") for c in colis_list]
    if not any(lats): return 0.0
    pts = [(depot_lat, depot_lng)] + [(la, lo) for la, lo in zip(lats, lngs) if la]
    pts.append((depot_lat, depot_lng))
    raw = sum(haversine_km(pts[i][0], pts[i][1], pts[i+1][0], pts[i+1][1]) for i in range(len(pts)-1))
    return raw * TORTUOSITY


def route_distance_km_from_matrix(matrix: list[list[float]], order_nodes: list[int]) -> float:
    """Compute full route distance (km): depot(0) -> ordered stops -> depot(0)."""
    if not order_nodes:
        return 0.0
    route = [0] + order_nodes + [0]
    total_m = sum(matrix[route[i]][route[i + 1]] for i in range(len(route) - 1))
    return total_m / 1000.0


# ── Main ──────────────────────────────────────────────────────────────────────

def main():
    print("\n" + "="*60)
    print("  LivrAI — Simulation multi-zones : Nord Aube / Sud Aube / Yonne")
    print("="*60)

    # Unique run salt — prevents duplicate key on re-runs
    run_id = str(uuid.uuid4())[:8]
    print(f"  Run ID : {run_id}")

    # ── 1. Auth ───────────────────────────────────────────────────────────────
    step("1/5  Authentification")
    r = requests.post(f"{API}/api/auth/login", json={"email": EMAIL, "password": PASSWORD}, timeout=10)
    if r.status_code != 200:
        die(f"Login échoué ({r.status_code}): {r.text}")
    headers = {"Authorization": f"Bearer {r.json()['access_token']}"}
    ok(f"Connecté : {EMAIL}")

    me = requests.get(f"{API}/api/auth/me", headers=headers, timeout=10).json()
    tenant_id = me.get("tenant_id")
    if not tenant_id:
        die("tenant_id introuvable dans /api/auth/me")
    ok(f"Tenant : {tenant_id}")

    from supabase import create_client
    sb = create_client(os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_SERVICE_KEY"))

    # ── 2. Créer les 3 tournées ───────────────────────────────────────────────
    step("2/5  Création des zones de tournée")
    today = str(date.today())
    zone_ids: dict[str, str] = {}
    for z in ZONES:
        r = requests.post(f"{API}/api/tournees/setup", headers=headers, json={
            "zone_name": z["zone_name"],
            "date": today,
            "accepted_cp": z["accepted_cp"],
            "max_colis": z["max_colis"],
        }, timeout=10)
        if r.status_code not in (200, 201):
            warn(f"{z['zone_name']} : {r.status_code} — {r.text[:100]}")
            continue
        tid = r.json()["id"]
        zone_ids[z["zone_name"]] = tid
        ok(f"{z['zone_name']} → {tid[:8]}…  (CP: {', '.join(z['accepted_cp'])})")

    # ── 3. Injecter les colis dans la bonne zone ──────────────────────────────
    step("3/5  Injection des colis dans les zones correspondantes")

    # Build CP → zone_id map
    cp_to_zone: dict[str, str] = {}
    for z in ZONES:
        if z["zone_name"] in zone_ids:
            for cp in z["accepted_cp"]:
                cp_to_zone[cp] = zone_ids[z["zone_name"]]

    inserted = 0
    skipped = 0
    for c in FAKE_COLIS:
        tournee_id = cp_to_zone.get(c["code_postal"])
        if not tournee_id:
            warn(f"{c['nom']} ({c['code_postal']}) — aucune zone correspondante, ignoré")
            skipped += 1
            continue
        key = f"{run_id}{tenant_id}{c['adresse']},{c['code_postal']} {c['ville']},{c['nom']}"
        hash_colis = hashlib.sha256(key.encode()).hexdigest()
        try:
            res = sb.table("colis").insert({
                "id": str(uuid.uuid4()),
                "tenant_id": tenant_id,
                "hash_colis": hash_colis,
                "nom": c["nom"],
                "adresse": c["adresse"],
                "adresse_normalisee": c["adresse"],
                "code_postal": c["code_postal"],
                "ville": c["ville"],
                "statut": "assigned",
            }).execute()
            if res.data:
                colis_id = res.data[0]["id"]
                # Link via junction table (same as auto_assign)
                sb.table("tournee_colis").insert({
                    "tournee_id": tournee_id,
                    "colis_id": colis_id,
                    "position_ordre": inserted + 1,
                }).execute()
                inserted += 1
        except Exception as e:
            warn(f"{c['nom']} : {e}")

    ok(f"{inserted} colis insérés, {skipped} ignorés (CP hors zones)")

    # ── 3b. Géocodage Nominatim (requis avant optimisation) ──────────────────
    step("3b/5 Géocodage des adresses via Nominatim (~1 req/s)")
    import time as _time
    # Fetch all colis linked to our new tournées
    all_tc = sb.table("tournee_colis").select("colis_id").in_(
        "tournee_id", list(zone_ids.values())
    ).execute()
    all_ids = [r["colis_id"] for r in (all_tc.data or [])]
    all_colis_res = sb.table("colis").select("id,adresse,code_postal,ville").in_(
        "id", all_ids
    ).execute()

    geocoded = 0
    total_c = len(all_colis_res.data or [])
    for idx, c in enumerate(all_colis_res.data or [], 1):
        # Try progressively simpler queries until we get a result
        queries = [
            f"{c['adresse']}, {c['code_postal']} {c['ville']}, France",
            f"{c['adresse']}, {c['ville']}, France",
            f"{c['code_postal']} {c['ville']}, France",
        ]
        lat, lng = None, None
        for q in queries:
            try:
                geo = requests.get(
                    "https://nominatim.openstreetmap.org/search",
                    params={"q": q, "format": "json", "limit": 1},
                    headers={"User-Agent": "LivrAI-Sim/1.0"},
                    timeout=8,
                ).json()
                if geo:
                    lat, lng = float(geo[0]["lat"]), float(geo[0]["lon"])
                    break
                _time.sleep(1.1)
            except Exception:
                _time.sleep(1.1)

        if lat is not None:
            sb.table("colis").update({"lat": lat, "lng": lng}).eq("id", c["id"]).execute()
            geocoded += 1
            print(f"     {idx:2}/{total_c}  {c['adresse'][:40]:<40}  {lat:.4f}, {lng:.4f}")
        else:
            warn(f"  {idx:2}/{total_c}  {c['adresse']} — aucun résultat Nominatim")
        _time.sleep(1.1)

    ok(f"{geocoded}/{total_c} adresses géocodées")

    # ── 4. Comparaison non-optimisé vs optimisé ───────────────────────────────
    step("4/5  Optimisation OR-Tools — comparaison avant/après")
    print()
    print(f"  {'Zone':<22} {'Colis':>5}  {'Non-optim':>12}  {'Optimisé':>12}  {'Gain':>8}")
    print(f"  {'─'*22} {'─'*5}  {'─'*12}  {'─'*12}  {'─'*8}")

    results = []
    for z in ZONES:
        zone_name = z["zone_name"]
        if zone_name not in zone_ids:
            continue
        tournee_id = zone_ids[zone_name]

        # Fetch linked colis in their current (pre-optimization) order
        tc_res = sb.table("tournee_colis").select("colis_id,position_ordre").eq(
            "tournee_id", tournee_id
        ).order("position_ordre").execute()
        links = tc_res.data or []
        colis_ids = [r["colis_id"] for r in links]
        if colis_ids:
            c_res = sb.table("colis").select("id,nom,adresse,ville,code_postal,lat,lng").in_(
                "id", colis_ids
            ).execute()
            zone_colis = c_res.data or []
        else:
            zone_colis = []
        n = len(zone_colis)

        # Build exact initial order and compare with same cost model as API (same depot + matrix)
        by_id = {c["id"]: c for c in zone_colis if c.get("id")}
        ordered_colis = [by_id[cid] for cid in colis_ids if cid in by_id]
        tenant_res = sb.table("tenants").select("depot_lat,depot_lng").eq("id", tenant_id).maybe_single().execute()
        api_depot_lat = float(tenant_res.data["depot_lat"]) if tenant_res.data and tenant_res.data.get("depot_lat") else 48.8566
        api_depot_lng = float(tenant_res.data["depot_lng"]) if tenant_res.data and tenant_res.data.get("depot_lng") else 2.3522

        if not (tenant_res.data and tenant_res.data.get("depot_lat") and tenant_res.data.get("depot_lng")):
            warn(f"{zone_name}: depot tenant absent, fallback Paris utilise cote API ({api_depot_lat:.4f}, {api_depot_lng:.4f})")

        points = [(api_depot_lat, api_depot_lng)] + [
            (float(c["lat"]), float(c["lng"])) for c in ordered_colis if c.get("lat") and c.get("lng")
        ]
        matrix = compute_distance_matrix(points)
        naive_order_nodes = list(range(1, len(points)))
        naive_km = route_distance_km_from_matrix(matrix, naive_order_nodes)

        # Optimized: call OR-Tools endpoint
        opt_km = None
        r = requests.post(
            f"{API}/api/tournees/{tournee_id}/optimize",
            headers=headers, timeout=120
        )
        if r.status_code == 200:
            rj = r.json()
            opt_m = rj.get("distance_totale_m", 0)
            opt_km = opt_m / 1000
            results.append((zone_name, n, naive_km, opt_km))
        else:
            warn(f"{zone_name} optimisation : {r.status_code} — {r.text[:120]}")
            results.append((zone_name, n, naive_km, None))

        naive_str = f"{naive_km:.1f} km" if naive_km else "N/A"
        opt_str   = f"{opt_km:.1f} km" if opt_km is not None else "N/A"
        gain_str  = f"{((naive_km - opt_km) / naive_km * 100):+.0f}%" if opt_km is not None and naive_km > 0 else "–"

        print(f"  {zone_name:<22} {n:>5}  {naive_str:>12}  {opt_str:>12}  {gain_str:>8}")

    # ── 5. Résumé final ───────────────────────────────────────────────────────
    step("5/5  Résumé")
    total_naive = sum(r[2] for r in results if r[2])
    total_opt   = sum(r[3] for r in results if r[3] is not None)
    if total_naive and total_opt:
        total_gain = (total_naive - total_opt) / total_naive * 100
        print(f"\n  Distance totale sans optimisation : {total_naive:.1f} km")
        print(f"  Distance totale avec OR-Tools     : {total_opt:.1f} km")
        print(f"  Gain global                       : {total_gain:+.0f}%")

    print("\n  IDs des tournées créées :")
    for z in ZONES:
        if z["zone_name"] in zone_ids:
            print(f"    {z['zone_name']:<22}  {zone_ids[z['zone_name']]}")

    print("\n  → Ouvrez l'app admin → Tournées pour voir le résultat")
    print("="*60 + "\n")


if __name__ == "__main__":
    main()
