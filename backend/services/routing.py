"""Rota pelas ruas e busca de endereço, com serviços abertos do OpenStreetMap.

O que sai daqui para fora é só coordenada ou texto da busca, sem nome nem conta.
"""
from __future__ import annotations

import json
import logging
import math
import threading
import time
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

import httpx

from config import get_settings
from services import parallel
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


def _get(url: str, params: dict[str, object]) -> Any:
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
        except (httpx.ConnectError, httpx.ConnectTimeout):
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


class PlacesUnavailable(Exception):
    """Diferente de não achar nada: aqui o serviço é que não respondeu."""


def _from_photon(query: str, near: Coord | None) -> list[dict[str, object]] | None:
    base = get_settings().geocoding_url.rstrip("/")
    if not base:
        return None
    params: dict[str, object] = {"q": query, "limit": 6}
    if near:
        params |= {"lon": round(near[0], 2), "lat": round(near[1], 2)}
    data = _get(f"{base}/api/", params)
    if data is None:
        return None
    found = []
    for feature in data.get("features", []):
        info = feature.get("properties", {})
        lon, lat = feature["geometry"]["coordinates"][:2]
        street = " ".join(filter(None, [info.get("street"), info.get("housenumber")]))
        label = info.get("name") or street or info.get("city")
        parts = [street, info.get("district"), info.get("city"), info.get("state")]
        found.append(_place(label, parts, lat, lon))
    return [place for place in found if place]


_fallback_lock = threading.Lock()
_fallback_last = -10.0


def _from_nominatim(query: str, near: Coord | None) -> list[dict[str, object]] | None:
    global _fallback_last
    base = get_settings().geocoding_fallback_url.rstrip("/")
    if not base:
        return None
    params: dict[str, object] = {
        "q": query, "format": "jsonv2", "addressdetails": 1, "limit": 6,
        "countrycodes": "br", "accept-language": "pt-BR",
    }
    if near:
        lon, lat = round(near[0], 1), round(near[1], 1)
        params["viewbox"] = f"{lon - 0.4},{lat + 0.4},{lon + 0.4},{lat - 0.4}"
    with _fallback_lock:  # uma por segundo, somando todo mundo: cada busca reserva a sua vez
        now = time.monotonic()
        turn = max(now, _fallback_last + 1.1)
        _fallback_last = turn
    if turn > now:
        parallel.sleep(turn - now)
    data = _get(f"{base}/search", params)
    if data is None:
        return None
    found = []
    for item in data:
        info = item.get("address", {})
        street = " ".join(filter(None, [info.get("road"), info.get("house_number")]))
        city = info.get("city") or info.get("town") or info.get("municipality")
        parts = [street, info.get("suburb"), city, info.get("state")]
        found.append(_place(item.get("name") or street or city, parts, float(item["lat"]), float(item["lon"])))
    return [place for place in found if place]


def _place(label: str | None, parts: list[str | None], lat: float, lon: float) -> dict[str, object] | None:
    if not label:
        return None
    detail = ", ".join(dict.fromkeys(p for p in parts if p and p != label))
    return {"label": label[:200], "detail": detail[:200], "latitude": lat, "longitude": lon}


@lru_cache(maxsize=512)
def _search(query: str, near: Coord | None) -> tuple[dict[str, object], ...]:
    for source in (_from_photon, _from_nominatim):
        found = source(query, near)
        if found:
            return tuple(found)
    if found is None:
        raise PlacesUnavailable  # exceção não entra no cache, então dá para tentar de novo
    return ()


def search_places(query: str, near: Coord | None) -> list[dict[str, object]]:
    rough = (round(near[0], 1), round(near[1], 1)) if near else None
    return list(_search(" ".join(query.lower().split()), rough))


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
