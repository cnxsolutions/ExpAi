"""Unit tests — Module 4: Geocoder (mocked HTTP + DB)"""
import pytest
from unittest.mock import MagicMock, patch


def _make_mock_db(cached_entry=None):
    """Returns a mock SQLAlchemy session."""
    db = MagicMock()
    q = db.query.return_value.filter.return_value
    q.first.return_value = cached_entry
    return db


@patch("app.services.geocoder.httpx.Client")
def test_cache_miss_calls_api(mock_client_cls):
    from app.services.geocoder import geocode

    # No cache hit
    db = _make_mock_db(cached_entry=None)

    # Mock Nominatim response
    mock_resp = MagicMock()
    mock_resp.raise_for_status = MagicMock()
    mock_resp.json.return_value = [{"lat": "48.8566", "lon": "2.3522"}]
    mock_client_cls.return_value.__enter__.return_value.get.return_value = mock_resp

    lat, lng = geocode("12 rue de la Paix, 75001 Paris, France", db)
    assert abs(lat - 48.8566) < 0.001
    assert abs(lng - 2.3522) < 0.001
    # Should have stored to cache
    db.add.assert_called_once()
    db.commit.assert_called_once()


def test_cache_hit_skips_api():
    from app.services.geocoder import geocode
    from app.models.geocache import Geocache

    # Cache hit
    cached = MagicMock(spec=Geocache)
    cached.lat = 48.8566
    cached.lng = 2.3522
    db = _make_mock_db(cached_entry=cached)

    lat, lng = geocode("12 rue de la Paix, 75001 Paris, France", db)
    assert lat == 48.8566
    assert lng == 2.3522
    # Should NOT call any external API
    db.add.assert_not_called()
    db.commit.assert_not_called()


@patch("app.services.geocoder.httpx.Client")
def test_geocoding_empty_result_raises(mock_client_cls):
    from app.services.geocoder import geocode

    db = _make_mock_db(cached_entry=None)
    mock_resp = MagicMock()
    mock_resp.raise_for_status = MagicMock()
    mock_resp.json.return_value = []  # Empty result = address not found
    mock_client_cls.return_value.__enter__.return_value.get.return_value = mock_resp

    with pytest.raises(ValueError, match="Geocoding failed"):
        geocode("Adresse Inexistante 99999 NullVille, France", db)
