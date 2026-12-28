"""Checkpoints: agenda o próximo, confirma, e age quando um passa do horário."""
from __future__ import annotations

import logging
import os
import socket
import uuid
from datetime import datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from config import get_settings
from models import Checkpoint, EmergencyEvent, EmergencyStatus, TrustedContact
from services.notify import AlertKind, broadcast_alert, retry_failed
from services.worker_lock import acquire_lock, release_lock

logger = logging.getLogger("guardaela.escalation")

LOCK_NAME = "checkpoint-sweep"
LOCK_TTL_SECONDS = 120


def schedule_next_checkpoint(db: Session, event: EmergencyEvent) -> Checkpoint:
    checkpoint = Checkpoint(
        event_id=event.id,
        expected_at=datetime.utcnow() + timedelta(minutes=event.checkpoint_interval_minutes),
    )
    db.add(checkpoint)
    db.flush()
    return checkpoint


def confirm_latest_checkpoint(db: Session, event: EmergencyEvent) -> Checkpoint | None:
    checkpoint = db.execute(
        select(Checkpoint)
        .where(
            Checkpoint.event_id == event.id,
            Checkpoint.confirmed_at.is_(None),
            Checkpoint.escalated.is_(False),
        )
        .order_by(Checkpoint.expected_at.asc())
        .limit(1)
    ).scalar_one_or_none()
    if checkpoint is None:
        return None
    # Condicional para não confirmar algo que a varredura acabou de marcar.
    done = db.execute(
        update(Checkpoint)
        .where(
            Checkpoint.id == checkpoint.id,
            Checkpoint.confirmed_at.is_(None),
            Checkpoint.escalated.is_(False),
        )
        .values(confirmed_at=datetime.utcnow())
        .execution_options(synchronize_session=False)
    )
    if done.rowcount != 1:
        return None
    db.refresh(checkpoint)
    return checkpoint


def _claim(db: Session, checkpoint_id: int) -> bool:
    claimed = db.execute(
        update(Checkpoint)
        .where(
            Checkpoint.id == checkpoint_id,
            Checkpoint.escalated.is_(False),
            Checkpoint.confirmed_at.is_(None),
        )
        .values(escalated=True)
        .execution_options(synchronize_session=False)
    )
    return claimed.rowcount == 1


def _handle_missed(db: Session, checkpoint_id: int, event_id: int) -> bool:
    if not _claim(db, checkpoint_id):
        db.rollback()
        return False

    event = db.get(EmergencyEvent, event_id, populate_existing=True)
    if event is None or event.status == EmergencyStatus.resolved or event.ended_at is not None or event.duress_at:
        db.rollback()
        return False

    event.missed_checkpoints += 1
    kind = AlertKind.checkpoint_missed
    if event.missed_checkpoints >= get_settings().max_checkpoints_before_escalation:
        event.status = EmergencyStatus.escalated
        kind = AlertKind.escalated
    schedule_next_checkpoint(db, event)
    # Grava antes de mandar mensagem: envio lento não pode segurar o banco, e se
    # o processo cair no meio o próximo checkpoint já está marcado.
    db.commit()

    contacts = list(
        db.execute(
            select(TrustedContact)
            .where(TrustedContact.user_id == event.user_id)
            .order_by(TrustedContact.priority_order.asc())
        ).scalars()
    )
    broadcast_alert(db, kind, event.user, event, contacts)
    db.commit()
    return True


def sweep_missed_checkpoints(db: Session, *, use_lock: bool = True) -> int:
    """Processa os checkpoints vencidos e devolve em quantos agiu."""
    holder = f"{socket.gethostname()}:{os.getpid()}:{uuid.uuid4().hex[:8]}"
    if use_lock and not acquire_lock(
        db, LOCK_NAME, ttl_seconds=LOCK_TTL_SECONDS, holder=holder
    ):
        return 0

    acted = 0
    try:
        overdue = db.execute(
            select(Checkpoint.id, Checkpoint.event_id)
            .join(EmergencyEvent, EmergencyEvent.id == Checkpoint.event_id)
            .where(
                Checkpoint.expected_at <= datetime.utcnow(),
                Checkpoint.confirmed_at.is_(None),
                Checkpoint.escalated.is_(False),
                EmergencyEvent.status != EmergencyStatus.resolved,
                EmergencyEvent.ended_at.is_(None),
                EmergencyEvent.duress_at.is_(None),
            )
            .order_by(Checkpoint.expected_at.asc())
        ).all()
        db.commit()
        for checkpoint_id, event_id in overdue:
            try:
                acted += _handle_missed(db, checkpoint_id, event_id)
            except Exception:  # noqa: BLE001  uma usuária não pode travar as outras
                db.rollback()
                logger.exception("Falha ao tratar o checkpoint %s", checkpoint_id)
        try:
            retry_failed(db)
        except Exception:  # noqa: BLE001
            db.rollback()
            logger.exception("Falha ao reenviar avisos")
    finally:
        if use_lock:
            release_lock(db, LOCK_NAME, holder=holder)
    return acted
