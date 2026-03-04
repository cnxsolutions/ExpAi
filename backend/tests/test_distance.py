"""Unit tests — Module 6: Distance Matrix (mocked OSRM)"""
import pytest
from unittest.mock import patch, MagicMock
from app.services.distance_matrix import compute_distance_matrix


def _mock_osrm_response(n: int):
    """Returns a mock OSRM /table response with an NxN distance matrix."""
    matrix = [[abs(i - j) * 1000.0 for j in range(n)] for i in range(n)]
    mock = MagicMock()
    mock.raise_for_status = MagicMock()
    mock.json.return_value = {"code": "Ok", "distances": matrix}
    return mock


@patch("app.services.distance_matrix.httpx.Client")
def test_matrix_shape_5x5(mock_client_cls):
    n = 5
    mock_client_cls.return_value.__enter__.return_value.get.return_value = _mock_osrm_response(n)

    points = [(48.8 + i * 0.01, 2.3 + i * 0.01) for i in range(n)]
    matrix = compute_distance_matrix(points)

    assert len(matrix) == n
    assert all(len(row) == n for row in matrix)


@patch("app.services.distance_matrix.httpx.Client")
def test_diagonal_is_zero(mock_client_cls):
    """Distance from a point to itself should be 0."""
    n = 4
    mock_client_cls.return_value.__enter__.return_value.get.return_value = _mock_osrm_response(n)

    points = [(48.8 + i * 0.01, 2.3) for i in range(n)]
    matrix = compute_distance_matrix(points)
    for i in range(n):
        assert matrix[i][i] == 0.0


def test_raises_with_less_than_2_points():
    with pytest.raises(ValueError, match="At least 2 points"):
        compute_distance_matrix([(48.8, 2.3)])


@patch("app.services.distance_matrix.httpx.Client")
def test_none_values_replaced(mock_client_cls):
    """Unreachable nodes (None) should be replaced with a large number."""
    matrix_with_none = [[0.0, None], [None, 0.0]]
    mock = MagicMock()
    mock.raise_for_status = MagicMock()
    mock.json.return_value = {"code": "Ok", "distances": matrix_with_none}
    mock_client_cls.return_value.__enter__.return_value.get.return_value = mock

    result = compute_distance_matrix([(48.8, 2.3), (48.9, 2.4)])
    assert result[0][1] == 999_999_999
    assert result[1][0] == 999_999_999
