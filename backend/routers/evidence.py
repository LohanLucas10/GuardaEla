import re
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import select

from config import get_settings
from models import EmergencyEvent, EvidenceRecord
from schemas import EvidenceCreate, EvidenceOut
from security import CurrentUser, DbSession

router = APIRouter(prefix="/evidence", tags=["evidence"])

_EXT_RE = re.compile(r"^[a-z0-9]{1,5}$")

_DANGEROUS_MAGIC: list[bytes] = [
    b"\x7fELF",       # ELF binary
    b"MZ",            # PE/DOS executable
    b"PK\x03\x04",    # ZIP or archive payload
    b"<!DOCTYPE",     # HTML
    b"<html",         # HTML
    b"<script",       # JS/HTML
    b"<?php",         # PHP
]


def _is_safe_audio_bytes(data: bytes) -> bool:
    header = data[:16].lower()
    return not any(header.startswith(sig.lower()) for sig in _DANGEROUS_MAGIC)


def _safe_extension(filename: str | None, mime: str | None) -> str:
    if filename:
        suffix = Path(filename).suffix.lstrip(".").lower()
        if _EXT_RE.match(suffix):
            return suffix
    if mime:
        guess = mime.split("/", 1)[-1].split(";")[0].strip().lower()
        if _EXT_RE.match(guess):
            return guess
    return "m4a"


def _safe_media_path(path_value: str) -> Path:
    media_root = Path(get_settings().media_root).resolve()
    path = Path(path_value).resolve()
    if path != media_root and media_root not in path.parents:
        raise HTTPException(status_code=404, detail="Audio nao encontrado.")
    return path


@router.get("", response_model=list[EvidenceOut])
def list_evidence(user: CurrentUser, db: DbSession) -> list[EvidenceOut]:
    rows = (
        db.execute(
            select(EvidenceRecord)
            .where(EvidenceRecord.user_id == user.id)
            .order_by(EvidenceRecord.occurred_at.desc())
        )
        .scalars()
        .all()
    )
    return [EvidenceOut.model_validate(r) for r in rows]


@router.post("", response_model=EvidenceOut, status_code=status.HTTP_201_CREATED)
def create_evidence(payload: EvidenceCreate, user: CurrentUser, db: DbSession) -> EvidenceOut:
    if payload.event_id is not None:
        event = db.get(EmergencyEvent, payload.event_id)
        if event is None or event.user_id != user.id:
            raise HTTPException(status_code=404, detail="Evento nao encontrado.")

    record = EvidenceRecord(
        user_id=user.id,
        event_id=payload.event_id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        occurred_at=payload.occurred_at,
        location_description=payload.location_description.strip(),
        has_audio=payload.has_audio,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return EvidenceOut.model_validate(record)


@router.get("/{record_id}", response_model=EvidenceOut)
def get_evidence(record_id: int, user: CurrentUser, db: DbSession) -> EvidenceOut:
    record = db.get(EvidenceRecord, record_id)
    if record is None or record.user_id != user.id:
        raise HTTPException(status_code=404, detail="Registro nao encontrado.")
    return EvidenceOut.model_validate(record)


@router.delete("/{record_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_evidence(record_id: int, user: CurrentUser, db: DbSession) -> None:
    record = db.get(EvidenceRecord, record_id)
    if record is None or record.user_id != user.id:
        raise HTTPException(status_code=404, detail="Registro nao encontrado.")
    if record.audio_path:
        _safe_media_path(record.audio_path).unlink(missing_ok=True)
    db.delete(record)
    db.commit()


@router.get("/{record_id}/audio")
def get_evidence_audio(record_id: int, user: CurrentUser, db: DbSession) -> FileResponse:
    record = db.get(EvidenceRecord, record_id)
    if record is None or record.user_id != user.id:
        raise HTTPException(status_code=404, detail="Registro nao encontrado.")
    if not record.audio_path:
        raise HTTPException(status_code=404, detail="Audio nao encontrado.")

    path = _safe_media_path(record.audio_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Audio nao encontrado.")

    return FileResponse(
        path=path,
        media_type=record.audio_mime or "application/octet-stream",
        filename=path.name,
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.post("/{record_id}/audio", response_model=EvidenceOut)
async def upload_evidence_audio(
    record_id: int,
    user: CurrentUser,
    db: DbSession,
    audio: UploadFile | None = File(default=None),
    file: UploadFile | None = File(default=None),
) -> EvidenceOut:
    record = db.get(EvidenceRecord, record_id)
    if record is None or record.user_id != user.id:
        raise HTTPException(status_code=404, detail="Registro nao encontrado.")

    upload = audio or file
    if upload is None:
        raise HTTPException(status_code=422, detail="Arquivo de audio e obrigatorio.")

    settings = get_settings()
    mime = (upload.content_type or "").lower()
    if not mime.startswith(settings.evidence_audio_allowed_mime_prefix):
        raise HTTPException(status_code=400, detail="Tipo de arquivo nao suportado. Envie audio.")

    payload = await upload.read(settings.evidence_audio_max_bytes + 1)
    if len(payload) > settings.evidence_audio_max_bytes:
        raise HTTPException(status_code=413, detail="Audio excede o tamanho maximo permitido.")
    if len(payload) == 0:
        raise HTTPException(status_code=400, detail="Audio vazio.")
    if not _is_safe_audio_bytes(payload):
        raise HTTPException(status_code=400, detail="Formato de arquivo nao permitido.")

    ext = _safe_extension(upload.filename, mime)
    target_dir = Path(settings.media_root) / "evidence" / str(user.id)
    target_dir.mkdir(parents=True, exist_ok=True)
    target = target_dir / f"{record.id}.{ext}"

    if record.audio_path and record.audio_path != str(target):
        _safe_media_path(record.audio_path).unlink(missing_ok=True)

    target.write_bytes(payload)

    record.audio_path = str(target)
    record.audio_size_bytes = len(payload)
    record.audio_mime = mime
    record.has_audio = True
    db.add(record)
    db.commit()
    db.refresh(record)
    return EvidenceOut.model_validate(record)
