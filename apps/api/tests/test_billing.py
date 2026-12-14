"""Tests Stripe SANS réseau ni vraies clés : le client Stripe est remplacé, la signature est calculée localement
avec le même algorithme que Stripe (HMAC-SHA256 de "timestamp.payload")."""
import hashlib
import hmac
import json
import time

import pytest

from app.config import get_settings
from app.db import SessionLocal
from app.models import Organization
from app.routers import billing

from .conftest import register

WHSEC = "whsec_test_secret"


@pytest.fixture
def stripe_cfg(monkeypatch):
    s = get_settings()
    for k, v in dict(stripe_secret_key="sk_test_x", stripe_publishable_key="pk_test_x", stripe_webhook_secret=WHSEC,
                     stripe_price_starter="price_s", stripe_price_professional="price_p",
                     stripe_price_business="price_b").items():
        monkeypatch.setattr(s, k, v)
    return s


def _sign(payload: bytes, secret=WHSEC) -> str:
    ts = int(time.time())
    sig = hmac.new(secret.encode(), f"{ts}.".encode() + payload, hashlib.sha256).hexdigest()
    return f"t={ts},v1={sig}"


def _post_event(c, event: dict, secret=WHSEC):
    payload = json.dumps(event).encode()
    return c.post("/billing/webhook", content=payload, headers={"stripe-signature": _sign(payload, secret),
                                                                  "content-type": "application/json"})


def _org_id(c):
    me = c.get("/auth/me").json()
    return me.get("organization_id") or me["organization"]["id"]


def _org(org_id):
    with SessionLocal() as db:
        o = db.get(Organization, org_id)
        return o.plan, o.stripe_customer_id, o.stripe_subscription_id


class FakeClient:
    captured = None

    class _S:
        client_secret = "cs_test_secret"

    class v1:  # noqa: N801
        class checkout:  # noqa: N801
            class sessions:  # noqa: N801
                @staticmethod
                def create(params):
                    FakeClient.captured = params
                    return FakeClient._S()


def test_disabled_without_keys(client):
    register(client)
    assert client.get("/billing/config").json()["enabled"] is False
    assert client.post("/billing/checkout-session", json={"plan": "STARTER"}).status_code == 503


def test_checkout_session_parameters(client, stripe_cfg, monkeypatch):
    register(client)
    monkeypatch.setattr(billing, "_client", lambda: FakeClient)
    r = client.post("/billing/checkout-session", json={"plan": "starter"})
    assert r.status_code == 200 and r.json() == {"client_secret": "cs_test_secret"}
    p = FakeClient.captured
    assert p["ui_mode"] == "form" and p["mode"] == "subscription"
    assert p["integration_identifier"] == "custom_embedded_web_0001"
    assert p["payment_method_collection"] == "always" and p["submit_type"] == "auto"
    assert p["billing_address_collection"] == "auto"
    assert p["phone_number_collection"] == {"enabled": False} and p["automatic_tax"] == {"enabled": False}
    assert p["line_items"] == [{"price": "price_s", "quantity": 1}]
    assert p["return_url"].endswith("/return?session_id={CHECKOUT_SESSION_ID}")
    assert p["client_reference_id"] and p["customer_email"] == "a@example.com"


def test_checkout_rejects_unknown_plan_and_requires_auth(client, stripe_cfg, monkeypatch):
    monkeypatch.setattr(billing, "_client", lambda: FakeClient)
    assert client.post("/billing/checkout-session", json={"plan": "STARTER"}).status_code == 401
    register(client)
    assert client.post("/billing/checkout-session", json={"plan": "FREE"}).status_code == 422
    assert client.post("/billing/checkout-session", json={"plan": "STARTER", "price": "price_x"}).status_code == 422


def test_webhook_signature_and_plan_lifecycle(client, stripe_cfg):
    register(client)
    oid = _org_id(client)
    # signature invalide
    assert _post_event(client, {"id": "evt_0", "type": "x", "data": {"object": {}}}, secret="autre").status_code == 400
    assert _org(oid)[0] == "FREE"
    done = {"id": "evt_1", "type": "checkout.session.completed", "data": {"object": {
        "mode": "subscription", "client_reference_id": oid, "customer": "cus_1", "subscription": "sub_1",
        "payment_status": "paid", "metadata": {"organization_id": oid, "plan": "PROFESSIONAL"}}}}
    assert _post_event(client, done).status_code == 200
    assert _org(oid) == ("PROFESSIONAL", "cus_1", "sub_1")
    assert client.get("/usage").json()["plan"] == "PROFESSIONAL"
    # rejeu du même événement : idempotent
    assert _post_event(client, done).json().get("duplicate") is True
    # changement de prix côté Stripe -> offre synchronisée par le prix
    upd = {"id": "evt_2", "type": "customer.subscription.updated", "data": {"object": {
        "id": "sub_1", "customer": "cus_1", "status": "active", "metadata": {},
        "items": {"data": [{"price": {"id": "price_b"}}]}}}}
    assert _post_event(client, upd).status_code == 200
    assert _org(oid)[0] == "BUSINESS"
    # paiement en échec définitif / annulation -> FREE
    gone = {"id": "evt_3", "type": "customer.subscription.deleted", "data": {"object": {
        "id": "sub_1", "customer": "cus_1", "status": "canceled", "metadata": {}, "items": {"data": []}}}}
    assert _post_event(client, gone).status_code == 200
    assert _org(oid) == ("FREE", "cus_1", None)


def test_unpaid_checkout_does_not_grant_plan(client, stripe_cfg):
    register(client)
    oid = _org_id(client)
    ev = {"id": "evt_9", "type": "checkout.session.completed", "data": {"object": {
        "mode": "subscription", "client_reference_id": oid, "customer": "cus_2", "subscription": "sub_2",
        "payment_status": "unpaid", "metadata": {"plan": "BUSINESS"}}}}
    assert _post_event(client, ev).status_code == 200
    assert _org(oid)[0] == "FREE"
