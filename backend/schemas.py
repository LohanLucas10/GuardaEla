from __future__ import annotations

from datetime import datetime, timezone
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    PlainSerializer,
)


def _to_naive_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)


# O banco guarda tudo em UTC e sem fuso. Na saída vai o Z, senão o celular lê
# como hora local e o contador do checkpoint erra três horas no Brasil.
Instant = Annotated[
    datetime,
    AfterValidator(_to_naive_utc),
    PlainSerializer(lambda v: v.isoformat() + "Z", return_type=str, when_used="json"),
]


class SecureBaseModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class UserRegister(SecureBaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class UserLogin(SecureBaseModel):
    email: EmailStr
    password: str


class UserOut(SecureBaseModel):
    model_config = ConfigDict(from_attributes=True, extra="forbid")
    id: int
    name: str
    email: EmailStr
    created_at: Instant


class TokenOut(SecureBaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserOut


class ContactCreate(SecureBaseModel):
    name: str = Field(min_length=1, max_length=120)
    phone: str = Field(min_length=6, max_length=40)
    email: EmailStr
    priority_order: int = Field(ge=1, le=5, default=1)


class ContactUpdate(SecureBaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    phone: str | None = Field(default=None, min_length=6, max_length=40)
    email: EmailStr | None = None
    priority_order: int | None = Field(default=None, ge=1, le=5)


class ContactOut(SecureBaseModel):
    model_config = ConfigDict(from_attributes=True, extra="forbid")
    id: int
    name: str
    phone: str
    email: EmailStr
    priority_order: int


class EmergencyStart(SecureBaseModel):
    end_pin: str = Field(min_length=4, max_length=8, description="PIN para encerrar emergência")
    checkpoint_interval_minutes: Literal[5, 10, 15] = 10
    initial_latitude: float | None = None
    initial_longitude: float | None = None
    destination_latitude: float | None = None
    destination_longitude: float | None = None


class EmergencyEnd(SecureBaseModel):
    end_pin: str


class LocationUpdate(SecureBaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    recorded_at: Instant | None = None


class LocationPointOut(SecureBaseModel):
    model_config = ConfigDict(from_attributes=True, extra="forbid")
    latitude: float
    longitude: float
    recorded_at: Instant


class PublicTrackingOut(SecureBaseModel):
    active: bool
    status: str
    started_at: Instant | None
    last_point: LocationPointOut | None
    user_name: str | None


class CheckpointOut(SecureBaseModel):
    model_config = ConfigDict(from_attributes=True, extra="forbid")
    id: int
    expected_at: Instant
    confirmed_at: Instant | None
    escalated: bool


class AlertDeliverySummary(SecureBaseModel):
    total: int = 0
    sent: int = 0
    failed: int = 0
    pending: int = 0
    retrying: int = 0
    last_attempt_at: Instant | None = None


class AlertDeliveryDetailOut(SecureBaseModel):
    model_config = ConfigDict(from_attributes=True, extra="forbid")
    id: int
    event_id: int
    contact_id: int | None
    contact_email: str
    contact_name: str
    kind: str
    status: str
    attempts: int
    last_error: str | None
    created_at: Instant
    updated_at: Instant


class EmergencyOut(SecureBaseModel):
    model_config = ConfigDict(from_attributes=True, extra="forbid")
    id: int
    started_at: Instant
    ended_at: Instant | None
    status: str
    tracking_token: str
    tracking_url: str
    checkpoint_interval_minutes: int
    missed_checkpoints: int
    checkpoints: list[CheckpointOut] = []
    alert_deliveries: AlertDeliverySummary = AlertDeliverySummary()


class ResendAlertOut(SecureBaseModel):
    delivered: int
    failed: int
    total: int


class EvidenceCreate(SecureBaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(min_length=1)
    occurred_at: Instant
    location_description: str = Field(min_length=1, max_length=500)
    has_audio: bool = False
    event_id: int | None = None


class EvidenceOut(SecureBaseModel):
    model_config = ConfigDict(from_attributes=True, extra="forbid")
    id: int
    title: str
    description: str
    occurred_at: Instant
    location_description: str
    has_audio: bool
    audio_size_bytes: int | None = None
    audio_mime: str | None = None
    event_id: int | None
    created_at: Instant
