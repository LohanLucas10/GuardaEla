"""Avisos para os contatos de confiança, com registro de cada tentativa."""
from __future__ import annotations

import enum
import logging
import smtplib
import ssl
from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from email.message import EmailMessage
from email.utils import formataddr

from sqlalchemy.orm import Session

from config import get_settings
from models import AlertDelivery, AlertDeliveryStatus, EmergencyEvent, TrustedContact, User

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


@dataclass(frozen=True)
class AlertPayload:
    subject: str
    body: str


def tracking_url(event: EmergencyEvent) -> str:
    return f"{get_settings().public_base_url.rstrip('/')}/location/track/{event.tracking_token}"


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
    else:
        subject = f"GuardaEla: {name} encerrou o pedido de ajuda"
        body = f"{name} encerrou o pedido de ajuda com o PIN dela. A localização foi apagada."
    return AlertPayload(subject=subject, body=f"{body}\n\n{FOOTER}")


def _send_email(to_email: str, payload: AlertPayload) -> bool:
    settings = get_settings()
    if not settings.smtp_host:
        if settings.environment.lower() == "production":
            logger.error("SMTP não configurado, o alerta NÃO foi enviado.")
            return False
        logger.info("[sem SMTP, só no log] %s", payload.subject)
        return True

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


def _attempt(to_email: str, payload: AlertPayload) -> str | None:
    """Devolve None se enviou, ou o motivo da falha."""
    try:
        return None if _send_email(to_email, payload) else "O servidor de e-mail não aceitou o envio."
    except Exception as exc:  # noqa: BLE001
        logger.exception("Falha ao enviar alerta")
        return f"{type(exc).__name__}: {exc}"[:500]


def broadcast_alert(
    db: Session,
    kind: AlertKind,
    user: User,
    event: EmergencyEvent,
    contacts: Sequence[TrustedContact],
    extra: str | None = None,
) -> list[AlertDelivery]:
    """Avisa todos ao mesmo tempo. Quem chama é que faz o commit."""
    if not contacts:
        return []
    payload = build_payload(kind, user, event, extra)
    emails = [contact.email for contact in contacts]
    with ThreadPoolExecutor(max_workers=len(emails)) as pool:
        errors = list(pool.map(lambda email: _attempt(email, payload), emails))

    deliveries = [
        AlertDelivery(
            event_id=event.id,
            contact_id=contact.id,
            contact_email=contact.email,
            contact_name=contact.name,
            kind=kind.value,
            status=AlertDeliveryStatus.failed if error else AlertDeliveryStatus.sent,
            attempts=1,
            last_error=error,
        )
        for contact, error in zip(contacts, errors, strict=True)
    ]
    db.add_all(deliveries)
    db.flush()
    return deliveries
