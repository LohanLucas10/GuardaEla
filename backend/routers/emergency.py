
import secrets
from datetime import datetime
from typing import cast

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select

from config import get_settings
from rate_limit import limiter
from models import (
    AlertDelivery,
    AlertDeliveryStatus,
    EmergencyEvent,
    EmergencyStatus,
    LocationPoint,
    TrustedContact,
)
from schemas import (
    AlertDeliveryDetailOut,
    AlertDeliverySummary,
    CheckpointOut,
    EmergencyEnd,
    EmergencyOut,
    EmergencyStart,
    PlaceOut,
)
from security import CurrentUser, DbSession, hash_password, verify_password
from services.escalation import confirm_latest_checkpoint, schedule_next_checkpoint
from services.notify import AlertKind, broadcast_alert, tracking_url
from services.route_watch import plan_route
from services.routing import Route

router = APIRouter(prefix="/emergency", tags=["emergency"])
settings = get_settings()


def destination_of(event: EmergencyEvent) -> PlaceOut | None:
    if event.destination_latitude is None or event.destination_longitude is None:
        return None
    return PlaceOut(
        label=event.destination_label or "Destino",
        detail="",
        latitude=event.destination_latitude,
        longitude=event.destination_longitude,
    )


def _summarize_deliveries(deliveries: list[AlertDelivery]) -> AlertDeliverySummary:
    deliveries = [d for d in deliveries if d.kind != AlertKind.duress.value]
    summary = AlertDeliverySummary(total=len(deliveries))
    last: datetime | None = None
    for d in deliveries:
        if d.status == AlertDeliveryStatus.sent:
            summary.sent += 1
        elif d.status == AlertDeliveryStatus.failed:
            summary.failed += 1
        elif d.status == AlertDeliveryStatus.pending:
            summary.pending += 1
        elif d.status == AlertDeliveryStatus.retrying:
            summary.retrying += 1
        if last is None or d.updated_at > last:
            last = d.updated_at
    summary.last_attempt_at = last
    return summary


def _serialize(event: EmergencyEvent) -> EmergencyOut:
    # Sob coação, tudo que o celular mostra diz que acabou.
    hidden = event.duress_at is not None and event.ended_at is None
    ordered = sorted(event.checkpoints, key=lambda c: c.expected_at)
    route = Route.load(event.route_json)
    return EmergencyOut(
        id=event.id,
        started_at=event.started_at,
        ended_at=event.duress_at if event.duress_at else event.ended_at,
        status=EmergencyStatus.resolved.value if hidden else event.status.value,
        tracking_token=event.tracking_token,
        tracking_url=tracking_url(event),
        destination=destination_of(event),
        route=route.coords if route and not hidden else [],
        route_distance_m=route.distance_m if route else None,
        route_duration_s=route.duration_s if route else None,
        checkpoint_interval_minutes=event.checkpoint_interval_minutes,
        missed_checkpoints=event.missed_checkpoints,
        checkpoints=[CheckpointOut.model_validate(c) for c in ordered],
        alert_deliveries=_summarize_deliveries(list(event.alert_deliveries)),
        keep_sharing=hidden,
    )


def _active_event(db: DbSession, user_id: int) -> EmergencyEvent | None:
    return db.execute(
        select(EmergencyEvent).where(
            EmergencyEvent.user_id == user_id,
            EmergencyEvent.status != EmergencyStatus.resolved,
            EmergencyEvent.ended_at.is_(None),
        )
    ).scalar_one_or_none()


@router.post("/start", response_model=EmergencyOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("3/minute")
def start_emergency(request: Request, payload: EmergencyStart, user: CurrentUser, db: DbSession) -> EmergencyOut:
    running = _active_event(db, user.id)
    if running is not None and running.duress_at is None:
        raise HTTPException(status_code=409, detail="Já existe uma emergência ativa.")

    if payload.end_pin:
        end_pin_hash, duress_pin_hash = hash_password(payload.end_pin), None
    elif user.pin_hash:
        end_pin_hash, duress_pin_hash = user.pin_hash, user.duress_pin_hash
    else:
        raise HTTPException(status_code=400, detail="Cadastre os seus PINs antes de ativar.")

    contacts = (
        db.query(TrustedContact)
        .filter(TrustedContact.user_id == user.id)
        .order_by(TrustedContact.priority_order.asc())
        .all()
    )
    if not contacts:
        raise HTTPException(
            status_code=400,
            detail="Cadastre ao menos um contato de confiança antes de ativar a emergência.",
        )

    if running is not None:
        # Ela pediu ajuda de novo depois de uma coação: a nova substitui a antiga.
        running.status = EmergencyStatus.resolved
        running.ended_at = datetime.utcnow()

    event = EmergencyEvent(
        user_id=user.id,
        tracking_token=secrets.token_urlsafe(24),
        end_pin_hash=end_pin_hash,
        duress_pin_hash=duress_pin_hash,
        checkpoint_interval_minutes=payload.checkpoint_interval_minutes,
        initial_latitude=payload.initial_latitude,
        initial_longitude=payload.initial_longitude,
        destination_latitude=payload.destination_latitude,
        destination_longitude=payload.destination_longitude,
        destination_label=payload.destination_label,
        travel_mode=payload.travel_mode,
    )
    db.add(event)
    db.flush()

    if payload.initial_latitude is not None and payload.initial_longitude is not None:
        db.add(
            LocationPoint(
                event_id=event.id,
                latitude=payload.initial_latitude,
                longitude=payload.initial_longitude,
            )
        )

    schedule_next_checkpoint(db, event)
    db.commit()
    # O pedido já está salvo. Avisar vem antes de calcular rota, que pode demorar.
    broadcast_alert(db, AlertKind.initial, user, event, contacts)
    db.commit()
    plan_route(event)
    db.commit()
    db.refresh(event)
    return _serialize(event)


@router.get("/active", response_model=EmergencyOut | None)
def get_active(user: CurrentUser, db: DbSession) -> EmergencyOut | None:
    event = _active_event(db, user.id)
    return _serialize(event) if event and event.duress_at is None else None


@router.get("/silent")
def silent(user: CurrentUser, db: DbSession) -> dict[str, bool]:
    """Só a área protegida do app pergunta isto, depois do PIN verdadeiro."""
    event = _active_event(db, user.id)
    return {"active": event is not None and event.duress_at is not None}


@router.post("/end", response_model=EmergencyOut)
@limiter.limit("5/minute")
def end_emergency(request: Request, payload: EmergencyEnd, user: CurrentUser, db: DbSession) -> EmergencyOut:
    event = _active_event(db, user.id)
    if event is None:
        raise HTTPException(status_code=404, detail="Nenhuma emergência ativa.")

    contacts = (
        db.query(TrustedContact)
        .filter(TrustedContact.user_id == user.id)
        .order_by(TrustedContact.priority_order.asc())
        .all()
    )

    is_end = verify_password(payload.end_pin, event.end_pin_hash)
    is_duress = event.duress_pin_hash is not None and verify_password(
        payload.end_pin, event.duress_pin_hash
    )
    if is_duress:
        if event.duress_at is None:
            event.duress_at = datetime.utcnow()
            db.commit()
            broadcast_alert(db, AlertKind.duress, user, event, contacts)
            db.commit()
            db.refresh(event)
        return _serialize(event)
    if not is_end:
        raise HTTPException(status_code=401, detail="PIN inválido.")

    event.status = EmergencyStatus.resolved
    event.ended_at = datetime.utcnow()

    # Some tudo que diz por onde ela andou, inclusive o destino.
    for point in list(event.location_points):
        db.delete(point)
    event.route_json = None
    event.destination_label = None
    for field in ("initial", "destination"):
        setattr(event, f"{field}_latitude", None)
        setattr(event, f"{field}_longitude", None)
    broadcast_alert(db, AlertKind.resolved, user, event, contacts)
    db.commit()
    db.refresh(event)
    return _serialize(event)


@router.post("/checkpoint/confirm", response_model=EmergencyOut)
def confirm_checkpoint(user: CurrentUser, db: DbSession) -> EmergencyOut:
    event = _active_event(db, user.id)
    if event is None or event.duress_at is not None:
        raise HTTPException(status_code=404, detail="Nenhuma emergência ativa.")

    confirmed = confirm_latest_checkpoint(db, event)
    if confirmed is None:
        raise HTTPException(status_code=400, detail="Nenhum checkpoint pendente.")

    schedule_next_checkpoint(db, event)
    db.commit()
    db.refresh(event)
    return _serialize(cast(EmergencyEvent, event))


@router.get(
    "/{event_id}/alert-deliveries",
    response_model=list[AlertDeliveryDetailOut],
)
def list_alert_deliveries(
    event_id: int, user: CurrentUser, db: DbSession
) -> list[AlertDeliveryDetailOut]:
    event = db.get(EmergencyEvent, event_id)
    if event is None or event.user_id != user.id:
        raise HTTPException(status_code=404, detail="Emergência não encontrada.")

    rows = (
        db.query(AlertDelivery)
        .filter(AlertDelivery.event_id == event_id, AlertDelivery.kind != AlertKind.duress.value)
        .order_by(AlertDelivery.created_at.asc())
        .all()
    )
    return [AlertDeliveryDetailOut.model_validate(r) for r in rows]


@router.get("/history", response_model=list[EmergencyOut])
def history(user: CurrentUser, db: DbSession) -> list[EmergencyOut]:
    rows = (
        db.execute(
            select(EmergencyEvent)
            .where(EmergencyEvent.user_id == user.id)
            .order_by(EmergencyEvent.started_at.desc())
        )
        .scalars()
        .all()
    )
    return [_serialize(r) for r in rows]
