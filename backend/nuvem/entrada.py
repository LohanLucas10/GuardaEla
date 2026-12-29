"""O mesmo servidor, dentro de um Durable Object da Cloudflare.

O plano gratuito não dorme por falta de uso: enquanto existe uma emergência,
um alarme acorda o objeto a cada 30 segundos para ver quem não confirmou.
"""
from __future__ import annotations

import asyncio
import os
import threading
import time
from typing import Any

os.environ.update(
    ENVIRONMENT="development",  # vira production em _prepara, quando os segredos já chegaram
    DATABASE_URL="sqlite+nuvem://",
    JWT_SECRET="trocado-quando-o-objeto-acorda",
    ENABLE_INPROC_SWEEPER="false",
    TELEGRAM_POLLING="false",
    CLIENT_IP_HEADER="cf-connecting-ip",
    MEDIA_ROOT="/tmp/media",
    EVIDENCE_AUDIO_MAX_BYTES=str(10 * 1024 * 1024),
)

import anyio.to_thread  # noqa: E402
import js  # noqa: E402
from pyodide.ffi import run_sync  # noqa: E402
from workers import DurableObject, Response, WorkerEntrypoint, asgi  # noqa: E402

import banco  # noqa: E402  registra o dialeto antes de o database.py abrir a conexão
import rede  # noqa: E402,F401  troca o caminho do httpx


async def _aqui_mesmo(func: Any, *args: Any, **_: Any) -> Any:
    return func(*args)


# Sem threads: o que o FastAPI mandaria para uma roda aqui. As chamadas de rede
# esperam com run_sync, que solta o objeto para atender os outros pedidos.
anyio.to_thread.run_sync = _aqui_mesmo


class _TimerNaHora(threading.Timer):
    """O limite de tentativas usa um Timer só para limpar contadores vencidos."""

    def start(self) -> None:
        self.function(*self.args, **self.kwargs)

    def is_alive(self) -> bool:
        return False


threading.Timer = _TimerNaHora  # type: ignore[misc]

import main  # noqa: E402
from config import Settings, get_settings  # noqa: E402
from database import SessionLocal, init_db  # noqa: E402
from services import media, parallel, telegram  # noqa: E402
from services.escalation import sweep_missed_checkpoints  # noqa: E402

INTERVALO_MS = 30_000
ATIVAS = "SELECT 1 FROM emergency_events WHERE ended_at IS NULL AND status <> 'resolved' LIMIT 1"


def _juntos(work: Any, jobs: Any) -> list[Any]:
    async def um(job: Any) -> Any:
        return work(job)

    async def todos() -> list[Any]:
        return await asyncio.gather(*(um(j) for j in jobs))

    return run_sync(todos())


async def app(scope: Any, receive: Any, send: Any) -> None:
    if scope["type"] != "lifespan":  # sem o ciclo do uvicorn: _prepara já fez a parte dele
        await main.app(scope, receive, send)


class Servidor(DurableObject):
    def __init__(self, ctx: Any, env: Any) -> None:
        super().__init__(ctx, env)
        self.pronto = False
        self.tentar_telegram_em = 0.0

    def _prepara(self) -> None:
        banco.sql = self.ctx.storage.sql
        if self.pronto:
            return
        s = get_settings()
        s.public_base_url = str(self.env.ENDERECO)
        s.jwt_secret = str(self.env.JWT_SECRET)
        s.telegram_bot_token = str(getattr(self.env, "TELEGRAM_BOT_TOKEN", None) or "").strip()
        s.telegram_api_url = str(getattr(self.env, "TELEGRAM_API_URL", None) or s.telegram_api_url)
        s.allowed_origins, s.trusted_hosts = [s.public_base_url], [s.public_base_url.split("/")[2]]
        s.environment = "production"
        Settings.validate_security_defaults(s)  # não sobe com configuração insegura
        media.store = banco.Audios()
        media.store.prepara()
        parallel.runner = _juntos
        parallel.sleep = lambda s: run_sync(asyncio.sleep(s))
        banco.roda("CREATE TABLE IF NOT EXISTS ajustes (chave TEXT PRIMARY KEY, valor TEXT)")
        os.makedirs(s.media_root, exist_ok=True)
        init_db()
        self.pronto = True

    def _liga_telegram(self) -> None:
        """Basta pôr o TELEGRAM_BOT_TOKEN no painel: o resto o servidor faz sozinho."""
        s = get_settings()
        if not s.telegram_bot_token or s.telegram_bot_username or time.time() < self.tentar_telegram_em:
            return
        self.tentar_telegram_em = time.time() + 60
        marca = telegram.webhook_secret() + "@" + s.public_base_url
        salvo = dict(banco.roda("SELECT chave, valor FROM ajustes")[1])
        if salvo.get("webhook") == marca:
            s.telegram_bot_username = salvo["robo"]
            return
        try:
            robo = telegram.connect_webhook()
        except Exception as exc:  # noqa: BLE001
            main.logger.warning("Telegram ainda não ligou: %s", exc)
            return
        for par in (("robo", robo), ("webhook", marca)):
            banco.roda("INSERT OR REPLACE INTO ajustes VALUES (?, ?)", par)
        s.telegram_bot_username = robo

    async def _vigia(self) -> None:
        if banco.roda(ATIVAS)[1] and await self.ctx.storage.getAlarm() is None:
            await self.ctx.storage.setAlarm(int(time.time() * 1000) + INTERVALO_MS)

    async def fetch(self, request: Any) -> Any:
        self._prepara()
        self._liga_telegram()
        resposta = await asgi.fetch(app, request, self.env)
        if request.method == "POST":
            await self._vigia()
        return resposta

    async def alarm(self, *_: Any) -> None:
        self._prepara()
        # Marca o próximo antes de trabalhar: um erro aqui não pode parar a vigia.
        await self.ctx.storage.setAlarm(int(time.time() * 1000) + INTERVALO_MS)
        self._liga_telegram()
        try:
            with SessionLocal() as db:
                sweep_missed_checkpoints(db)
        except Exception:  # noqa: BLE001
            main.logger.exception("Falha ao varrer checkpoints")
        if not banco.roda(ATIVAS)[1]:
            await self.ctx.storage.deleteAlarm()


class Default(WorkerEntrypoint):
    """Ninguém entra por aqui: quem fala com o objeto é a porta (porta/porta.js)."""

    async def fetch(self, request: Any) -> Any:
        return Response("Not Found", status=404)
