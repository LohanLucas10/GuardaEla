"""PIN de coação, rota pelas ruas, Telegram e a página que o contato abre."""
from __future__ import annotations

from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from config import get_settings
from database import SessionLocal
from models import AlertDelivery, AlertDeliveryStatus, EmergencyEvent, TrustedContact
from services import notify, route_watch, telegram
from services.escalation import sweep_missed_checkpoints
from services.routing import Route, project
from tests.test_critical_flows import register_and_authenticate

HOME = (-22.9700, -43.1860)
METER = 1 / 111_195  # em graus de latitude


@pytest.fixture
def sent(monkeypatch: pytest.MonkeyPatch) -> list[tuple[str, str, str]]:
    box: list[tuple[str, str, str]] = []

    def email(to: str, payload: notify.AlertPayload) -> bool:
        box.append(("email", to, payload.subject + "\n" + payload.body))
        return True

    monkeypatch.setattr(notify, "_send_email", email)
    monkeypatch.setattr(telegram, "send", lambda chat, text, link=None: box.append(("telegram", chat, text)))
    monkeypatch.setattr(get_settings(), "telegram_bot_token", "t")
    monkeypatch.setattr(get_settings(), "telegram_bot_username", "guardaela_bot")
    return box


@pytest.fixture
def ana(client: TestClient, sent: list) -> dict[str, str]:
    headers = register_and_authenticate(client)
    pins = {"password": "SenhaSegura123", "pin": "1234", "duress_pin": "4321"}
    assert client.put("/me/pins", headers=headers, json=pins).json()["pins_ready"] is True
    contact = {"name": "Bia", "phone": "21999999999", "email": "bia@example.com"}
    assert client.post("/contacts", headers=headers, json=contact).status_code == 201
    return headers


def start(client: TestClient, headers: dict[str, str], **extra: object) -> dict:
    body = {"checkpoint_interval_minutes": 5, "initial_latitude": HOME[0], "initial_longitude": HOME[1], **extra}
    response = client.post("/emergency/start", headers=headers, json=body)
    assert response.status_code == 201, response.text
    return response.json()


# ---------- coação ----------


def test_pins_must_be_different_and_need_the_password(client: TestClient, ana: dict) -> None:
    same = {"password": "SenhaSegura123", "pin": "1111", "duress_pin": "1111"}
    assert client.put("/me/pins", headers=ana, json=same).status_code == 422
    wrong = {"password": "outra", "pin": "1111", "duress_pin": "2222"}
    assert client.put("/me/pins", headers=ana, json=wrong).status_code == 401


def test_duress_pin_looks_like_the_end_but_warns_everyone(client: TestClient, ana: dict, sent: list) -> None:
    event = start(client, ana)
    sent.clear()

    ended = client.post("/emergency/end", headers=ana, json={"end_pin": "4321"}).json()
    assert ended["status"] == "resolved" and ended["ended_at"]
    assert ended["keep_sharing"] is True

    # Quem pega o celular não acha nada de errado em lugar nenhum.
    assert client.get("/emergency/active", headers=ana).json() is None
    history = client.get("/emergency/history", headers=ana).json()
    assert history[0]["status"] == "resolved"
    details = client.get(f"/emergency/{event['id']}/alert-deliveries", headers=ana).json()
    assert "duress" not in {d["kind"] for d in details}

    # Para o contato continua, com o aviso certo.
    assert len(sent) == 1 and "NÃO ligue" in sent[0][2]
    moved = {"latitude": HOME[0] + 0.01, "longitude": HOME[1]}
    assert client.post("/location/update", headers=ana, json=moved).status_code == 201
    track = client.get(f"/location/track/{event['tracking_token']}").json()
    assert track["active"] and track["duress"]
    assert track["last_point"]["latitude"] == pytest.approx(HOME[0] + 0.01)

    # Digitar de novo não repete a mensagem.
    client.post("/emergency/end", headers=ana, json={"end_pin": "4321"})
    assert len(sent) == 1


def test_duress_stops_checkpoints_and_only_real_pin_ends(client: TestClient, ana: dict, sent: list) -> None:
    event = start(client, ana)
    client.post("/emergency/end", headers=ana, json={"end_pin": "4321"})
    with SessionLocal() as db:
        for checkpoint in db.get(EmergencyEvent, event["id"]).checkpoints:
            checkpoint.expected_at = datetime.utcnow() - timedelta(minutes=1)
        db.commit()
        assert sweep_missed_checkpoints(db) == 0
    assert client.get("/emergency/silent", headers=ana).json() == {"active": True}

    done = client.post("/emergency/end", headers=ana, json={"end_pin": "1234"}).json()
    assert done["keep_sharing"] is False
    assert client.get("/emergency/silent", headers=ana).json() == {"active": False}
    assert client.get(f"/location/track/{event['tracking_token']}").json()["active"] is False


def test_can_ask_for_help_again_after_duress(client: TestClient, ana: dict) -> None:
    first = start(client, ana)
    client.post("/emergency/end", headers=ana, json={"end_pin": "4321"})
    second = start(client, ana)
    assert second["id"] != first["id"] and second["status"] == "active"
    assert client.get(f"/location/track/{first['tracking_token']}").json()["active"] is False


def test_pin_check(client: TestClient, ana: dict) -> None:
    results = [
        client.post("/me/pins/check", headers=ana, json={"pin": pin}).json()["result"]
        for pin in ("1234", "4321", "0000")
    ]
    assert results == ["ok", "duress", "wrong"]


def test_ending_erases_every_place(client: TestClient, ana: dict) -> None:
    event = start(client, ana, destination_latitude=-22.95, destination_longitude=-43.18, destination_label="Casa")
    client.post("/emergency/end", headers=ana, json={"end_pin": "1234"})
    with SessionLocal() as db:
        row = db.get(EmergencyEvent, event["id"])
        assert not row.location_points and row.route_json is None and row.destination_label is None
        assert row.initial_latitude is None and row.destination_latitude is None


# ---------- rota ----------


def straight(a: tuple[float, float], b: tuple[float, float]) -> Route:
    n = 20
    coords = [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n + 1)]
    size = ((b[1] - a[1]) ** 2 + ((b[0] - a[0]) * 0.92) ** 2) ** 0.5 / METER
    return Route(coords, size, size / 1.3)


def test_project_measures_distance_and_what_is_left() -> None:
    route = Route([(-43.2, -22.90), (-43.2, -22.91), (-43.2, -22.92)], 2224, 1700)
    off, left = project(route, -22.905, -43.2 + 100 * METER / 0.921)
    assert off == pytest.approx(100, rel=0.02) and left == pytest.approx(1668, rel=0.02)


@pytest.fixture
def trip(client: TestClient, ana: dict, sent: list, monkeypatch: pytest.MonkeyPatch):
    """Dois quilômetros para o norte. Devolve uma função que anda e conta alertas."""
    monkeypatch.setattr(route_watch, "fetch_route", lambda _mode, a, b: straight(a, b))
    event = start(client, ana, destination_latitude=HOME[0] + 2000 * METER, destination_longitude=HOME[1])
    clock = {"t": datetime.utcnow() - timedelta(minutes=30)}

    def go(north: float, east: float, seconds: int = 30, accuracy: float = 10) -> int:
        clock["t"] += timedelta(seconds=seconds)
        body = {
            "latitude": HOME[0] + north * METER,
            "longitude": HOME[1] + east * METER / 0.921,
            "accuracy_m": accuracy,
            "recorded_at": clock["t"].isoformat() + "Z",
        }
        assert client.post("/location/update", headers=ana, json=body).status_code == 201
        return sum("Comportamento suspeito" in m[2] for m in sent)

    with SessionLocal() as db:  # o ponto de partida também fica no passado
        for p in db.get(EmergencyEvent, event["id"]).location_points:
            p.recorded_at = clock["t"]
        db.commit()
    return go


def test_walking_the_route_is_quiet(trip) -> None:
    assert [trip(north, 15) for north in range(100, 2001, 200)][-1] == 0


def test_gps_jump_is_quiet(trip) -> None:
    trip(200, 0)
    trip(230, 900)  # um salto só
    assert trip(260, 0) == 0
    assert trip(300, 180, accuracy=200) == 0


def test_other_street_that_still_gets_closer_is_quiet(trip) -> None:
    for north in range(200, 1801, 100):
        alerts = trip(north, 250)
    assert alerts == 0


def test_being_taken_away_from_the_destination_alerts(trip, sent: list) -> None:
    trip(300, 0)
    alerts = [trip(300 - i * 250, i * 250, seconds=30) for i in range(1, 9)]
    assert alerts[1] == 0 and alerts[-1] >= 1
    assert "se afastou" in next(m[2] for m in sent if "Comportamento suspeito" in m[2])


def test_works_without_routing_service(client: TestClient, ana: dict, sent: list) -> None:
    start(client, ana, destination_latitude=HOME[0] + 0.02, destination_longitude=HOME[1])
    closer = {"latitude": HOME[0] + 0.005, "longitude": HOME[1]}
    away = {"latitude": HOME[0] - 0.02, "longitude": HOME[1]}
    client.post("/location/update", headers=ana, json=closer)
    assert not any("suspeito" in m[2] for m in sent)
    client.post("/location/update", headers=ana, json=away)
    assert any("suspeito" in m[2] for m in sent)


# ---------- Telegram ----------


def message(text: str, chat: int = 77) -> dict:
    return {"update_id": 1, "message": {"text": text, "chat": {"id": chat, "type": "private"}}}


def test_contact_links_telegram_once_and_gets_the_alert(
    client: TestClient, ana: dict, sent: list, monkeypatch: pytest.MonkeyPatch
) -> None:
    contact = client.get("/contacts", headers=ana).json()[0]
    code = contact["telegram_invite_url"].split("start=")[1]
    telegram.handle_update(message(f"/start {code}"))
    assert "Ana Teste escolheu você" in sent[-1][2]
    assert client.get("/contacts", headers=ana).json()[0]["telegram_linked"] is True

    telegram.handle_update(message(f"/start {code}", chat=99))
    assert "não vale mais" in sent[-1][2]

    sent.clear()
    start(client, ana)
    assert {(channel, to) for channel, to, _ in sent} == {("telegram", "77")}  # sem SMTP, só o Telegram

    monkeypatch.setattr(get_settings(), "smtp_host", "smtp.example.com")
    assert client.get("/contacts", headers=ana).json()[0]["email_ready"] is True
    contact = client.get("/contacts", headers=ana).json()[0]
    sent.clear()
    client.post(f"/contacts/{contact['id']}/test", headers=ana)
    assert {(channel, to) for channel, to, _ in sent} == {("telegram", "77"), ("email", "bia@example.com")}

    telegram.handle_update(message("/sair"))
    with SessionLocal() as db:
        assert db.query(TrustedContact).one().telegram_chat_id is None


def test_telegram_error_never_leaks_the_token(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "telegram_bot_token", "SEGREDO")
    monkeypatch.setattr(get_settings(), "telegram_api_url", "http://127.0.0.1:9")
    with pytest.raises(RuntimeError) as error:
        telegram.send("1", "oi")
    assert "SEGREDO" not in str(error.value)


def test_failed_alert_is_sent_again(client: TestClient, ana: dict, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(notify, "_send_email", lambda *_: False)
    start(client, ana)
    monkeypatch.setattr(notify, "_send_email", lambda *_: True)
    with SessionLocal() as db:
        db.query(AlertDelivery).update({"updated_at": datetime.utcnow() - timedelta(minutes=1)})
        db.commit()
        sweep_missed_checkpoints(db)
        row = db.query(AlertDelivery).one()
        assert row.status == AlertDeliveryStatus.sent and row.attempts == 2


def test_contact_test_message(client: TestClient, ana: dict, sent: list) -> None:
    contact = client.get("/contacts", headers=ana).json()[0]
    assert client.post(f"/contacts/{contact['id']}/test", headers=ana).json() == {"telegram": None, "email": True}
    assert "só está testando" in sent[-1][2]


def test_contact_without_any_channel_is_reported(client: TestClient, ana: dict) -> None:
    client.post("/contacts", headers=ana, json={"name": "Lia", "phone": "21988888888"})
    summary = start(client, ana)["alert_deliveries"]
    assert summary["sent"] == 1 and summary["failed"] == 1


# ---------- página ----------


def test_tracking_page_opens(client: TestClient, ana: dict) -> None:
    event = start(client, ana)
    assert "/acompanhar/" in event["tracking_url"]
    page = client.get(f"/acompanhar/{event['tracking_token']}")
    assert page.status_code == 200 and "maplibre" in page.text
    assert client.get("/static/maplibre-gl.js").status_code == 200


# ---------- busca de endereço ----------


def test_search_uses_the_fallback_and_tells_when_both_are_down(
    client: TestClient, ana: dict, monkeypatch: pytest.MonkeyPatch
) -> None:
    from services import routing

    routing._search.cache_clear()
    url = "/places/search?q=Rua do Teste"
    assert client.get(url, headers=ana).status_code == 503

    monkeypatch.setattr(get_settings(), "geocoding_fallback_url", "http://reserva")
    answer = [{"name": "Rua do Teste", "lat": "-22.9", "lon": "-43.2", "address": {"city": "Rio de Janeiro"}}]
    monkeypatch.setattr(routing, "_get", lambda *_: answer)
    found = client.get(url, headers=ana).json()
    assert found == [{"label": "Rua do Teste", "detail": "Rio de Janeiro", "latitude": -22.9, "longitude": -43.2}]


def test_logs_never_show_request_urls() -> None:
    import logging

    assert logging.getLogger("httpx").getEffectiveLevel() >= logging.WARNING


def test_webhook_only_accepts_the_agreed_secret(client: TestClient, ana: dict, sent: list) -> None:
    code = client.get("/contacts", headers=ana).json()[0]["telegram_invite_url"].split("start=")[1]
    body = message(f"/start {code}")
    assert client.post("/telegram/webhook", json=body).status_code == 404
    assert client.get("/contacts", headers=ana).json()[0]["telegram_linked"] is False
    secret = {"X-Telegram-Bot-Api-Secret-Token": telegram.webhook_secret()}
    assert client.post("/telegram/webhook", json=body, headers=secret).status_code == 200
    assert client.get("/contacts", headers=ana).json()[0]["telegram_linked"] is True
