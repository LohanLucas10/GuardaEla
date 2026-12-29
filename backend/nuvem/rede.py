"""O httpx de sempre, saindo pelo fetch da Cloudflare.

Pelo caminho normal ele abriria um socket e faria o TLS dentro do WebAssembly,
o que gasta todo o tempo de processamento do plano gratuito.
"""
from __future__ import annotations

from typing import Any

import httpx
import js
from pyodide.ffi import JsException, run_sync, to_js

PULA = {"host", "content-length", "connection", "accept-encoding", "transfer-encoding"}


async def _busca(request: httpx.Request, limite: float) -> tuple[int, list[tuple[str, str]], bytes]:
    corpo = request.read()
    opcoes: dict[str, Any] = {
        "method": request.method,
        "headers": {k: v for k, v in request.headers.items() if k.lower() not in PULA},
        "signal": js.AbortSignal.timeout(int(limite * 1000)),
    }
    if corpo:
        opcoes["body"] = corpo
    r = await js.fetch(str(request.url), to_js(opcoes, dict_converter=js.Object.fromEntries))
    dados = await r.arrayBuffer()
    nomes = ("content-type", "retry-after")
    return r.status, [(n, r.headers.get(n)) for n in nomes if r.headers.get(n)], dados.to_bytes()


class Transporte(httpx.BaseTransport):
    def __init__(self, *_: Any, **__: Any) -> None: ...

    def handle_request(self, request: httpx.Request) -> httpx.Response:
        prazo = request.extensions.get("timeout", {}).get("read") or 10
        try:
            status, headers, dados = run_sync(_busca(request, prazo))
        except JsException as exc:
            if "Timeout" in str(getattr(exc, "name", "")) or "timeout" in str(exc).lower():
                raise httpx.ReadTimeout("tempo esgotado", request=request) from None
            raise httpx.ConnectError("sem resposta", request=request) from None
        return httpx.Response(status, headers=headers, content=dados, request=request)


httpx._client.HTTPTransport = Transporte  # type: ignore[attr-defined,misc]
