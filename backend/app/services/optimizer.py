"""
Module 7 — Optimisation OR-Tools VRPTW
Input:
  - distance_matrix: NxN (meters)
  - time_windows: list of (start_seconds, end_seconds) per stop
  - depot_index: index of depot point in the matrix

Output:
  - ordered list of indices (excluding depot)
  - total distance in meters

Single vehicle. YAGNI.
"""

from typing import List, Tuple
from datetime import time

from ortools.constraint_solver import pywrapcp, routing_enums_pb2

TimeWindow = Tuple[int, int]  # (start_seconds, end_seconds)


def _time_to_seconds(t) -> int:
    """Convert datetime.time, 'HH:MM', 'HH:MM:SS' string, or plain int to seconds."""
    if isinstance(t, int):
        return t  # already seconds
    if isinstance(t, float):
        return int(t)
    if isinstance(t, str):
        parts = t.split(":")
        return int(parts[0]) * 3600 + int(parts[1]) * 60 + (int(parts[2]) if len(parts) > 2 else 0)
    # datetime.time object
    return t.hour * 3600 + t.minute * 60


def optimize_route(
    distance_matrix: List[List[float]],
    time_windows: List[Tuple],
    depot_index: int = 0,
) -> Tuple[List[int], int]:
    """
    Solves a single-vehicle VRPTW using Google OR-Tools.

    Args:
        distance_matrix: NxN matrix in meters (depot included at depot_index)
        time_windows: one (start, end) per node — can be seconds (int), time obj, or HH:MM str
        depot_index: index of the depot in the matrix

    Returns:
        (ordered_indices, total_distance_meters)
        ordered_indices excludes depot, ready to map back to colis

    Raises:
        RuntimeError: if solver finds no solution
    """
    n = len(distance_matrix)

    # Convert to integer meters (OR-Tools works with integers)
    int_matrix = [[int(d) for d in row] for row in distance_matrix]

    # Normalize time windows to seconds (handles int/str/time.time objects)
    tw_seconds: List[TimeWindow] = [
        (_time_to_seconds(start), _time_to_seconds(end))
        for start, end in time_windows
    ]

    # --- OR-Tools setup ---
    manager = pywrapcp.RoutingIndexManager(n, 1, depot_index)
    routing = pywrapcp.RoutingModel(manager)

    # Distance callback
    def distance_callback(from_idx: int, to_idx: int) -> int:
        from_node = manager.IndexToNode(from_idx)
        to_node = manager.IndexToNode(to_idx)
        return int_matrix[from_node][to_node]

    transit_callback_index = routing.RegisterTransitCallback(distance_callback)
    routing.SetArcCostEvaluatorOfAllVehicles(transit_callback_index)

    # Time dimension for time windows
    # Speed assumption: ~40 km/h → 1 meter ≈ 0.09 seconds → use distance as proxy for time
    # In production: use OSRM duration matrix instead
    time_callback_index = routing.RegisterTransitCallback(
        lambda from_idx, to_idx: int(distance_callback(from_idx, to_idx) / 8)  # ~28 km/h average
    )

    routing.AddDimension(
        time_callback_index,
        slack_max=86400,       # Allow waiting up to 24h (windows open at 8h, vehicle starts at 0)
        capacity=86400,        # 24h total window
        fix_start_cumul_to_zero=True,
        name="Time",
    )

    time_dimension = routing.GetDimensionOrDie("Time")

    for i in range(n):
        idx = manager.NodeToIndex(i)
        time_dimension.CumulVar(idx).SetRange(tw_seconds[i][0], tw_seconds[i][1])

    # Solver parameters
    search_params = pywrapcp.DefaultRoutingSearchParameters()
    search_params.first_solution_strategy = (
        routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    )
    search_params.local_search_metaheuristic = (
        routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    )
    search_params.time_limit.seconds = 10  # Max optimization time

    solution = routing.SolveWithParameters(search_params)

    if not solution:
        raise RuntimeError("OR-Tools: No solution found. Check time windows and distance matrix.")

    # Extract route
    ordered_indices: List[int] = []
    total_distance: int = 0

    index = routing.Start(0)
    route_nodes = []
    
    while not routing.IsEnd(index):
        node = manager.IndexToNode(index)
        route_nodes.append(node)
        if node != depot_index:
            ordered_indices.append(node)
        index = solution.Value(routing.NextVar(index))
        
    # Append the final return to depot
    route_nodes.append(manager.IndexToNode(index))

    # Calculate exact distance from the original matrix
    total_distance = sum(
        int_matrix[route_nodes[i]][route_nodes[i+1]]
        for i in range(len(route_nodes) - 1)
    )

    return ordered_indices, total_distance
