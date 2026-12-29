"""O Telegram chama aqui quando um contato aceita o convite. Só vale com o segredo combinado."""
import hmac
from typing import Any

from fastapi import APIRouter, Header, HTTPException

from services import telegram

router = APIRouter(prefix="/telegram", tags=["telegram"], include_in_schema=False)


@router.post("/webhook")
def webhook(
    update: dict[str, Any],
    x_telegram_bot_api_secret_token: str = Header(default=""),
) -> dict[str, bool]:
    expected = telegram.webhook_secret()
    if not telegram.enabled() or not hmac.compare_digest(
        x_telegram_bot_api_secret_token.encode(), expected.encode()
    ):
        raise HTTPException(status_code=404, detail="Not Found")
    try:
        telegram.handle_update(update)
    except Exception:  # noqa: BLE001  se devolver erro, o Telegram repete a mesma mensagem
        telegram.logger.exception("Falha ao tratar mensagem do Telegram")
    return {"ok": True}
