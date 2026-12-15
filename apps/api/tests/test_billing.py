"""Paiement Chariow testé sans réseau : l'API Chariow est simulée au niveau HTTP (httpx.MockTransport), ce qui
exerce le vrai client (URL, en-tête Bearer, corps JSON). Les Pulses sont signés comme le décrit chariow.dev."""
import hashlib
import hmac
import json
from datetime import datetime, timedelta, timezone

import httpx
import pytest

from app.config import get_settings
from app.db import SessionLocal
from app.models import Organization, Payment, PulseDelivery
from app.payments import chariow as C

from .conftest import make_client, register

SECRET = "whsec_test"
OFFERS = [
    {"id": "starter_30j", "plan": "STARTER", "days": 30, "product_id": "prd_starter", "label": "Starter — 30 jours", "price": "10 000 FCFA"},
    {"id": "pro_30j", "plan": "PROFESSIONAL", "days": 30, "product_id": "prd_pro", "label": "Professional — 30 jours", "price": "20 000 FCFA"},
]
BUYER = {"offer_id": "starter_30j", "first_name": "Koffi", "last_name": "Amani", "phone_number": "0700000000", "phone_country": "CI"}


class FakeChariow:
    """Simule api.chariow.com : enregistre les requêtes et renvoie des réponses au format documenté."""

    def __init__(self):
        self.requests: list[httpx.Request] = []
        self.sales: dict[str, dict] = {}
        self.step = "payment"
        self.n = 0

    def handler(self, req: httpx.Request) -> httpx.Response:
        self.requests.append(req)
        if req.method == "POST" and req.url.path == "/v1/checkout":
            body = json.loads(req.content)
            self.n += 1
            sid = f"sal_{self.n}"
            self.sales[sid] = {"id": sid, "status": "awaiting_payment", "product": {"id": body["product_id"]},
                               "amount": {"value": 10000, "formatted": "10 000 FCFA", "currency": "XOF"}}
            return httpx.Response(200, json={"data": {
                "step": self.step, "purchase": {"id": sid, "status": "awaiting_payment"},
                "payment": {"checkout_url": f"https://pay.chariow.test/checkout/{sid}"}}})
        if req.method == "GET" and req.url.path.startswith("/v1/sales/"):
            sid = req.url.path.rsplit("/", 1)[1]
            return httpx.Response(200, json={"data": self.sales[sid]}) if sid in self.sales else httpx.Response(404, json={"message": "Not found"})
        return httpx.Response(404, json={"message": "route inconnue"})


@pytest.fixture
def chariow(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "chariow_api_key", "sk_test_123")
    monkeypatch.setattr(s, "chariow_pulse_secret", SECRET)
    monkeypatch.setattr(s, "chariow_offers", json.dumps(OFFERS))
    monkeypatch.setattr(s, "domain", "https://datainsighai.example.dev")
    fake = FakeChariow()
    monkeypatch.setattr(C, "client_factory", lambda: C.ChariowClient(transport=httpx.MockTransport(fake.handler)))
    return fake


def _pulse(c, event: str, sale: dict, delivery: str, secret=SECRET):
    raw = json.dumps({"event": event, "sale": sale}).encode()
    sig = "sha256=" + hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    return c.post("/billing/chariow/pulse", content=raw, headers={
        "content-type": "application/json", "x-chariow-signature": sig, "x-pulse-delivery-id": delivery,
        "x-pulse-event": event})


def _org(c):
    oid = c.get("/auth/me").json()["organization_id"]
    with SessionLocal() as db:
        o = db.get(Organization, oid)
        return oid, o.plan, (o.plan_expires_at.replace(tzinfo=timezone.utc) if o.plan_expires_at and not o.plan_expires_at.tzinfo else o.plan_expires_at)


def _buy(c, fake, offer="starter_30j"):
    r = c.post("/billing/checkout", json={**BUYER, "offer_id": offer})
    assert r.status_code == 200, r.text
    return r.json()


def test_disabled_without_configuration(client):
    register(client)
    cfg = client.get("/billing/config").json()
    assert cfg["enabled"] is False and cfg["offers"] == []
    assert client.post("/billing/checkout", json=BUYER).status_code == 503


def test_checkout_request_matches_documented_contract(client, chariow):
    register(client)
    out = _buy(client, chariow)
    req = chariow.requests[0]
    assert str(req.url) == "https://api.chariow.com/v1/checkout"
    assert req.headers["authorization"] == "Bearer sk_test_123"
    body = json.loads(req.content)
    assert body["product_id"] == "prd_starter" and body["email"] == "a@example.com"
    assert body["phone"] == {"number": "0700000000", "country_code": "CI"}
    assert body["redirect_url"] == f"https://datainsighai.example.dev/return?ref={out['payment_id']}"
    assert body["custom_metadata"]["payment_id"] == out["payment_id"] and len(body["custom_metadata"]) <= 10
    assert out["checkout_url"] == "https://pay.chariow.test/checkout/sal_1"
    with SessionLocal() as db:
        p = db.get(Payment, out["payment_id"])
        assert (p.sale_id, p.status, p.plan) == ("sal_1", "awaiting_payment", "STARTER")
    assert _org(client)[1] == "FREE"  # rien n'est activé avant confirmation


def test_checkout_validation_and_rights(client, chariow):
    register(client)
    assert client.post("/billing/checkout", json={**BUYER, "offer_id": "inconnu"}).status_code == 422
    assert client.post("/billing/checkout", json={**BUYER, "phone_number": "07 00"}).status_code == 422
    assert client.post("/billing/checkout", json={**BUYER, "extra": 1}).status_code == 422
    chariow.step = "already_purchased"
    assert client.post("/billing/checkout", json=BUYER).status_code == 409
    with SessionLocal() as db:
        assert db.query(Payment).count() == 0


def test_pulse_activates_once_after_api_confirmation(client, chariow):
    register(client)
    out = _buy(client, chariow)
    sale = {"id": "sal_1", "status": "completed", "custom_metadata": {"payment_id": out["payment_id"]}}
    assert _pulse(client, "successful.sale", sale, "d1", secret="mauvais").status_code == 401
    # Le Pulse dit « completed » mais l'API dit encore « awaiting_payment » : on fait confiance à l'API
    assert _pulse(client, "successful.sale", sale, "d1").status_code == 200
    assert _org(client)[1] == "FREE"
    chariow.sales["sal_1"]["status"] = "completed"
    assert _pulse(client, "successful.sale", sale, "d2").status_code == 200
    _, plan, end = _org(client)
    assert plan == "STARTER" and timedelta(days=29, hours=23) < end - datetime.now(timezone.utc) <= timedelta(days=30)
    assert _pulse(client, "successful.sale", sale, "d2").json().get("duplicate") is True  # même livraison
    assert _pulse(client, "successful.sale", sale, "d3").status_code == 200  # rejeu manuel : nouvelle livraison
    assert _org(client)[2] == end  # la vente n'a prolongé l'offre qu'une seule fois
    assert client.get("/usage").json()["plan"] == "STARTER"
    pays = client.get("/billing/payments").json()
    assert pays[0]["status"] == "completed" and pays[0]["amount"] == "10 000 FCFA"


def test_renewal_extends_and_plan_change_converts_remaining_time(client, chariow):
    register(client)
    a = _buy(client, chariow)
    chariow.sales["sal_1"]["status"] = "completed"
    _pulse(client, "successful.sale", {"id": "sal_1"}, "r1")
    end1 = _org(client)[2]
    b = _buy(client, chariow)  # renouvellement du même pass
    chariow.sales["sal_2"]["status"] = "settled"
    _pulse(client, "successful.sale", {"id": "sal_2"}, "r2")
    assert _org(client)[2] - end1 == timedelta(days=30)
    left = end1 + timedelta(days=30) - datetime.now(timezone.utc)  # environ 60 jours de Starter restants
    _buy(client, chariow, "pro_30j")  # changement d'offre : 30 jours de Pro + temps restant converti au prorata
    chariow.sales["sal_3"]["status"] = "completed"
    _pulse(client, "successful.sale", {"id": "sal_3"}, "r3")
    _, plan, end3 = _org(client)
    # Starter 10 000 / 30 j, Pro 20 000 / 30 j : 1 jour de Starter vaut 0,5 jour de Pro
    expected = timedelta(days=30) + left * 0.5
    assert plan == "PROFESSIONAL" and abs((end3 - datetime.now(timezone.utc)) - expected) < timedelta(minutes=5)
    assert a["payment_id"] != b["payment_id"]


def test_product_mismatch_is_rejected_and_retried(client, chariow):
    register(client)
    _buy(client, chariow)
    chariow.sales["sal_1"].update(status="completed", product={"id": "prd_autre"})
    assert _pulse(client, "successful.sale", {"id": "sal_1"}, "m1").status_code == 500
    assert _org(client)[1] == "FREE"
    with SessionLocal() as db:
        assert db.get(PulseDelivery, "m1") is None  # non marquée : la nouvelle tentative de Chariow sera traitée


def test_return_page_status_is_scoped_and_confirms_with_api(client, chariow):
    register(client)
    out = _buy(client, chariow)
    r = client.get(f"/billing/payments/{out['payment_id']}").json()
    assert r["applied"] is False and r["status"] == "awaiting_payment"
    chariow.sales["sal_1"]["status"] = "completed"  # le Pulse n'est pas encore arrivé : la page de retour confirme
    r = client.get(f"/billing/payments/{out['payment_id']}").json()
    assert r["applied"] is True and r["plan"] == "STARTER" and r["plan_expires_at"]
    assert _org(client)[1] == "STARTER"
    other = make_client()
    register(other, "b@example.com")
    assert other.get(f"/billing/payments/{out['payment_id']}").status_code == 404


def test_expired_pass_returns_to_free(client, chariow):
    register(client)
    oid = _org(client)[0]
    with SessionLocal() as db:
        o = db.get(Organization, oid)
        o.plan, o.plan_expires_at = "PROFESSIONAL", datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()
    assert client.get("/usage").json()["plan"] == "FREE"
    assert "billing.plan_expired" in [a["event"] for a in client.get("/activity").json()]


def test_signature_contract():
    raw = b'{"event":"successful.sale","sale":{"id":"sal_1","url":"https:\\/\\/x"}}'
    sig = "sha256=" + hmac.new(b"whsec_abc", raw, hashlib.sha256).hexdigest()
    assert C.verify_pulse(raw, sig, "whsec_abc")
    assert not C.verify_pulse(raw.replace(b"\\/", b"/"), sig, "whsec_abc")  # corps re-sérialisé : refusé
    assert not C.verify_pulse(raw, sig.upper(), "whsec_abc") and not C.verify_pulse(raw, None, "whsec_abc")


def test_public_offers_hide_product_ids(chariow):
    c = make_client()  # visiteur non connecté (page d'accueil)
    r = c.get("/billing/offers")
    assert r.status_code == 200
    rows = r.json()
    assert [o["id"] for o in rows] == ["starter_30j", "pro_30j"]
    assert rows[0]["price"] == "10 000 FCFA" and rows[0]["price_note"] == ""
    assert all("product_id" not in o for o in rows)


def test_downgrade_converts_remaining_time_the_other_way(client, chariow):
    register(client)
    _buy(client, chariow, "pro_30j")
    chariow.sales["sal_1"]["status"] = "completed"
    _pulse(client, "successful.sale", {"id": "sal_1"}, "d1")
    _buy(client, chariow, "starter_30j")  # 30 jours de Pro restants valent 60 jours de Starter
    chariow.sales["sal_2"]["status"] = "completed"
    _pulse(client, "successful.sale", {"id": "sal_2"}, "d2")
    _, plan, end = _org(client)
    assert plan == "STARTER" and abs((end - datetime.now(timezone.utc)) - timedelta(days=90)) < timedelta(minutes=5)


def test_price_value_parsing():
    from app.routers.billing import _price_value
    assert _price_value("14 500 FCFA") == 14500 and _price_value("7\u202f000 FCFA") == 7000 and _price_value("") == 0
