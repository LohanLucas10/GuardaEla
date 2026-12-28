"""Trava simples no banco para dois processos não varrerem ao mesmo tempo."""
from __future__ import annotations

from datetime import datetime, timedelta

from sqlalchemy import delete, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from models import WorkerLock


def acquire_lock(db: Session, name: str, *, ttl_seconds: int, holder: str) -> bool:
    now = datetime.utcnow()
    expires = now + timedelta(seconds=ttl_seconds)

    taken = db.execute(
        update(WorkerLock)
        .where(WorkerLock.name == name, WorkerLock.expires_at <= now)
        .values(holder=holder, acquired_at=now, expires_at=expires)
        .execution_options(synchronize_session=False)
    )
    if taken.rowcount == 1:
        db.commit()
        db.expire_all()
        return True

    db.add(WorkerLock(name=name, holder=holder, acquired_at=now, expires_at=expires))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return False
    return True


def release_lock(db: Session, name: str, *, holder: str) -> None:
    db.execute(delete(WorkerLock).where(WorkerLock.name == name, WorkerLock.holder == holder))
    db.commit()
