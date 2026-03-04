"""
Geocoder — cache-first geocoding using Supabase geocache table.
No SQLAlchemy needed.
"""
from typing import Tuple

import httpx
from supabase import Client

from app.config import settings


def geocode(adresse_normalisee: str, sb: Client) -> Tuple[float, float]:
    """
    Returns (lat, lng) for a normalized address.
    Checks Supabase geocache table first to avoid redundant API calls.
    Raises ValueError if geocoding fails.
    """
    # 1. Cache lookup
    cached = sb.table("geocache").select("lat, lng").eq(
        "adresse_normalisee", adresse_normalisee
    ).maybe_single().execute()

    if cached and cached.data:
        return float(cached.data["lat"]), float(cached.data["lng"])

    # 2. API call
    lat, lng = _call_geocoding_api(adresse_normalisee)

    # 3. Store in cache (fire-and-forget, non-blocking)
    try:
        sb.table("geocache").insert({
            "adresse_normalisee": adresse_normalisee,
            "lat": lat,
            "lng": lng,
        }).execute()
    except Exception:
        pass  # Cache miss is acceptable

    return lat, lng


def _call_geocoding_api(adresse: str) -> Tuple[float, float]:
    """Dispatches to the configured geocoding provider."""
    if settings.GEOCODING_PROVIDER == "google" and settings.GOOGLE_GEOCODING_KEY:
        return _geocode_google(adresse)
    return _geocode_nominatim(adresse)


def _geocode_nominatim(adresse: str) -> Tuple[float, float]:
    """Free geocoding via Nominatim (OpenStreetMap). Rate limited to 1 req/s."""
    url = "https://nominatim.openstreetmap.org/search"
    params = {"q": adresse, "format": "json", "limit": 1, "countrycodes": "fr"}
    headers = {"User-Agent": "LivrAI/1.0"}

    with httpx.Client(timeout=10.0) as client:
        resp = client.get(url, params=params, headers=headers)
        resp.raise_for_status()
        results = resp.json()

    if not results:
        raise ValueError(f"Geocoding failed for: {adresse}")

    return float(results[0]["lat"]), float(results[0]["lon"])


def _geocode_google(adresse: str) -> Tuple[float, float]:
    """Geocoding via Google Maps Geocoding API."""
    url = "https://maps.googleapis.com/maps/api/geocode/json"
    params = {"address": adresse, "key": settings.GOOGLE_GEOCODING_KEY, "region": "fr"}

    with httpx.Client(timeout=10.0) as client:
        resp = client.get(url, params=params)
        resp.raise_for_status()
        data = resp.json()

    if data["status"] != "OK" or not data["results"]:
        raise ValueError(f"Google geocoding failed for: {adresse} — {data.get('status')}")

    location = data["results"][0]["geometry"]["location"]
    return location["lat"], location["lng"]
