from __future__ import annotations

import asyncio
import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

from config import get_settings
from rate_limit import limiter
from database import SessionLocal, init_db
from routers import alerts, contacts, emergency, evidence, location
from routers import auth as auth_router
from services.escalation import sweep_missed_checkpoints


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s pid=%(process)d — %(message)s",
)
logger = logging.getLogger("guardaela")
settings = get_settings()


async def _checkpoint_sweeper(interval_seconds: int) -> None:
    while True:
        try:
            with SessionLocal() as db:
                sweep_missed_checkpoints(db)
        except Exception:  # noqa: BLE001
            logger.exception("Falha ao varrer checkpoints")
        await asyncio.sleep(interval_seconds)


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    settings = get_settings()
    task: asyncio.Task[None] | None = None
    if settings.enable_inproc_sweeper:
        task = asyncio.create_task(_checkpoint_sweeper(settings.sweep_interval_seconds))
        logger.info(
            "Sweeper in-process habilitado (intervalo=%ss).",
            settings.sweep_interval_seconds,
        )
    else:
        logger.info("Sweeper in-process desabilitado — use worker externo (worker_sweep.py).")
    logger.info("GuardaEla backend online.")
    try:
        yield
    finally:
        if task is not None:
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass


app = FastAPI(
    title="GuardaEla API",
    description=(
        "API do GuardaEla — ferramenta digital gratuita de segurança para "
        "mulheres em situações de risco durante deslocamentos. Em risco "
        "imediato, ligue 190 ou 180. Este app é um recurso complementar."
    ),
    version="0.1.0",
    lifespan=lifespan,
    docs_url=None if settings.environment.lower() == "production" else "/docs",
    redoc_url=None if settings.environment.lower() == "production" else "/redoc",
    openapi_url=None if settings.environment.lower() == "production" else "/openapi.json",
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)  # type: ignore[arg-type]
app.add_middleware(SlowAPIMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)
if settings.trusted_hosts != ["*"]:
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.trusted_hosts)

app.include_router(auth_router.router)
app.include_router(contacts.router)
app.include_router(emergency.router)
app.include_router(location.router)
app.include_router(alerts.router)
app.include_router(evidence.router)


@app.get("/", tags=["meta"])
def root() -> dict[str, str]:
    return {
        "name": "GuardaEla API",
        "version": "0.1.0",
        "notice": "Em risco imediato, ligue 190 ou 180. Este app é um recurso complementar.",
    }


@app.get("/health", tags=["meta"])
def health() -> dict[str, object]:
    from database import engine
    from pathlib import Path

    db_ok = False
    try:
        with engine.connect() as conn:
            conn.execute(__import__("sqlalchemy").text("SELECT 1"))
        db_ok = True
    except Exception:
        logger.exception("health: DB check failed")

    settings = get_settings()
    media_ok = Path(settings.media_root).exists()

    status = "ok" if db_ok else "degraded"
    if not db_ok or not media_ok:
        logger.warning("health degraded: db=%s media=%s", db_ok, media_ok)
    return {"status": status}


@app.middleware("http")
async def log_requests(request: Request, call_next: object) -> Response:
    t0 = time.perf_counter()
    response: Response = await call_next(request)  # type: ignore[operator]
    ms = (time.perf_counter() - t0) * 1000
    logger.info(
        "%s %s %d %.1fms",
        request.method,
        request.url.path,
        response.status_code,
        ms,
    )
    return response


@app.middleware("http")
async def security_headers(request: Request, call_next: object) -> Response:
    response: Response = await call_next(request)  # type: ignore[operator]
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
    if request.url.path.startswith(("/location/track/", "/evidence/")):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Pragma"] = "no-cache"
    return response
