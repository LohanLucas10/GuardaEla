"""Avisos para os contatos de confiança, com registro de cada tentativa."""
from __future__ import annotations

import enum
import logging
import smtplib
import ssl
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from email.message import EmailMessage
from email.utils import formataddr

from sqlalchemy import select
from sqlalchemy.orm import Session

from config import get_settings
from models import AlertDelivery, AlertDeliveryStatus, EmergencyEvent, TrustedContact, User
from services import telegram
from services.parallel import run_all

logger = logging.getLogger("guardaela.notify")

SMTP_TIMEOUT_SECONDS = 10
FOOTER = (
    "Mensagem automática do GuardaEla.\n"
    "Em risco imediato, ligue 190 (Polícia) ou 180 (Central de Atendimento à Mulher)."
)


class AlertKind(str, enum.Enum):
    initial = "initial"
    checkpoint_missed = "checkpoint_missed"
    escalated = "escalated"
    route_anomaly = "route_anomaly"
    resolved = "resolved"
    duress = "duress"


@dataclass(frozen=True)
class AlertPayload:
    subject: str
    body: str


def tracking_url(event: EmergencyEvent) -> str:
    return f"{get_settings().public_base_url.rstrip('/')}/acompanhar/{event.tracking_token}"


def build_payload(
    kind: AlertKind, user: User, event: EmergencyEvent, extra: str | None = None
) -> AlertPayload:
    name = " ".join(user.name.split())
    link = f"Acompanhe a localização dela aqui:\n{tracking_url(event)}"
    if kind is AlertKind.initial:
        subject = f"GuardaEla: {name} pediu ajuda"
        body = f"{name} ativou o pedido de ajuda e escolheu você como contato de confiança.\n\n{link}"
    elif kind is AlertKind.checkpoint_missed:
        subject = f"GuardaEla: {name} não confirmou que está bem"
        body = f"{name} deveria ter confirmado que está bem e não confirmou. Tente falar com ela.\n\n{link}"
    elif kind is AlertKind.escalated:
        subject = f"GuardaEla URGENTE: {name} não responde"
        body = (
            f"{name} já deixou de confirmar {event.missed_checkpoints} vezes.\n"
            f"Ligue para ela agora e, se não conseguir, acione o 190.\n\n{link}"
        )
    elif kind is AlertKind.route_anomaly:
        subject = f"GuardaEla: Comportamento suspeito no trajeto de {name}"
        body = f"{extra or 'O trajeto mudou de um jeito inesperado.'}\nTente falar com {name}.\n\n{link}"
    elif kind is AlertKind.duress:
        subject = f"GuardaEla URGENTE: {name} foi obrigada a encerrar"
        body = (
            f"{name} usou o PIN de coação. Isso quer dizer que alguém pode estar com ela "
            "e que ela não pode falar.\n\nNÃO ligue e NÃO mande mensagem para ela. "
            f"Ligue 190 e passe a localização do mapa.\n\n{link}"
        )
    else:
        subject = f"GuardaEla: {name} encerrou o pedido de ajuda"
        body = f"{name} encerrou o pedido de ajuda com o PIN dela. A localização foi apagada."
    return AlertPayload(subject=subject, body=f"{body}\n\n{FOOTER}")


def _send_email(to_email: str, payload: AlertPayload) -> bool:
    settings = get_settings()
    if not settings.smtp_host:
        # Nunca dizer que foi quando não foi: ela confia nesse aviso.
        logger.warning("[sem SMTP] não enviado: %s", payload.subject)
        return False

    message = EmailMessage()
    message["Subject"] = payload.subject
    message["From"] = formataddr((settings.smtp_from_name, settings.smtp_from_email))
    message["To"] = to_email
    message.set_content(payload.body)

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=SMTP_TIMEOUT_SECONDS) as smtp:
        if settings.smtp_use_tls:
            smtp.starttls(context=ssl.create_default_context())
        if settings.smtp_user:
            smtp.login(settings.smtp_user, settings.smtp_password)
        smtp.send_message(message)
    return True


def _attempt(channel: str, address: str, payload: AlertPayload, link: str | None) -> str | None:
    """Devolve None se enviou, ou o motivo da falha."""
    try:
        if channel == "telegram":
            telegram.send(address, f"{payload.subject}\n\n{payload.body}", link)
            return None
        if channel == "email":
            return None if _send_email(address, payload) else "O e-mail não foi enviado."
        return "Contato sem Telegram ligado e sem e-mail."
    except Exception as exc:  # noqa: BLE001
        logger.exception("Falha ao enviar alerta por %s", channel)
        return f"{type(exc).__name__}: {exc}"[:500]


def _channels(contact: TrustedContact) -> list[tuple[str, str]]:
    found = []
    if contact.telegram_chat_id and telegram.enabled():
        found.append(("telegram", contact.telegram_chat_id))
    # Sem servidor de e-mail e já com Telegram, tentar só encheria a tela de falhas.
    if contact.email and (get_settings().smtp_host or not found):
        found.append(("email", contact.email))
    return found or [("none", "")]


def _link_for(kind: str, event: EmergencyEvent) -> str | None:
    return None if kind == AlertKind.resolved.value else tracking_url(event)


def broadcast_alert(
    db: Session,
    kind: AlertKind,
    user: User,
    event: EmergencyEvent,
    contacts: Sequence[TrustedContact],
    extra: str | None = None,
) -> list[AlertDelivery]:
    """Avisa todos ao mesmo tempo, por todos os canais. Quem chama é que faz o commit."""
    jobs = [(contact, *way) for contact in contacts for way in _channels(contact)]
    if not jobs:
        return []
    payload = build_payload(kind, user, event, extra)
    link = _link_for(kind.value, event)
    errors = run_all(lambda job: _attempt(job[1], job[2], payload, link), jobs)

    deliveries = [
        AlertDelivery(
            event_id=event.id,
            contact_id=contact.id,
            contact_email=contact.email or "",
            contact_name=contact.name,
            channel=channel,
            kind=kind.value,
            status=AlertDeliveryStatus.failed if error else AlertDeliveryStatus.sent,
            attempts=1,
            last_error=error,
        )
        for (contact, channel, _), error in zip(jobs, errors, strict=True)
    ]
    db.add_all(deliveries)
    db.flush()
    return deliveries


RETRY_KINDS = (AlertKind.initial.value, AlertKind.escalated.value, AlertKind.duress.value)
RETRY_AFTER = timedelta(seconds=20)


def retry_failed(db: Session) -> int:
    """Tenta de novo os avisos importantes que falharam, enquanto a emergência durar."""
    rows = db.execute(
        select(AlertDelivery)
        .join(EmergencyEvent, EmergencyEvent.id == AlertDelivery.event_id)
        .where(
            AlertDelivery.status == AlertDeliveryStatus.failed,
            AlertDelivery.kind.in_(RETRY_KINDS),
            AlertDelivery.channel != "none",
            AlertDelivery.attempts < get_settings().alert_max_attempts,
            AlertDelivery.updated_at <= datetime.utcnow() - RETRY_AFTER,
            EmergencyEvent.ended_at.is_(None),
        )
    ).scalars().all()
    recovered = 0
    for row in rows:
        contact = db.get(TrustedContact, row.contact_id) if row.contact_id else None
        address = dict(_channels(contact)).get(row.channel) if contact else None
        if not address:
            row.attempts = get_settings().alert_max_attempts
            db.commit()
            continue
        event = row.event
        payload = build_payload(AlertKind(row.kind), event.user, event)
        error = _attempt(row.channel, address, payload, _link_for(row.kind, event))
        row.attempts += 1
        row.last_error = error
        row.updated_at = datetime.utcnow()
        if error is None:
            row.status = AlertDeliveryStatus.sent
            recovered += 1
        db.commit()
    return recovered


def send_test(user: User, contact: TrustedContact) -> dict[str, bool]:
    name = " ".join(user.name.split())
    payload = AlertPayload(
        subject=f"GuardaEla: teste de {name}",
        body=f"Está tudo bem. {name} só está testando se os avisos chegam até você.\n\n{FOOTER}",
    )
    return {
        channel: _attempt(channel, address, payload, None) is None
        for channel, address in _channels(contact)
        if channel != "none"
    }
