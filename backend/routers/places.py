from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Request

from rate_limit import limiter
from schemas import PlaceOut
from security import CurrentUser
from services.routing import PlacesUnavailable, search_places

router = APIRouter(prefix="/places", tags=["places"])


@router.get("/search", response_model=list[PlaceOut])
@limiter.limit("40/minute")
def search(
    request: Request,
    _: CurrentUser,
    q: Annotated[str, Query(min_length=3, max_length=120)],
    lat: Annotated[float | None, Query(ge=-90, le=90)] = None,
    lon: Annotated[float | None, Query(ge=-180, le=180)] = None,
) -> list[PlaceOut]:
    near = (lon, lat) if lat is not None and lon is not None else None
    try:
        return [PlaceOut(**place) for place in search_places(q.strip(), near)]
    except PlacesUnavailable:
        raise HTTPException(
            status_code=503, detail="A busca está fora do ar agora. Dá para marcar o lugar no mapa."
        ) from None
