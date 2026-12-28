from fastapi import APIRouter, HTTPException

from models import AlertDeliveryStatus, EmergencyEvent, EmergencyStatus, TrustedContact
from schemas import ResendAlertOut
from security import CurrentUser, DbSession
from services.escalation import sweep_missed_checkpoints
from services.notify import AlertKind, broadcast_alert

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.post("/resend", response_model=ResendAlertOut)
def resend_initial_alert(user: CurrentUser, db: DbSession) -> ResendAlertOut:
    event = (
        db.query(EmergencyEvent)
        .filter(
            EmergencyEvent.user_id == user.id,
            EmergencyEvent.status != EmergencyStatus.resolved,
            EmergencyEvent.ended_at.is_(None),
            EmergencyEvent.duress_at.is_(None),
        )
        .first()
    )
    if event is None:
        raise HTTPException(status_code=404, detail="Nenhuma emergência ativa.")

    contacts = (
        db.query(TrustedContact)
        .filter(TrustedContact.user_id == user.id)
        .order_by(TrustedContact.priority_order.asc())
        .all()
    )
    deliveries = broadcast_alert(db, AlertKind.initial, user, event, contacts)
    db.commit()
    # Conta pessoas, não mensagens: quem recebeu por um canal já foi avisado.
    delivered = len({d.contact_id for d in deliveries if d.status == AlertDeliveryStatus.sent})
    return ResendAlertOut(
        delivered=delivered, failed=len(contacts) - delivered, total=len(contacts)
    )


@router.post("/sweep-checkpoints", include_in_schema=False)
def sweep_checkpoints(_: CurrentUser, db: DbSession) -> dict[str, int]:
    """Execução manual do varredor de checkpoints.

    Na produção, um worker agendado deve invocar isso em intervalos curtos.
    """
    acted = sweep_missed_checkpoints(db)
    return {"events_acted": acted}
