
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
)
from security import CurrentUser, DbSession, hash_password, verify_password
from services.escalation import confirm_latest_checkpoint, schedule_next_checkpoint
from services.notify import AlertKind, broadcast_alert

router = APIRouter(prefix="/emergency", tags=["emergency"])
settings = get_settings()


def _summarize_deliveries(deliveries: list[AlertDelivery]) -> AlertDeliverySummary:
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
    tracking_url = f"{settings.public_base_url.rstrip('/')}/location/track/{event.tracking_token}"
    ordered = sorted(event.checkpoints, key=lambda c: c.expected_at)
    return EmergencyOut(
        id=event.id,
        started_at=event.started_at,
        ended_at=event.ended_at,
        status=event.status.value,
        tracking_token=event.tracking_token,
        tracking_url=tracking_url,
        checkpoint_interval_minutes=event.checkpoint_interval_minutes,
        missed_checkpoints=event.missed_checkpoints,
        checkpoints=[CheckpointOut.model_validate(c) for c in ordered],
        alert_deliveries=_summarize_deliveries(list(event.alert_deliveries)),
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
    if _active_event(db, user.id) is not None:
        raise HTTPException(status_code=409, detail="Já existe uma emergência ativa.")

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

    event = EmergencyEvent(
        user_id=user.id,
        tracking_token=secrets.token_urlsafe(24),
        end_pin_hash=hash_password(payload.end_pin),
        checkpoint_interval_minutes=payload.checkpoint_interval_minutes,
        initial_latitude=payload.initial_latitude,
        initial_longitude=payload.initial_longitude,
        destination_latitude=payload.destination_latitude,
        destination_longitude=payload.destination_longitude,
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
    broadcast_alert(db, AlertKind.initial, user, event, contacts)
    db.commit()
    db.refresh(event)
    return _serialize(event)


@router.get("/active", response_model=EmergencyOut | None)
def get_active(user: CurrentUser, db: DbSession) -> EmergencyOut | None:
    event = _active_event(db, user.id)
    return _serialize(event) if event else None


@router.post("/end", response_model=EmergencyOut)
@limiter.limit("5/minute")
def end_emergency(request: Request, payload: EmergencyEnd, user: CurrentUser, db: DbSession) -> EmergencyOut:
    event = _active_event(db, user.id)
    if event is None:
        raise HTTPException(status_code=404, detail="Nenhuma emergência ativa.")

    if not verify_password(payload.end_pin, event.end_pin_hash):
        raise HTTPException(status_code=401, detail="PIN inválido.")

    event.status = EmergencyStatus.resolved
    event.ended_at = datetime.utcnow()

    for point in list(event.location_points):
        db.delete(point)

    contacts = (
        db.query(TrustedContact)
        .filter(TrustedContact.user_id == user.id)
        .order_by(TrustedContact.priority_order.asc())
        .all()
    )
    broadcast_alert(db, AlertKind.resolved, user, event, contacts)
    db.commit()
    db.refresh(event)
    return _serialize(event)


@router.post("/checkpoint/confirm", response_model=EmergencyOut)
def confirm_checkpoint(user: CurrentUser, db: DbSession) -> EmergencyOut:
    event = _active_event(db, user.id)
    if event is None:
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
        .filter(AlertDelivery.event_id == event_id)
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
