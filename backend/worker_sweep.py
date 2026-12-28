"""Worker externo do sweeper de checkpoints.

Uso:
    python -m worker_sweep            # roda 1 sweep e sai (cron / k8s job)
    python -m worker_sweep --loop     # loop contínuo respeitando SWEEP_INTERVAL_SECONDS

Idempotente: pode rodar em paralelo com o sweeper in-process (não cria duplicatas)
porque cada checkpoint só é "claimado" via UPDATE atômico.
"""
from __future__ import annotations

import argparse
import logging
import sys
import time

from config import get_settings
from database import SessionLocal, init_db
from services.escalation import sweep_missed_checkpoints

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s worker_sweep — %(message)s",
)
logger = logging.getLogger("guardaela.worker_sweep")
logging.getLogger("httpx").setLevel(logging.WARNING)  # a URL leva o token do Telegram


def run_once() -> int:
    with SessionLocal() as db:
        return sweep_missed_checkpoints(db)


def run_loop(interval_seconds: int) -> None:
    logger.info("Iniciando loop de sweep (intervalo=%ss)", interval_seconds)
    while True:
        try:
            acted = run_once()
            if acted:
                logger.info("Sweep agiu em %d evento(s)", acted)
        except Exception:  # noqa: BLE001
            logger.exception("Falha no sweep")
        time.sleep(interval_seconds)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Sweeper de checkpoints do GuardaEla.")
    parser.add_argument("--loop", action="store_true", help="Executa em loop contínuo.")
    args = parser.parse_args(argv)

    init_db()
    settings = get_settings()

    if args.loop:
        run_loop(settings.sweep_interval_seconds)
        return 0

    acted = run_once()
    logger.info("Sweep one-shot agiu em %d evento(s)", acted)
    return 0


if __name__ == "__main__":
    sys.exit(main())
