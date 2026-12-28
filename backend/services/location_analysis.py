"""Contas de localização: distância, parada prolongada e desvio de rota."""
from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass

from models import EmergencyEvent, LocationPoint

EARTH_RADIUS_M = 6_371_000.0


@dataclass(frozen=True)
class Anomaly:
    detected: bool
    reason: str | None = None


NOTHING = Anomaly(detected=False)


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_RADIUS_M * math.asin(min(1.0, math.sqrt(a)))


def distance_to_segment_m(
    lat: float, lon: float, lat_a: float, lon_a: float, lat_b: float, lon_b: float
) -> float:
    """Distância do ponto ao trecho A-B, num plano local. Serve bem dentro de uma cidade."""
    k = math.cos(math.radians(lat_a))

    def plane(la: float, lo: float) -> tuple[float, float]:
        return (
            math.radians(lo - lon_a) * k * EARTH_RADIUS_M,
            math.radians(la - lat_a) * EARTH_RADIUS_M,
        )

    px, py = plane(lat, lon)
    bx, by = plane(lat_b, lon_b)
    length2 = bx * bx + by * by
    t = 0.0 if length2 == 0 else max(0.0, min(1.0, (px * bx + py * by) / length2))
    return math.hypot(px - t * bx, py - t * by)


def detect_stationary(
    points: Sequence[LocationPoint], *, radius_m: float, threshold_seconds: int
) -> Anomaly:
    """Olha do ponto mais novo para trás enquanto ela ainda está no mesmo lugar."""
    if len(points) < 2:
        return NOTHING
    last = points[-1]
    since = last
    for point in reversed(points[:-1]):
        gap = haversine_m(last.latitude, last.longitude, point.latitude, point.longitude)
        if gap > radius_m:
            break
        since = point
    stopped = (last.recorded_at - since.recorded_at).total_seconds()
    if stopped < threshold_seconds:
        return NOTHING
    return Anomaly(True, f"Parada no mesmo lugar há {int(stopped // 60)} minutos.")


def detect_route_deviation(
    event: EmergencyEvent, point: LocationPoint, *, deviation_threshold_m: float
) -> Anomaly:
    """Compara com a linha reta entre a saída e o destino.

    Rua não é linha reta, então isto erra em trajeto comprido. Quando houver uma
    rota de verdade, é ela que tem que entrar aqui.
    """
    ends = (
        event.initial_latitude,
        event.initial_longitude,
        event.destination_latitude,
        event.destination_longitude,
    )
    if any(value is None for value in ends):
        return NOTHING
    away = distance_to_segment_m(point.latitude, point.longitude, *ends)  # type: ignore[arg-type]
    if away <= deviation_threshold_m:
        return NOTHING
    return Anomaly(True, f"Está a cerca de {round(away / 50) * 50} metros do caminho esperado.")
