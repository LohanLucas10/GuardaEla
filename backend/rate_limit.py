from fastapi import Request
from slowapi import Limiter
from slowapi.util import get_remote_address

from config import get_settings


def client_ip(request: Request) -> str:
    header = get_settings().client_ip_header
    return (header and request.headers.get(header)) or get_remote_address(request)


limiter = Limiter(key_func=client_ip, default_limits=["200/minute"])
