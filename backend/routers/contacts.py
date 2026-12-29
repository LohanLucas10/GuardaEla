from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select

from config import get_settings
from models import TrustedContact
from schemas import ContactCreate, ContactOut, ContactTestOut, ContactUpdate
from security import CurrentUser, DbSession
from rate_limit import limiter
from services import notify, telegram

router = APIRouter(prefix="/contacts", tags=["contacts"])
settings = get_settings()


def _out(contact: TrustedContact) -> ContactOut:
    return ContactOut(
        id=contact.id,
        name=contact.name,
        phone=contact.phone,
        email=contact.email,
        priority_order=contact.priority_order,
        email_ready=bool(contact.email and get_settings().smtp_host),
        telegram_linked=contact.telegram_chat_id is not None,
        telegram_invite_url=telegram.invite_url(contact),
    )


@router.get("", response_model=list[ContactOut])
def list_contacts(user: CurrentUser, db: DbSession) -> list[ContactOut]:
    rows = db.execute(
        select(TrustedContact)
        .where(TrustedContact.user_id == user.id)
        .order_by(TrustedContact.priority_order.asc())
    ).scalars().all()
    return [_out(r) for r in rows]


@router.post("", response_model=ContactOut, status_code=status.HTTP_201_CREATED)
def create_contact(payload: ContactCreate, user: CurrentUser, db: DbSession) -> ContactOut:
    total = db.query(TrustedContact).filter(TrustedContact.user_id == user.id).count()
    if total >= settings.max_trusted_contacts:
        raise HTTPException(
            status_code=400,
            detail=f"Máximo de {settings.max_trusted_contacts} contatos atingido.",
        )

    contact = TrustedContact(
        user_id=user.id,
        name=payload.name.strip(),
        phone=payload.phone.strip(),
        email=payload.email.lower() if payload.email else None,
        priority_order=payload.priority_order,
    )
    db.add(contact)
    db.commit()
    db.refresh(contact)
    return _out(contact)


@router.put("/{contact_id}", response_model=ContactOut)
def update_contact(
    contact_id: int,
    payload: ContactUpdate,
    user: CurrentUser,
    db: DbSession,
) -> ContactOut:
    contact = db.get(TrustedContact, contact_id)
    if contact is None or contact.user_id != user.id:
        raise HTTPException(status_code=404, detail="Contato não encontrado.")

    if payload.name is not None:
        contact.name = payload.name.strip()
    if payload.phone is not None:
        contact.phone = payload.phone.strip()
    if payload.email is not None:
        contact.email = payload.email.lower()
    if payload.priority_order is not None:
        contact.priority_order = payload.priority_order

    db.commit()
    db.refresh(contact)
    return _out(contact)


@router.delete("/{contact_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_contact(contact_id: int, user: CurrentUser, db: DbSession) -> None:
    contact = db.get(TrustedContact, contact_id)
    if contact is None or contact.user_id != user.id:
        raise HTTPException(status_code=404, detail="Contato não encontrado.")
    db.delete(contact)
    db.commit()


@router.post("/{contact_id}/test", response_model=ContactTestOut)
@limiter.limit("5/minute")
def test_contact(request: Request, contact_id: int, user: CurrentUser, db: DbSession) -> ContactTestOut:
    """Manda uma mensagem de teste, para ela saber hoje se vai funcionar no dia."""
    contact = db.get(TrustedContact, contact_id)
    if contact is None or contact.user_id != user.id:
        raise HTTPException(status_code=404, detail="Contato não encontrado.")
    return ContactTestOut(**notify.send_test(user, contact))
