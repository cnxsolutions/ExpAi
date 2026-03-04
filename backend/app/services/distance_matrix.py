"""
Module 6 — Matrice Distance

Stratégie :
1. Essaie OSRM (local ou public) pour des distances routières réelles
2. Si OSRM indisponible → fallback haversine × tortuosity_factor
   (rapide, sans dépendance externe, précision ~±15%)
"""

import math
import logging
from typing import List, Tuple

import httpx

from app.config import settings

log = logging.getLogger(__name__)

Point = Tuple[float, float]  # (lat, lng)
DistanceMatrix = List[List[float]]

# Facteur empirique : distance réelle ≈ vol d'oiseau × 1.35 en zone urbaine/rurale
TORTUOSITY_FACTOR = 1.35


def _haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Straight-line distance in meters between two GPS points."""
    R = 6_371_000
    φ1, φ2 = math.radians(lat1), math.radians(lat2)
    dφ = math.radians(lat2 - lat1)
    dλ = math.radians(lon2 - lon1)
    a = math.sin(dφ / 2) ** 2 + math.cos(φ1) * math.cos(φ2) * math.sin(dλ / 2) ** 2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _haversine_matrix(points: List[Point]) -> DistanceMatrix:
    """NxN distance matrix using haversine × road tortuosity factor."""
    n = len(points)
    matrix = [[0.0] * n for _ in range(n)]
    for i in range(n):
        for j in range(n):
            if i != j:
                d = _haversine_m(points[i][0], points[i][1], points[j][0], points[j][1])
                matrix[i][j] = d * TORTUOSITY_FACTOR
    return matrix


def _osrm_matrix(points: List[Point]) -> DistanceMatrix:
    """NxN distance matrix using OSRM Table API (real road distances)."""
    coords_str = ";".join(f"{lng},{lat}" for lat, lng in points)
    url = f"{settings.OSRM_URL}/table/v1/driving/{coords_str}"
    params = {"annotations": "distance"}

    with httpx.Client(timeout=15.0) as client:
        resp = client.get(url, params=params)
        resp.raise_for_status()
        data = resp.json()

    if data.get("code") != "Ok":
        raise ValueError(f"OSRM error: {data.get('message', 'Unknown error')}")

    matrix = data.get("distances")
    if not matrix:
        raise ValueError("OSRM returned no distance matrix")

    # Replace None (unreachable segments) with large sentinel
    n = len(points)
    for i in range(n):
        for j in range(n):
            if matrix[i][j] is None:
                matrix[i][j] = 999_999_999

    return matrix


def compute_distance_matrix(points: List[Point]) -> DistanceMatrix:
    """
    Compute NxN distance matrix for a list of (lat, lng) points.

    Tries OSRM first (real road distances). Falls back to haversine
    if OSRM is unavailable — no crash, OR-Tools can still optimize.
    """
    if len(points) < 2:
        raise ValueError("Au moins 2 points requis pour la matrice de distance")

    # ── 1. Try OSRM ───────────────────────────────────────────────────────────
    try:
        matrix = _osrm_matrix(points)
        log.info("Distance matrix computed via OSRM (%d points)", len(points))
        return matrix
    except Exception as e:
        log.warning(
            "OSRM unavailable (%s) — falling back to haversine×%.2f",
            e, TORTUOSITY_FACTOR,
        )

    # ── 2. Fallback: haversine ────────────────────────────────────────────────
    matrix = _haversine_matrix(points)
    log.info(
        "Distance matrix computed via haversine fallback (%d points, factor=%.2f)",
        len(points), TORTUOSITY_FACTOR,
    )
    return matrix
