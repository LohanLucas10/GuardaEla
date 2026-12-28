from fastapi import APIRouter, HTTPException, Request

from models import User
from rate_limit import limiter
from schemas import MeOut, PinCheck, PinCheckOut, PinsUpdate
from security import CurrentUser, DbSession, hash_password, verify_password

router = APIRouter(prefix="/me", tags=["me"])


def _out(user: User) -> MeOut:
    return MeOut(
        id=user.id,
        name=user.name,
        email=user.email,
        created_at=user.created_at,
        pins_ready=bool(user.pin_hash and user.duress_pin_hash),
    )


@router.get("", response_model=MeOut)
def me(user: CurrentUser) -> MeOut:
    return _out(user)


@router.put("/pins", response_model=MeOut)
@limiter.limit("5/minute")
def set_pins(request: Request, payload: PinsUpdate, user: CurrentUser, db: DbSession) -> MeOut:
    if not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Senha incorreta.")
    user.pin_hash = hash_password(payload.pin)
    user.duress_pin_hash = hash_password(payload.duress_pin)
    db.commit()
    return _out(user)


@router.post("/pins/check", response_model=PinCheckOut)
@limiter.limit("6/minute")
def check_pin(request: Request, payload: PinCheck, user: CurrentUser) -> PinCheckOut:
    if user.pin_hash and verify_password(payload.pin, user.pin_hash):
        return PinCheckOut(result="ok")
    if user.duress_pin_hash and verify_password(payload.pin, user.duress_pin_hash):
        return PinCheckOut(result="duress")
    return PinCheckOut(result="wrong")
