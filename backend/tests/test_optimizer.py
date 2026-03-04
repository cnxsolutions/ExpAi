"""Unit tests — Module 7: OR-Tools optimizer"""
import pytest
from datetime import time
from app.services.optimizer import optimize_route


def make_simple_matrix(n: int) -> list:
    """Creates a trivial NxN distance matrix with distance = |i-j| * 1000m."""
    return [[abs(i - j) * 1000 for j in range(n)] for i in range(n)]


def make_open_time_windows(n: int):
    """Default open time windows for all nodes."""
    return [(time(0, 0), time(23, 59))] * n


def test_all_points_in_result():
    """All non-depot points must appear exactly once in the result."""
    n = 6  # 1 depot + 5 stops
    matrix = make_simple_matrix(n)
    windows = make_open_time_windows(n)

    ordered, _ = optimize_route(matrix, windows, depot_index=0)

    assert len(ordered) == 5
    assert sorted(ordered) == [1, 2, 3, 4, 5]


def test_total_distance_positive():
    n = 5
    matrix = make_simple_matrix(n)
    windows = make_open_time_windows(n)

    _, total = optimize_route(matrix, windows, depot_index=0)
    assert total > 0


def test_ten_points_completes():
    n = 11  # 1 depot + 10 stops
    matrix = make_simple_matrix(n)
    windows = make_open_time_windows(n)

    ordered, total = optimize_route(matrix, windows, depot_index=0)
    assert len(ordered) == 10
    assert total >= 0


def test_time_window_respected_simple():
    """
    With a forced time window that makes stop 1 only reachable after 3h,
    the solver should still include it.
    """
    n = 4
    matrix = make_simple_matrix(n)
    windows = [
        (time(0, 0), time(23, 59)),   # depot
        (time(15, 0), time(18, 0)),   # stop 1: afternoon only
        (time(8, 0), time(18, 0)),    # stop 2
        (time(8, 0), time(18, 0)),    # stop 3
    ]
    ordered, _ = optimize_route(matrix, windows, depot_index=0)
    assert 1 in ordered
    assert 2 in ordered
    assert 3 in ordered
