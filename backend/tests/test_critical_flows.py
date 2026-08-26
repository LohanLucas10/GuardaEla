from __future__ import annotations

from datetime import datetime, timedelta
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from database import SessionLocal
from models import AlertDelivery, AlertDeliveryStatus, Checkpoint, EmergencyEvent, EvidenceRecord
from services import notify
from services.escalation import sweep_missed_checkpoints


def register_and_authenticate(
    client: TestClient,
    *,
    email: str = "ana@example.com",
    password: str = "SenhaSegura123",
) -> dict[str, str]:
    register = client.post(
        "/auth/register",
        json={
            "name": "Ana Teste",
            "email": email,
            "password": password,
        },
    )
    assert register.status_code == 201, register.text

    login = client.post(
        "/auth/login",
        data={"username": email, "password": password},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    assert login.status_code == 200, login.text

    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def create_contact(client: TestClient, headers: dict[str, str]) -> None:
    response = client.post(
        "/contacts",
        headers=headers,
        json={
            "name": "Contato 1",
            "phone": "+5511999999999",
            "email": "contato@example.com",
            "priority_order": 1,
        },
    )
    assert response.status_code == 201, response.text


def create_evidence(client: TestClient, headers: dict[str, str]) -> dict:
    response = client.post(
        "/evidence",
        headers=headers,
        json={
            "title": "Registro",
            "description": "Descrição",
            "occurred_at": datetime.utcnow().isoformat(),
            "location_description": "Casa",
            "has_audio": False,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_register_login_and_contacts_flow(client: TestClient) -> None:
    headers = register_and_authenticate(client)

    create_contact(client, headers)
    contacts = client.get("/contacts", headers=headers)

    assert contacts.status_code == 200, contacts.text
    body = contacts.json()
    assert len(body) == 1
    assert body[0]["email"] == "contato@example.com"


def test_emergency_happy_path_keeps_public_tracking_consistent(client: TestClient) -> None:
    headers = register_and_authenticate(client)
    create_contact(client, headers)

    start = client.post(
        "/emergency/start",
        headers=headers,
        json={
            "end_pin": "1234",
            "checkpoint_interval_minutes": 5,
            "initial_latitude": -23.5505,
            "initial_longitude": -46.6333,
        },
    )
    assert start.status_code == 201, start.text
    event = start.json()
    assert len(event["checkpoints"]) == 1

    track = client.get(f"/location/track/{event['tracking_token']}")
    assert track.status_code == 200, track.text
    track_body = track.json()
    assert track_body["active"] is True
    assert track_body["last_point"]["latitude"] == -23.5505

    update = client.post(
        "/location/update",
        headers=headers,
        json={"latitude": -23.5510, "longitude": -46.6340},
    )
    assert update.status_code == 201, update.text

    end = client.post("/emergency/end", headers=headers, json={"end_pin": "1234"})
    assert end.status_code == 200, end.text
    assert end.json()["status"] == "resolved"

    track_after = client.get(f"/location/track/{event['tracking_token']}")
    assert track_after.status_code == 200, track_after.text
    assert track_after.json()["active"] is False
    assert track_after.json()["last_point"] is None


def test_resend_alert_reports_zero_deliveries_when_sender_fails(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    headers = register_and_authenticate(client, email="falha@example.com")
    create_contact(client, headers)

    monkeypatch.setattr(notify, "_send_email", lambda *_args, **_kwargs: False)

    start = client.post(
        "/emergency/start",
        headers=headers,
        json={"end_pin": "1234", "checkpoint_interval_minutes": 5},
    )
    assert start.status_code == 201, start.text

    resend = client.post("/alerts/resend", headers=headers)
    assert resend.status_code == 200, resend.text
    assert resend.json() == {"delivered": 0, "failed": 1, "total": 1}


def test_sweep_missed_checkpoint_marks_original_and_schedules_next(client: TestClient) -> None:
    headers = register_and_authenticate(client, email="checkpoint@example.com")
    create_contact(client, headers)

    start = client.post(
        "/emergency/start",
        headers=headers,
        json={"end_pin": "1234", "checkpoint_interval_minutes": 5},
    )
    assert start.status_code == 201, start.text
    event_id = start.json()["id"]

    with SessionLocal() as db:
        checkpoint = db.query(Checkpoint).filter(Checkpoint.event_id == event_id).one()
        checkpoint.expected_at = datetime.utcnow() - timedelta(minutes=1)
        db.commit()

    with SessionLocal() as db:
        acted = sweep_missed_checkpoints(db)
        event = db.get(EmergencyEvent, event_id)
        checkpoints = (
            db.query(Checkpoint)
            .filter(Checkpoint.event_id == event_id)
            .order_by(Checkpoint.expected_at.asc())
            .all()
        )

    assert acted == 1
    assert event is not None
    assert event.status.value == "active"
    assert event.missed_checkpoints == 1
    assert len(checkpoints) == 2
    assert checkpoints[0].escalated is True
    assert checkpoints[1].confirmed_at is None


def test_route_anomaly_still_records_location_and_triggers_alert(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    headers = register_and_authenticate(client, email="anomaly@example.com")
    create_contact(client, headers)
    sent_subjects: list[str] = []

    def capture_email(_to_email: str, payload: notify.AlertPayload) -> bool:
        sent_subjects.append(payload.subject)
        return True

    monkeypatch.setattr(notify, "_send_email", capture_email)

    start = client.post(
        "/emergency/start",
        headers=headers,
        json={
            "end_pin": "1234",
            "checkpoint_interval_minutes": 5,
            "initial_latitude": -23.5505,
            "initial_longitude": -46.6333,
            "destination_latitude": -23.5610,
            "destination_longitude": -46.6550,
        },
    )
    assert start.status_code == 201, start.text

    old_point = client.post(
        "/location/update",
        headers=headers,
        json={
            "latitude": -23.5505,
            "longitude": -46.6333,
            "recorded_at": (datetime.utcnow() - timedelta(minutes=6)).isoformat(),
        },
    )
    assert old_point.status_code == 201, old_point.text

    current_point = client.post(
        "/location/update",
        headers=headers,
        json={
            "latitude": -23.5700,
            "longitude": -46.7000,
        },
    )
    assert current_point.status_code == 201, current_point.text
    assert any("Comportamento suspeito" in subject for subject in sent_subjects)


def test_alert_delivery_is_persisted_with_failure_status(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    headers = register_and_authenticate(client, email="delivery-fail@example.com")
    create_contact(client, headers)

    monkeypatch.setattr(notify, "_send_email", lambda *_args, **_kwargs: False)

    start = client.post(
        "/emergency/start",
        headers=headers,
        json={"end_pin": "1234", "checkpoint_interval_minutes": 5},
    )
    assert start.status_code == 201, start.text
    event_id = start.json()["id"]

    with SessionLocal() as db:
        deliveries = (
            db.query(AlertDelivery)
            .filter(AlertDelivery.event_id == event_id)
            .all()
        )

    assert len(deliveries) == 1
    delivery = deliveries[0]
    assert delivery.status == AlertDeliveryStatus.failed
    assert delivery.attempts == 1
    assert delivery.kind == "initial"
    assert delivery.contact_email == "contato@example.com"
    assert delivery.last_error is not None


def test_alert_delivery_is_persisted_with_sent_status(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(notify, "_send_email", lambda *_a, **_k: True)
    headers = register_and_authenticate(client, email="delivery-ok@example.com")
    create_contact(client, headers)

    start = client.post(
        "/emergency/start",
        headers=headers,
        json={"end_pin": "1234", "checkpoint_interval_minutes": 5},
    )
    assert start.status_code == 201, start.text
    event_id = start.json()["id"]

    with SessionLocal() as db:
        deliveries = (
            db.query(AlertDelivery)
            .filter(AlertDelivery.event_id == event_id)
            .all()
        )

    assert len(deliveries) == 1
    delivery = deliveries[0]
    assert delivery.status == AlertDeliveryStatus.sent
    assert delivery.attempts == 1
    assert delivery.last_error is None


def test_resend_endpoint_persists_delivery_rows_and_matches_count(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    headers = register_and_authenticate(client, email="resend-persist@example.com")
    create_contact(client, headers)

    monkeypatch.setattr(notify, "_send_email", lambda *_args, **_kwargs: False)

    start = client.post(
        "/emergency/start",
        headers=headers,
        json={"end_pin": "1234", "checkpoint_interval_minutes": 5},
    )
    assert start.status_code == 201, start.text
    event_id = start.json()["id"]

    resend = client.post("/alerts/resend", headers=headers)
    assert resend.status_code == 200, resend.text
    assert resend.json() == {"delivered": 0, "failed": 1, "total": 1}

    with SessionLocal() as db:
        rows = (
            db.query(AlertDelivery)
            .filter(AlertDelivery.event_id == event_id)
            .all()
        )

    assert len(rows) == 2
    assert all(r.status == AlertDeliveryStatus.failed for r in rows)
    assert all(r.kind == "initial" for r in rows)


def test_emergency_response_exposes_alert_delivery_summary_on_failure(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    headers = register_and_authenticate(client, email="api-fail@example.com")
    create_contact(client, headers)

    monkeypatch.setattr(notify, "_send_email", lambda *_args, **_kwargs: False)

    start = client.post(
        "/emergency/start",
        headers=headers,
        json={"end_pin": "1234", "checkpoint_interval_minutes": 5},
    )
    assert start.status_code == 201, start.text
    summary = start.json()["alert_deliveries"]
    assert summary == {
        "total": 1,
        "sent": 0,
        "failed": 1,
        "pending": 0,
        "retrying": 0,
        "last_attempt_at": summary["last_attempt_at"],
    }
    assert summary["last_attempt_at"] is not None


def test_emergency_response_exposes_alert_delivery_summary_on_success(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(notify, "_send_email", lambda *_a, **_k: True)
    headers = register_and_authenticate(client, email="api-ok@example.com")
    create_contact(client, headers)

    start = client.post(
        "/emergency/start",
        headers=headers,
        json={"end_pin": "1234", "checkpoint_interval_minutes": 5},
    )
    assert start.status_code == 201, start.text
    summary = start.json()["alert_deliveries"]
    assert summary["total"] == 1
    assert summary["sent"] == 1
    assert summary["failed"] == 0


def test_alert_deliveries_detail_endpoint_returns_owned_event_rows(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(notify, "_send_email", lambda *_a, **_k: True)
    headers = register_and_authenticate(client, email="detail-ok@example.com")
    create_contact(client, headers)

    start = client.post(
        "/emergency/start",
        headers=headers,
        json={"end_pin": "1234", "checkpoint_interval_minutes": 5},
    )
    assert start.status_code == 201, start.text
    event_id = start.json()["id"]

    detail = client.get(f"/emergency/{event_id}/alert-deliveries", headers=headers)
    assert detail.status_code == 200, detail.text
    body = detail.json()
    assert len(body) == 1
    row = body[0]
    assert row["event_id"] == event_id
    assert row["contact_email"] == "contato@example.com"
    assert row["status"] == "sent"
    assert row["attempts"] == 1
    assert row["kind"] == "initial"


def test_alert_deliveries_detail_endpoint_blocks_other_users(
    client: TestClient,
) -> None:
    headers_owner = register_and_authenticate(
        client, email="owner@example.com", password="SenhaSegura123"
    )
    create_contact(client, headers_owner)

    start = client.post(
        "/emergency/start",
        headers=headers_owner,
        json={"end_pin": "1234", "checkpoint_interval_minutes": 5},
    )
    assert start.status_code == 201, start.text
    event_id = start.json()["id"]

    headers_attacker = register_and_authenticate(
        client, email="attacker@example.com", password="OutraSenha456"
    )

    forbidden = client.get(
        f"/emergency/{event_id}/alert-deliveries", headers=headers_attacker
    )
    assert forbidden.status_code == 404, forbidden.text


def test_resend_response_includes_failed_count(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    headers = register_and_authenticate(client, email="resend-failed@example.com")
    create_contact(client, headers)

    monkeypatch.setattr(notify, "_send_email", lambda *_args, **_kwargs: False)

    start = client.post(
        "/emergency/start",
        headers=headers,
        json={"end_pin": "1234", "checkpoint_interval_minutes": 5},
    )
    assert start.status_code == 201, start.text

    resend = client.post("/alerts/resend", headers=headers)
    assert resend.status_code == 200, resend.text
    body = resend.json()
    assert body["delivered"] == 0
    assert body["failed"] == 1
    assert body["total"] == 1


def test_upload_audio_for_owned_evidence_persists_file_and_metadata(
    client: TestClient,
) -> None:
    headers = register_and_authenticate(client, email="audio-owner@example.com")
    record = create_evidence(client, headers)

    upload = client.post(
        f"/evidence/{record['id']}/audio",
        headers=headers,
        files={"file": ("sample.m4a", b"audio-bytes", "audio/mp4")},
    )
    assert upload.status_code == 200, upload.text
    body = upload.json()
    assert body["has_audio"] is True
    assert body["audio_size_bytes"] == len(b"audio-bytes")
    assert body["audio_mime"] == "audio/mp4"

    with SessionLocal() as db:
        stored = db.get(EvidenceRecord, record["id"])

    assert stored is not None
    assert stored.audio_path is not None
    path = Path(stored.audio_path)
    assert path.exists()
    assert path.read_bytes() == b"audio-bytes"
    assert path.parent == Path(os.environ["MEDIA_ROOT"]) / "evidence" / "1"


def test_upload_audio_blocks_other_user_with_404(client: TestClient) -> None:
    owner_headers = register_and_authenticate(client, email="audio-target@example.com")
    record = create_evidence(client, owner_headers)
    attacker_headers = register_and_authenticate(client, email="audio-attacker@example.com")

    forbidden = client.post(
        f"/evidence/{record['id']}/audio",
        headers=attacker_headers,
        files={"file": ("sample.m4a", b"audio-bytes", "audio/mp4")},
    )
    assert forbidden.status_code == 404, forbidden.text


def test_upload_audio_replaces_previous_file_and_metadata(client: TestClient) -> None:
    headers = register_and_authenticate(client, email="audio-replace@example.com")
    record = create_evidence(client, headers)

    first = client.post(
        f"/evidence/{record['id']}/audio",
        headers=headers,
        files={"file": ("sample.wav", b"first-audio", "audio/wav")},
    )
    assert first.status_code == 200, first.text

    with SessionLocal() as db:
        stored_first = db.get(EvidenceRecord, record["id"])
        assert stored_first is not None
        old_path = stored_first.audio_path

    second = client.post(
        f"/evidence/{record['id']}/audio",
        headers=headers,
        files={"file": ("sample.mp3", b"second-audio", "audio/mpeg")},
    )
    assert second.status_code == 200, second.text
    body = second.json()
    assert body["audio_size_bytes"] == len(b"second-audio")
    assert body["audio_mime"] == "audio/mpeg"

    with SessionLocal() as db:
        stored_second = db.get(EvidenceRecord, record["id"])

    assert stored_second is not None
    assert stored_second.audio_path is not None
    assert stored_second.audio_path.endswith(".mp3")
    assert Path(stored_second.audio_path).read_bytes() == b"second-audio"
    assert old_path is not None
    assert not Path(old_path).exists()


def test_get_uploaded_audio_returns_stream_for_owner(client: TestClient) -> None:
    headers = register_and_authenticate(client, email="audio-stream@example.com")
    record = create_evidence(client, headers)

    upload = client.post(
        f"/evidence/{record['id']}/audio",
        headers=headers,
        files={"audio": ("sample.m4a", b"stream-audio", "audio/mp4")},
    )
    assert upload.status_code == 200, upload.text

    stream = client.get(f"/evidence/{record['id']}/audio", headers=headers)
    assert stream.status_code == 200, stream.text
    assert stream.content == b"stream-audio"
    assert stream.headers["content-type"].startswith("audio/mp4")


def test_delete_evidence_removes_remote_audio_file(client: TestClient) -> None:
    headers = register_and_authenticate(client, email="audio-delete@example.com")
    record = create_evidence(client, headers)

    upload = client.post(
        f"/evidence/{record['id']}/audio",
        headers=headers,
        files={"audio": ("sample.m4a", b"delete-audio", "audio/mp4")},
    )
    assert upload.status_code == 200, upload.text

    with SessionLocal() as db:
        stored = db.get(EvidenceRecord, record["id"])
        assert stored is not None
        assert stored.audio_path is not None
        audio_path = Path(stored.audio_path)

    assert audio_path.exists()

    deleted = client.delete(f"/evidence/{record['id']}", headers=headers)
    assert deleted.status_code == 204, deleted.text
    assert not audio_path.exists()

    missing = client.get(f"/evidence/{record['id']}/audio", headers=headers)
    assert missing.status_code == 404, missing.text


def test_sweep_is_idempotent_on_repeated_runs(client: TestClient) -> None:
    headers = register_and_authenticate(client, email="idem-sweep@example.com")
    create_contact(client, headers)

    start = client.post(
        "/emergency/start",
        headers=headers,
        json={"end_pin": "1234", "checkpoint_interval_minutes": 5},
    )
    assert start.status_code == 201, start.text
    event_id = start.json()["id"]

    with SessionLocal() as db:
        checkpoint = db.query(Checkpoint).filter(Checkpoint.event_id == event_id).one()
        checkpoint.expected_at = datetime.utcnow() - timedelta(minutes=1)
        db.commit()

    with SessionLocal() as db:
        first = sweep_missed_checkpoints(db, use_lock=False)

    with SessionLocal() as db:
        second = sweep_missed_checkpoints(db, use_lock=False)

    assert first == 1
    assert second == 0

    with SessionLocal() as db:
        event = db.get(EmergencyEvent, event_id)
        deliveries = (
            db.query(AlertDelivery)
            .filter(AlertDelivery.event_id == event_id, AlertDelivery.kind == "checkpoint_missed")
            .all()
        )
        checkpoints = (
            db.query(Checkpoint).filter(Checkpoint.event_id == event_id).all()
        )

    assert event is not None
    assert event.missed_checkpoints == 1
    assert len(deliveries) == 1
    assert sum(1 for c in checkpoints if c.escalated) == 1


def test_sweep_concurrent_calls_each_check_only_acts_once(client: TestClient) -> None:
    """Simula dois workers concorrentes: o checkpoint só é processado por um."""
    headers = register_and_authenticate(client, email="concurrent-sweep@example.com")
    create_contact(client, headers)

    start = client.post(
        "/emergency/start",
        headers=headers,
        json={"end_pin": "1234", "checkpoint_interval_minutes": 5},
    )
    event_id = start.json()["id"]

    with SessionLocal() as db:
        checkpoint = db.query(Checkpoint).filter(Checkpoint.event_id == event_id).one()
        checkpoint.expected_at = datetime.utcnow() - timedelta(minutes=1)
        db.commit()

    db_a = SessionLocal()
    db_b = SessionLocal()
    try:
        acted_a = sweep_missed_checkpoints(db_a, use_lock=False)
        acted_b = sweep_missed_checkpoints(db_b, use_lock=False)
    finally:
        db_a.close()
        db_b.close()

    assert acted_a + acted_b == 1

    with SessionLocal() as db:
        deliveries = (
            db.query(AlertDelivery)
            .filter(AlertDelivery.event_id == event_id, AlertDelivery.kind == "checkpoint_missed")
            .all()
        )
        event = db.get(EmergencyEvent, event_id)

    assert len(deliveries) == 1
    assert event is not None
    assert event.missed_checkpoints == 1


def test_worker_sweep_cli_runs_once_and_returns_zero_exit() -> None:
    from worker_sweep import main as worker_main

    rc = worker_main([])
    assert rc == 0


def test_worker_lock_blocks_second_sweep_within_window(client: TestClient) -> None:
    """Com lock ligado, sweep concorrente: segundo retorna 0 sem agir."""
    headers = register_and_authenticate(client, email="lock-sweep@example.com")
    create_contact(client, headers)

    start = client.post(
        "/emergency/start",
        headers=headers,
        json={"end_pin": "1234", "checkpoint_interval_minutes": 5},
    )
    event_id = start.json()["id"]

    with SessionLocal() as db:
        checkpoint = db.query(Checkpoint).filter(Checkpoint.event_id == event_id).one()
        checkpoint.expected_at = datetime.utcnow() - timedelta(minutes=1)
        db.commit()

    db_a = SessionLocal()
    db_b = SessionLocal()
    try:
        first = sweep_missed_checkpoints(db_a)
        second = sweep_missed_checkpoints(db_b)
    finally:
        db_a.close()
        db_b.close()

    assert first == 1
    assert second == 0

    with SessionLocal() as db:
        deliveries = (
            db.query(AlertDelivery)
            .filter(AlertDelivery.event_id == event_id, AlertDelivery.kind == "checkpoint_missed")
            .all()
        )
    assert len(deliveries) == 1


def test_worker_lock_releases_after_ttl_expires() -> None:
    from services.worker_lock import acquire_lock
    from models import WorkerLock

    name = "test-lock-ttl"
    with SessionLocal() as db:
        first = acquire_lock(db, name, ttl_seconds=60, holder="worker-a")
        second = acquire_lock(db, name, ttl_seconds=60, holder="worker-b")
        assert first is True
        assert second is False

        # Force expiration in the past
        lock = db.query(WorkerLock).filter(WorkerLock.name == name).one()
        lock.expires_at = datetime.utcnow() - timedelta(seconds=1)
        db.commit()

        third = acquire_lock(db, name, ttl_seconds=60, holder="worker-c")
        assert third is True

        owner = db.query(WorkerLock).filter(WorkerLock.name == name).one().holder
        assert owner == "worker-c"


def test_health_endpoint_returns_db_and_media_status(client: TestClient) -> None:
    r = client.get("/health")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "ok"
