"""Avisos pelo Telegram: de graça, na hora e sem depender do celular dela.

Um robô não pode puxar conversa, então cada contato abre o convite uma vez e
aperta Iniciar. É isso que liga a conversa dele ao cadastro.
"""
from __future__ import annotations

import hashlib
import hmac
import logging
import secrets
import threading

import httpx
from sqlalchemy import select

from config import get_settings
from database import SessionLocal
from models import TrustedContact

logger = logging.getLogger("guardaela.telegram")


def enabled() -> bool:
    settings = get_settings()
    return bool(settings.telegram_bot_token and settings.telegram_bot_username)


def invite_url(contact: TrustedContact) -> str | None:
    if not enabled():
        return None
    return f"https://t.me/{get_settings().telegram_bot_username.lstrip('@')}?start={contact.invite_code}"


def _call(method: str, payload: dict[str, object], timeout: float = 10) -> dict:
    settings = get_settings()
    url = f"{settings.telegram_api_url.rstrip('/')}/bot{settings.telegram_bot_token}/{method}"
    try:
        data = httpx.post(url, json=payload, timeout=timeout).json()
    except (httpx.HTTPError, ValueError) as exc:
        # O texto original traz a URL com o token, por isso só o tipo sai daqui.
        raise RuntimeError(f"Telegram fora do ar ({type(exc).__name__})") from None
    if not data.get("ok"):
        raise RuntimeError(f"Telegram recusou: {data.get('description', 'sem motivo')}")
    return data


def send(chat_id: str, text: str, link: str | None = None) -> None:
    payload: dict[str, object] = {
        "chat_id": chat_id,
        "text": text,
        "link_preview_options": {"is_disabled": True},
    }
    if link and link.startswith("https://"):
        payload["reply_markup"] = {"inline_keyboard": [[{"text": "Abrir o mapa ao vivo", "url": link}]]}
    _call("sendMessage", payload)


def handle_update(update: dict) -> None:
    message = update.get("message") or {}
    chat = message.get("chat") or {}
    text = (message.get("text") or "").strip()
    if chat.get("type") != "private" or not text:
        return
    chat_id = str(chat["id"])

    with SessionLocal() as db:
        if text.startswith("/start"):
            code = text.partition(" ")[2].strip()
            contact = (
                db.execute(
                    select(TrustedContact).where(TrustedContact.invite_code == code)
                ).scalar_one_or_none()
                if code
                else None
            )
            if contact is None:
                reply = "Este convite não vale mais. Peça um novo para quem te convidou."
            else:
                contact.telegram_chat_id = chat_id
                contact.invite_code = secrets.token_urlsafe(16)  # o convite vale uma vez
                db.commit()
                reply = (
                    f"Pronto. {contact.user.name} escolheu você como contato de confiança no GuardaEla.\n\n"
                    "Se ela pedir ajuda, o aviso chega aqui com um mapa para acompanhar. "
                    "Deixe as notificações deste chat ligadas.\n\nPara sair, mande /sair."
                )
        elif text.startswith("/sair"):
            linked = db.execute(
                select(TrustedContact).where(TrustedContact.telegram_chat_id == chat_id)
            ).scalars().all()
            for contact in linked:
                contact.telegram_chat_id = None
            db.commit()
            reply = "Você não vai mais receber avisos por aqui."
        else:
            reply = "Eu só mando avisos. Em risco imediato, ligue 190 ou 180."
    send(chat_id, reply)


def webhook_secret() -> str:
    settings = get_settings()
    return hmac.new(
        settings.jwt_secret.encode(), b"telegram:" + settings.telegram_bot_token.encode(), hashlib.sha256
    ).hexdigest()


def connect_webhook() -> str:
    """Pede ao Telegram para chamar o servidor, e descobre o nome do robô."""
    base = get_settings().public_base_url.rstrip("/")
    name = _call("getMe", {})["result"]["username"]
    _call(
        "setWebhook",
        {
            "url": f"{base}/telegram/webhook",
            "secret_token": webhook_secret(),
            "allowed_updates": ["message"],
        },
    )
    return name


def poll_forever(stop: threading.Event) -> None:
    offset = 0
    while not stop.is_set():
        try:
            data = _call("getUpdates", {"offset": offset, "timeout": 25, "allowed_updates": ["message"]}, 35)
            for update in data["result"]:
                offset = update["update_id"] + 1
                try:
                    handle_update(update)
                except Exception:  # noqa: BLE001
                    logger.exception("Falha ao tratar mensagem do Telegram")
        except Exception as exc:  # noqa: BLE001
            logger.warning("Telegram: %s", exc)
            stop.wait(10)
