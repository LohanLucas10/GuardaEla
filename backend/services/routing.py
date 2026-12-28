"""Rota pelas ruas e busca de endereço, com serviços abertos do OpenStreetMap.

O que sai daqui para fora é só coordenada ou texto da busca, sem nome nem conta.
"""
from __future__ import annotations

import json
import logging
import math
from dataclasses import dataclass

import httpx

from config import get_settings
from services.location_analysis import EARTH_RADIUS_M

logger = logging.getLogger("guardaela.routing")

TIMEOUT = httpx.Timeout(8.0, connect=6.0)
Coord = tuple[float, float]  # (longitude, latitude), na ordem do GeoJSON


@dataclass(frozen=True)
class Route:
    coords: list[Coord]
    distance_m: float
    duration_s: float

    def dump(self) -> str:
        return json.dumps(
            {"c": self.coords, "d": self.distance_m, "t": self.duration_s}, separators=(",", ":")
        )

    @staticmethod
    def load(raw: str | None) -> Route | None:
        if not raw:
            return None
        data = json.loads(raw)
        return Route([(c[0], c[1]) for c in data["c"]], data["d"], data["t"])


def _get(url: str, params: dict[str, object]) -> dict | None:
    for attempt in (1, 2):
        try:
            response = httpx.get(
                url,
                params=params,
                timeout=TIMEOUT,
                headers={"User-Agent": get_settings().http_user_agent},
            )
            response.raise_for_status()
            return response.json()
        except httpx.ConnectError:
            if attempt == 2:
                logger.warning("Serviço de mapa fora do ar")
        except (httpx.HTTPError, ValueError) as exc:
            logger.warning("Serviço de mapa indisponível: %s", type(exc).__name__)
            return None
    return None


def fetch_route(mode: str, start: Coord, end: Coord) -> Route | None:
    base = get_settings().routing_url.rstrip("/")
    if not base:
        return None
    pair = ";".join(f"{lon:.6f},{lat:.6f}" for lon, lat in (start, end))
    data = _get(
        f"{base}/routed-{mode}/route/v1/driving/{pair}",
        {"overview": "full", "geometries": "geojson"},
    )
    if not data or data.get("code") != "Ok" or not data.get("routes"):
        return None
    best = data["routes"][0]
    coords = [(round(c[0], 6), round(c[1], 6)) for c in best["geometry"]["coordinates"]]
    if len(coords) < 2:
        return None
    return Route(coords, float(best["distance"]), float(best["duration"]))


def search_places(query: str, near: Coord | None) -> list[dict[str, object]]:
    base = get_settings().geocoding_url.rstrip("/")
    if not base:
        return []
    params: dict[str, object] = {"q": query, "limit": 6}
    if near:
        params |= {"lon": round(near[0], 3), "lat": round(near[1], 3)}
    data = _get(f"{base}/api/", params) or {}
    found = []
    for feature in data.get("features", []):
        info = feature.get("properties", {})
        lon, lat = feature["geometry"]["coordinates"][:2]
        street = " ".join(filter(None, [info.get("street"), info.get("housenumber")]))
        label = info.get("name") or street or info.get("city")
        if not label:
            continue
        parts = [street if street != label else None, info.get("district"), info.get("city"), info.get("state")]
        detail = ", ".join(dict.fromkeys(p for p in parts if p and p != label))
        found.append({"label": label[:200], "detail": detail[:200], "latitude": lat, "longitude": lon})
    return found


def project(route: Route, lat: float, lon: float) -> tuple[float, float]:
    """Distância até a rota e quanto ainda falta por ela, em metros."""
    k = math.cos(math.radians(lat))

    def plane(c: Coord) -> tuple[float, float]:
        return (
            math.radians(c[0] - lon) * k * EARTH_RADIUS_M,
            math.radians(c[1] - lat) * EARTH_RADIUS_M,
        )

    pts = [plane(c) for c in route.coords]
    lengths = [math.dist(a, b) for a, b in zip(pts, pts[1:])]
    remaining = sum(lengths)
    best_off, best_left = math.inf, remaining
    for (ax, ay), (bx, by), size in zip(pts, pts[1:], lengths):
        dx, dy = bx - ax, by - ay
        t = 0.0 if size == 0 else max(0.0, min(1.0, -(ax * dx + ay * dy) / (size * size)))
        off = math.hypot(ax + t * dx, ay + t * dy)
        if off < best_off:
            best_off, best_left = off, remaining - t * size
        remaining -= size
    return best_off, best_left
