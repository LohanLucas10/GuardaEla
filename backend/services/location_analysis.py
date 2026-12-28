"""Contas de localização: distância e parada prolongada."""
from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass

from models import LocationPoint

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
