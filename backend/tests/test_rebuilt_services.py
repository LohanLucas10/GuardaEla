"""Cobre o que foi refeito depois que os arquivos se perderam."""
from __future__ import annotations

from datetime import datetime, timedelta
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from config import get_settings
from database import SessionLocal
from models import AlertDelivery, Checkpoint, EmergencyEvent
from security import hash_password, verify_password
from services import notify
from services.escalation import sweep_missed_checkpoints
from services.location_analysis import (
    detect_route_deviation,
    detect_stationary,
    distance_to_segment_m,
    haversine_m,
)
from tests.test_critical_flows import create_contact, register_and_authenticate


def start(client: TestClient, headers: dict[str, str]) -> dict:
    response = client.post(
        "/emergency/start",
        headers=headers,
        json={"end_pin": "1234", "checkpoint_interval_minutes": 5},
    )
    assert response.status_code == 201, response.text
    return response.json()


def expire_pending(event_id: int) -> None:
    with SessionLocal() as db:
        db.query(Checkpoint).filter(
            Checkpoint.event_id == event_id, Checkpoint.escalated.is_(False)
        ).update({"expected_at": datetime.utcnow() - timedelta(minutes=1)})
        db.commit()


def test_third_missed_checkpoint_escalates_with_urgent_alert(client: TestClient) -> None:
    headers = register_and_authenticate(client)
    create_contact(client, headers)
    event_id = start(client, headers)["id"]

    for _ in range(3):
        expire_pending(event_id)
        with SessionLocal() as db:
            assert sweep_missed_checkpoints(db) == 1

    with SessionLocal() as db:
        event = db.get(EmergencyEvent, event_id)
        kinds = [d.kind for d in db.query(AlertDelivery).order_by(AlertDelivery.id)]
    assert event.status.value == "escalated"
    assert kinds == ["initial", "checkpoint_missed", "checkpoint_missed", "escalated"]
    # Mesmo escalada, ela ainda consegue encerrar com o PIN.
    assert client.post("/emergency/end", headers=headers, json={"end_pin": "1234"}).status_code == 200


def test_confirmed_checkpoint_is_not_swept(client: TestClient) -> None:
    headers = register_and_authenticate(client)
    create_contact(client, headers)
    start(client, headers)
    assert client.post("/emergency/checkpoint/confirm", headers=headers).status_code == 200
    with SessionLocal() as db:
        assert sweep_missed_checkpoints(db) == 0


def test_wrong_pin_keeps_emergency_running(client: TestClient) -> None:
    headers = register_and_authenticate(client)
    create_contact(client, headers)
    start(client, headers)
    assert client.post("/emergency/end", headers=headers, json={"end_pin": "9999"}).status_code == 401
    assert client.get("/emergency/active", headers=headers).json()["status"] == "active"


def test_dates_leave_the_api_marked_as_utc(client: TestClient) -> None:
    headers = register_and_authenticate(client)
    create_contact(client, headers)
    event = start(client, headers)
    assert event["started_at"].endswith("Z")
    assert event["checkpoints"][0]["expected_at"].endswith("Z")


def test_location_accepts_time_with_timezone(client: TestClient) -> None:
    headers = register_and_authenticate(client)
    create_contact(client, headers)
    start(client, headers)
    response = client.post(
        "/location/update",
        headers=headers,
        json={"latitude": -22.9, "longitude": -43.2, "recorded_at": "2026-01-01T09:00:00-03:00"},
    )
    assert response.status_code == 201, response.text
    assert response.json()["recorded_at"] == "2026-01-01T12:00:00Z"


def test_same_email_with_other_case_is_refused(client: TestClient) -> None:
    register_and_authenticate(client, email="ana@example.com")
    again = client.post(
        "/auth/register",
        json={"name": "Outra Ana", "email": "ANA@example.com", "password": "SenhaSegura123"},
    )
    assert again.status_code == 409


def test_bad_token_is_refused(client: TestClient) -> None:
    assert client.get("/contacts", headers={"Authorization": "Bearer x"}).status_code == 401


def test_production_without_smtp_never_claims_it_was_sent(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "environment", "production")
    assert notify._send_email("a@b.com", notify.AlertPayload("x", "y")) is False


def test_long_passwords_do_not_collide() -> None:
    assert not verify_password("a" * 100, hash_password("a" * 99))


def point(minutes: int, lat: float, lon: float) -> SimpleNamespace:
    return SimpleNamespace(
        latitude=lat, longitude=lon, recorded_at=datetime(2026, 1, 1) + timedelta(minutes=minutes)
    )


def test_distances() -> None:
    # Cristo Redentor até o Pão de Açúcar, perto de 5,7 km em linha reta.
    assert haversine_m(-22.9519, -43.2105, -22.9493, -43.1546) == pytest.approx(5730, rel=0.02)
    assert distance_to_segment_m(-22.90, -43.15, -22.91, -43.20, -22.91, -43.10) == pytest.approx(
        1112, rel=0.02
    )


def test_stationary_only_counts_time_in_the_same_place() -> None:
    walking = [point(i, -22.9 + i * 0.001, -43.2) for i in range(10)]
    stopped = [point(i, -22.9, -43.2) for i in range(6)]
    came_back = [point(0, -22.9, -43.2), point(3, -22.95, -43.2), point(6, -22.9, -43.2)]
    check = {"radius_m": 30, "threshold_seconds": 300}
    assert not detect_stationary(walking, **check).detected
    assert detect_stationary(stopped, **check).detected
    assert not detect_stationary(came_back, **check).detected


def test_deviation_needs_a_destination() -> None:
    event = SimpleNamespace(
        initial_latitude=-22.9, initial_longitude=-43.2, destination_latitude=None, destination_longitude=None
    )
    far = point(0, -23.5, -46.6)
    assert not detect_route_deviation(event, far, deviation_threshold_m=250).detected
    event.destination_latitude, event.destination_longitude = -22.9, -43.1
    assert detect_route_deviation(event, far, deviation_threshold_m=250).detected
    assert not detect_route_deviation(event, point(0, -22.9, -43.15), deviation_threshold_m=250).detected
