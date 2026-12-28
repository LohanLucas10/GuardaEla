from __future__ import annotations

import os
import shutil
import sys
import tempfile
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

TEST_DB_DIR = Path(tempfile.mkdtemp(prefix="guardaela-tests-"))
os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL", f"sqlite:///{(TEST_DB_DIR / 'guardaela.db').as_posix()}"
)
# Teste não sai para a internet: quem precisa de rota ou Telegram finge um.
os.environ["ROUTING_URL"] = ""
os.environ["GEOCODING_URL"] = ""
os.environ["GEOCODING_FALLBACK_URL"] = ""
os.environ["TELEGRAM_BOT_TOKEN"] = ""
os.environ["JWT_SECRET"] = "guardaela-test-secret"
os.environ["PUBLIC_BASE_URL"] = "http://testserver"
os.environ["SMTP_HOST"] = ""
os.environ["SMTP_USER"] = ""
os.environ["SMTP_PASSWORD"] = ""
os.environ["ENABLE_INPROC_SWEEPER"] = "false"
os.environ["MEDIA_ROOT"] = (TEST_DB_DIR / "media").as_posix()

import models  # noqa: E402,F401
from database import Base, engine  # noqa: E402
from main import app  # noqa: E402


@pytest.fixture(autouse=True)
def reset_database() -> Iterator[None]:
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    shutil.rmtree(TEST_DB_DIR / "media", ignore_errors=True)
    yield
    from rate_limit import limiter
    limiter._limiter.storage.reset()


@pytest.fixture
def client(reset_database: None) -> Iterator[TestClient]:
    with TestClient(app) as test_client:
        yield test_client
