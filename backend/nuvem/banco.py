"""Liga o SQLAlchemy ao SQLite que mora dentro do Durable Object.

Só o necessário do DB-API. Cada comando é gravado na hora: aqui não existe
BEGIN nem ROLLBACK, então quem desfaz é o próprio código, como já fazia ao
marcar cada checkpoint com um UPDATE condicional.
"""
from __future__ import annotations

from typing import Any

from sqlalchemy.dialects import registry
from sqlalchemy.dialects.sqlite.base import SQLiteDialect
from sqlalchemy.pool import StaticPool

apilevel, threadsafety, paramstyle = "2.0", 1, "qmark"
sqlite_version_info = (3, 45, 0)

sql: Any = None  # ctx.storage.sql, preenchido quando o objeto acorda


class Error(Exception): ...
class DatabaseError(Error): ...
class IntegrityError(DatabaseError): ...
class OperationalError(DatabaseError): ...
class ProgrammingError(DatabaseError): ...
class InterfaceError(Error): ...
class DataError(DatabaseError): ...
class InternalError(DatabaseError): ...
class NotSupportedError(DatabaseError): ...


def _para_js(value: Any) -> Any:
    if isinstance(value, bool):
        return int(value)
    if isinstance(value, (bytes, bytearray, memoryview)):
        from pyodide.ffi import to_js

        return to_js(bytes(value))
    return value


def _de_js(value: Any) -> Any:
    if value is None or isinstance(value, (str, int, float, bytes)):
        return value
    if isinstance(value, memoryview):
        return bytes(value)
    return value.to_bytes()  # ArrayBuffer


def roda(statement: str, params: tuple[Any, ...] = ()) -> tuple[list[str], list[tuple[Any, ...]]]:
    try:
        cursor = sql.exec(statement, *(_para_js(p) for p in params))
        # Tem de ler tudo já: um cursor aberto impede o objeto de gravar.
        rows = cursor.raw().toArray()
        names = list(cursor.columnNames)
    except Exception as exc:
        text = str(exc)
        kind = IntegrityError if "constraint" in text.lower() else OperationalError
        raise kind(text) from None
    return names, [tuple(_de_js(v) for v in row) for row in rows]


class Cursor:
    arraysize = 1

    def __init__(self) -> None:
        self.description: list[tuple[Any, ...]] | None = None
        self.rowcount, self.lastrowid = -1, None
        self._rows: list[tuple[Any, ...]] = []

    def execute(self, statement: str, params: Any = ()) -> Cursor:
        names, self._rows = roda(statement, tuple(params or ()))
        self.description = [(n, None, None, None, None, None, None) for n in names] or None
        if statement.lstrip()[:6].upper() in ("INSERT", "UPDATE", "DELETE"):
            self.rowcount, self.lastrowid = roda("SELECT changes(), last_insert_rowid()")[1][0]
        return self

    def executemany(self, statement: str, many: Any) -> Cursor:
        total = 0
        for params in many:
            total += max(self.execute(statement, params).rowcount, 0)
        self.rowcount = total
        return self

    def fetchone(self) -> tuple[Any, ...] | None:
        return self._rows.pop(0) if self._rows else None

    def fetchmany(self, size: int | None = None) -> list[tuple[Any, ...]]:
        size = size or self.arraysize
        out, self._rows = self._rows[:size], self._rows[size:]
        return out

    def fetchall(self) -> list[tuple[Any, ...]]:
        out, self._rows = self._rows, []
        return out

    def close(self) -> None:
        self._rows = []


class Connection:
    def cursor(self) -> Cursor:
        return Cursor()

    def commit(self) -> None: ...
    def rollback(self) -> None: ...
    def close(self) -> None: ...


def connect(*_: Any, **__: Any) -> Connection:
    return Connection()


class Dialeto(SQLiteDialect):
    driver = "nuvem"
    supports_statement_cache = True

    @classmethod
    def import_dbapi(cls) -> Any:
        import banco

        return banco

    @classmethod
    def get_pool_class(cls, url: Any) -> Any:
        return StaticPool

    def create_connect_args(self, url: Any) -> Any:
        return [], {}

    def _get_server_version_info(self, connection: Any) -> Any:
        return sqlite_version_info

    def get_default_isolation_level(self, dbapi_conn: Any) -> str:
        return "SERIALIZABLE"

    def do_ping(self, dbapi_connection: Any) -> bool:
        return True

    def has_table(self, connection: Any, table_name: str, schema: str | None = None, **kw: Any) -> bool:
        return bool(roda("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table_name,))[1])


registry.register("sqlite.nuvem", "banco", "Dialeto")


class Audios:
    """Áudio em pedaços dentro do banco, porque cada linha aguenta até 2 MB."""

    pedaco = 1_000_000

    def prepara(self) -> None:
        roda("CREATE TABLE IF NOT EXISTS arquivos (nome TEXT, parte INTEGER, dados BLOB, PRIMARY KEY (nome, parte))")

    def save(self, name: str, data: bytes) -> None:
        self.delete(name)
        for i in range(0, len(data), self.pedaco):
            roda("INSERT INTO arquivos VALUES (?, ?, ?)", (name, i // self.pedaco, data[i : i + self.pedaco]))

    def read(self, name: str) -> bytes:
        rows = roda("SELECT dados FROM arquivos WHERE nome = ? ORDER BY parte", (name,))[1]
        if not rows:
            raise FileNotFoundError(name)
        return b"".join(r[0] for r in rows)

    def delete(self, name: str) -> None:
        roda("DELETE FROM arquivos WHERE nome = ?", (name,))
