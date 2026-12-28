"""Decide se ela saiu do caminho de um jeito que merece alerta.

Sair da rota não basta: gente corta caminho, o GPS pula, o motorista pega outra
rua. Só vira alerta quando ela fica fora por um tempo e, mesmo calculando um
caminho novo dali, está indo para mais longe do destino do que já esteve.
"""
from __future__ import annotations

from config import get_settings
from models import EmergencyEvent, LocationPoint
from services.location_analysis import NOTHING, Anomaly, haversine_m
from services.routing import Route, fetch_route, project


def _straight_m(event: EmergencyEvent, lat: float, lon: float) -> float:
    return haversine_m(lat, lon, event.destination_latitude, event.destination_longitude)  # type: ignore[arg-type]


def plan_route(event: EmergencyEvent) -> None:
    """Chamado uma vez, quando a emergência começa com destino."""
    if None in (event.destination_latitude, event.initial_latitude):
        return
    route = fetch_route(
        event.travel_mode,
        (event.initial_longitude, event.initial_latitude),  # type: ignore[arg-type]
        (event.destination_longitude, event.destination_latitude),  # type: ignore[arg-type]
    )
    event.route_json = route.dump() if route else None
    event.best_remaining_m = (
        route.distance_m
        if route
        else _straight_m(event, event.initial_latitude, event.initial_longitude)  # type: ignore[arg-type]
    )


def near_destination(event: EmergencyEvent, point: LocationPoint) -> bool:
    if event.destination_latitude is None:
        return False
    return _straight_m(event, point.latitude, point.longitude) <= get_settings().arrival_radius_meters


def _moving_away(event: EmergencyEvent, left: float) -> Anomaly:
    extra = left - (event.best_remaining_m if event.best_remaining_m is not None else left)
    event.best_remaining_m = left if extra > 0 else min(left, event.best_remaining_m or left)
    if extra <= get_settings().route_extra_distance_meters:
        return NOTHING
    text = f"{extra / 1000:.1f} km".replace(".", ",") if extra >= 1000 else f"{round(extra / 50) * 50} metros"
    return Anomaly(True, f"Saiu do caminho e já se afastou cerca de {text} do destino.")


def check_route(event: EmergencyEvent, point: LocationPoint) -> Anomaly:
    if event.destination_latitude is None:
        return NOTHING
    settings = get_settings()
    route = Route.load(event.route_json)

    if route is None:
        left = _straight_m(event, point.latitude, point.longitude)
        best = event.best_remaining_m
        if best is None or left < best:
            event.best_remaining_m = left
            return NOTHING
        if left - best <= settings.route_extra_distance_meters:
            return NOTHING
        return _moving_away(event, left)

    off, left = project(route, point.latitude, point.longitude)
    if off <= max(settings.route_deviation_threshold_meters, 1.5 * (point.accuracy_m or 0)):
        event.off_route_since = None
        event.best_remaining_m = min(left, event.best_remaining_m or left)
        return NOTHING

    if event.off_route_since is None:
        event.off_route_since = point.recorded_at
    if (point.recorded_at - event.off_route_since).total_seconds() < settings.route_deviation_sustained_seconds:
        return NOTHING

    event.off_route_since = None
    fresh = fetch_route(
        event.travel_mode,
        (point.longitude, point.latitude),
        (event.destination_longitude, event.destination_latitude),  # type: ignore[arg-type]
    )
    if fresh is None:
        left_straight = _straight_m(event, point.latitude, point.longitude)
        # A rota nunca é mais curta que a linha reta, então isto só erra para menos.
        return _moving_away(event, left_straight) if left_straight > (event.best_remaining_m or 0) else NOTHING
    event.route_json = fresh.dump()
    return _moving_away(event, fresh.distance_m)
