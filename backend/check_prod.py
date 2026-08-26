"""Checklist de produção — python -m check_prod

Sai com código 1 se algum item CRÍTICO falhar.
Avisos não bloqueiam, mas são impressos.
"""
from __future__ import annotations

import os
import sys
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

# Carrega .env antes de qualquer checagem
_env_file = Path(__file__).parent / ".env"
if _env_file.exists():
    for _line in _env_file.read_text(encoding="utf-8").splitlines():
        _line = _line.strip()
        if _line and not _line.startswith("#") and "=" in _line:
            _k, _v = _line.split("=", 1)
            os.environ[_k.strip()] = _v.strip()


@dataclass
class Result:
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    ok: list[str] = field(default_factory=list)

    def error(self, msg: str) -> None:
        self.errors.append(msg)

    def warn(self, msg: str) -> None:
        self.warnings.append(msg)

    def good(self, msg: str) -> None:
        self.ok.append(msg)

    def print_report(self) -> None:
        for m in self.ok:
            print(f"  OK  {m}")
        for m in self.warnings:
            print(f" WARN {m}")
        for m in self.errors:
            print(f" FAIL {m}")
        print()
        status = "PASS" if not self.errors else "FAIL"
        total = len(self.ok) + len(self.warnings) + len(self.errors)
        print(f"[{status}] {len(self.ok)} ok / {len(self.warnings)} warn / {len(self.errors)} error — {total} checks")


def check_jwt(r: Result) -> None:
    try:
        from config import get_settings
        s = get_settings()
        secret = s.jwt_secret
        if secret == "change-me-in-production":
            r.error("JWT_SECRET é o valor padrão — mude antes de produção")
        elif len(secret) < 32:
            r.warn(f"JWT_SECRET tem {len(secret)} chars — recomendado ≥ 32")
        else:
            r.good(f"JWT_SECRET configurado ({len(secret)} chars)")
        if s.jwt_expires_minutes > 60 * 24 * 7:
            r.warn(f"JWT expira em {s.jwt_expires_minutes} min (>7d) — reduza para produção")
        else:
            r.good(f"JWT expiry: {s.jwt_expires_minutes} min")
    except Exception as e:
        r.warn(f"Não foi possível ler settings: {e}")


def check_smtp(r: Result) -> None:
    try:
        from config import get_settings
        s = get_settings()
        host = s.smtp_host
        user = s.smtp_user
        pwd = s.smtp_password
    except Exception:
        host = os.environ.get("SMTP_HOST", "")
        user = os.environ.get("SMTP_USER", "")
        pwd = os.environ.get("SMTP_PASSWORD", "")
    if not host:
        r.error("SMTP_HOST não configurado — alertas não serão enviados")
    elif not user or not pwd:
        r.warn("SMTP_HOST configurado mas SMTP_USER/SMTP_PASSWORD ausentes")
    else:
        r.good(f"SMTP configurado ({host})")


def check_database(r: Result) -> None:
    url = os.environ.get("DATABASE_URL", "sqlite:///./guardaela.db")
    if url.startswith("sqlite"):
        r.warn("DATABASE_URL usa SQLite — sem suporte a múltiplas instâncias; use Postgres em produção")
    else:
        r.good(f"DATABASE_URL usa {url.split(':')[0]}")

    try:
        import sqlalchemy
        engine = sqlalchemy.create_engine(url)
        with engine.connect() as conn:
            conn.execute(sqlalchemy.text("SELECT 1"))
        r.good("Conexão ao banco: ok")
    except Exception as e:
        r.error(f"Conexão ao banco falhou: {e}")


def check_media(r: Result) -> None:
    root = os.environ.get("MEDIA_ROOT", "./media")
    p = Path(root)
    if not p.exists():
        try:
            p.mkdir(parents=True, exist_ok=True)
            r.warn(f"MEDIA_ROOT {root} não existia — criado agora")
        except Exception as e:
            r.error(f"MEDIA_ROOT {root} não existe e não pode ser criado: {e}")
            return
    try:
        tmp = tempfile.NamedTemporaryFile(dir=p, delete=True)
        tmp.close()
        r.good(f"MEDIA_ROOT {root} existe e tem permissão de escrita")
    except Exception as e:
        r.error(f"MEDIA_ROOT {root} sem permissão de escrita: {e}")


def check_sweeper(r: Result) -> None:
    enabled = os.environ.get("ENABLE_INPROC_SWEEPER", "true").lower()
    if enabled in ("true", "1", "yes"):
        r.warn("ENABLE_INPROC_SWEEPER=true — sweeper in-process ativo; use worker_sweep.py externo em produção multi-instância")
    else:
        r.good("ENABLE_INPROC_SWEEPER=false — sweeper externo esperado")


def check_public_url(r: Result) -> None:
    url = os.environ.get("PUBLIC_BASE_URL", "http://localhost:8000")
    if "localhost" in url or "127.0.0.1" in url:
        r.warn(f"PUBLIC_BASE_URL aponta para localhost ({url}) — links de rastreamento não funcionarão externamente")
    else:
        r.good(f"PUBLIC_BASE_URL: {url}")


def main(argv: list[str] | None = None) -> int:
    print("GuardaEla — checklist de produção\n")
    r = Result()
    check_jwt(r)
    check_smtp(r)
    check_database(r)
    check_media(r)
    check_sweeper(r)
    check_public_url(r)
    r.print_report()
    return 1 if r.errors else 0


if __name__ == "__main__":
    sys.exit(main())
