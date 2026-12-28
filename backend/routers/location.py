from datetime import datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from config import get_settings
from database import get_db
from rate_limit import limiter
from models import EmergencyEvent, EmergencyStatus, LocationPoint, TrustedContact
from schemas import LocationPointOut, LocationUpdate, PublicTrackingOut
from security import CurrentUser, DbSession
from routers.emergency import destination_of
from services.location_analysis import NOTHING, detect_stationary
from services.notify import AlertKind, broadcast_alert
from services.route_watch import check_route, near_destination
from services.routing import Route

router = APIRouter(prefix="/location", tags=["location"])
settings = get_settings()

ANOMALY_COOLDOWN = timedelta(minutes=3)


def _active_event_for(user_id: int, db: DbSession) -> EmergencyEvent | None:
    return db.execute(
        select(EmergencyEvent).where(
            EmergencyEvent.user_id == user_id,
            EmergencyEvent.status != EmergencyStatus.resolved,
            EmergencyEvent.ended_at.is_(None),
        )
    ).scalar_one_or_none()


@router.post("/update", response_model=LocationPointOut, status_code=status.HTTP_201_CREATED)
def update_location(payload: LocationUpdate, user: CurrentUser, db: DbSession) -> LocationPointOut:
    event = _active_event_for(user.id, db)
    if event is None:
        raise HTTPException(status_code=404, detail="Nenhuma emergência ativa.")

    point = LocationPoint(
        event_id=event.id,
        latitude=payload.latitude,
        longitude=payload.longitude,
        accuracy_m=payload.accuracy_m,
        # Relógio de celular adiantado não pode criar posição no futuro.
        recorded_at=min(payload.recorded_at or datetime.utcnow(), datetime.utcnow()),
    )
    db.add(point)
    db.commit()

    recent_cutoff = datetime.utcnow() - timedelta(
        seconds=settings.location_stationary_threshold_seconds * 2
    )
    recent_points = (
        db.query(LocationPoint)
        .filter(LocationPoint.event_id == event.id, LocationPoint.recorded_at >= recent_cutoff)
        .order_by(LocationPoint.recorded_at.asc())
        .all()
    )

    anomaly = NOTHING
    # Ponto atrasado, que ficou na fila sem internet, só entra no trajeto.
    newest = not recent_points or recent_points[-1].id == point.id
    if newest and event.duress_at is None and not near_destination(event, point):
        anomaly = check_route(event, point)
        if not anomaly.detected:
            anomaly = detect_stationary(
                recent_points,
                radius_m=settings.location_stationary_radius_meters,
                threshold_seconds=settings.location_stationary_threshold_seconds,
            )

    now = datetime.utcnow()
    can_fire = event.last_anomaly_alert_at is None or (
        now - event.last_anomaly_alert_at >= ANOMALY_COOLDOWN
    )
    if anomaly.detected and can_fire:
        # Atualizando o horário do último alerta para evitar spam
        event.last_anomaly_alert_at = now
        contacts = (
            db.query(TrustedContact)
            .filter(TrustedContact.user_id == user.id)
            .order_by(TrustedContact.priority_order.asc())
            .all()
        )
        broadcast_alert(db, AlertKind.route_anomaly, user, event, contacts, extra=anomaly.reason)

    db.commit()
    db.refresh(point)
    return LocationPointOut.model_validate(point)


@router.get("/track/{token}", response_model=PublicTrackingOut)
@limiter.limit("60/minute")
def public_track(
    request: Request,
    token: str,
    response: Response,
    db: Annotated[Session, Depends(get_db)],
) -> PublicTrackingOut:
    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"
    event = db.execute(
        select(EmergencyEvent).where(EmergencyEvent.tracking_token == token)
    ).scalar_one_or_none()
    if event is None:
        raise HTTPException(status_code=404, detail="Rastreamento indisponível.")

    if event.status == EmergencyStatus.resolved or event.ended_at is not None:
        return PublicTrackingOut(
            active=False,
            status=event.status.value,
            started_at=event.started_at,
            last_point=None,
            user_name=None,
        )

    points = (
        db.query(LocationPoint)
        .filter(LocationPoint.event_id == event.id)
        .order_by(LocationPoint.recorded_at.desc())
        .limit(500)
        .all()
    )
    last = points[0] if points else None
    route = Route.load(event.route_json)
    return PublicTrackingOut(
        active=True,
        status=event.status.value,
        started_at=event.started_at,
        last_point=LocationPointOut.model_validate(last) if last else None,
        user_name=event.user.name,
        duress=event.duress_at is not None,
        missed_checkpoints=event.missed_checkpoints,
        destination=destination_of(event),
        trail=[(p.longitude, p.latitude) for p in reversed(points)],
        route=route.coords if route else [],
    )
