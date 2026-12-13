import hashlib
import hmac
import json
from datetime import datetime, timedelta, timezone

from app.config import get_settings
from app.models import Organization
from app.routers import billing as billing_router

from .conftest import SessionLocal, register


def _configure_novakou(monkeypatch):
    settings = get_settings().model_copy(update={
        "novakou_starter_link_id": "starter-id",
        "novakou_starter_link_slug": "datainsight-starter",
        "novakou_starter_webhook_secret": "whsec-starter-test",
        "novakou_professional_link_id": "professional-id",
        "novakou_professional_link_slug": "datainsight-professional",
        "novakou_professional_webhook_secret": "whsec-professional-test",
        "novakou_business_link_id": "business-id",
        "novakou_business_link_slug": "datainsight-business",
        "novakou_business_webhook_secret": "whsec-business-test",
    })
    monkeypatch.setattr(billing_router, "get_settings", lambda: settings)
    return settings


def _payment_body(**updates):
    payload = {
        "event": "payment.succeeded",
        "paymentRef": "sub:starter:payment-001",
        "linkId": "starter-id",
        "linkSlug": "datainsight-starter",
        "title": "DataInsight Starter",
        "amount": 5000,
        "currency": "XOF",
        "buyerEmail": "a@example.com",
        "buyerName": "Test",
        "createdAt": datetime.now(timezone.utc).isoformat(),
    }
    payload.update(updates)
    return json.dumps(payload, separators=(",", ":")).encode()


def _send_webhook(client, body, secret="whsec-starter-test", signature_override=None):
    signature = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return client.post(
        "/webhooks/novakou",
        content=body,
        headers={
            "Content-Type": "application/json",
            "X-Novakou-Event": "payment.succeeded",
            "X-Novakou-Signature": signature_override or signature,
        },
    )


def test_checkout_requires_complete_novakou_configuration(client, monkeypatch):
    settings = get_settings().model_copy(update={
        "novakou_starter_link_id": "starter-id",
        "novakou_starter_link_slug": "datainsight-starter",
        "novakou_starter_webhook_secret": "",
    })
    monkeypatch.setattr(billing_router, "get_settings", lambda: settings)
    register(client)

    unavailable = client.post("/billing/checkout", json={"plan": "STARTER"})
    assert unavailable.status_code == 503

    _configure_novakou(monkeypatch)
    plans = client.get("/billing/plans").json()["plans"]
    assert [plan["amount_xof"] for plan in plans] == [5000, 15000, 30000]
    assert all(plan["checkout_available"] for plan in plans)
    checkout = client.post("/billing/checkout", json={"plan": "STARTER"})
    assert checkout.status_code == 200
    assert checkout.json()["checkout_url"] == "https://novakou.com/payer/datainsight-starter"


def test_signed_payment_grants_monthly_plan_and_is_idempotent(client, monkeypatch):
    _configure_novakou(monkeypatch)
    user = register(client)
    first_paid_at = datetime.now(timezone.utc) - timedelta(days=3)
    body = _payment_body(createdAt=first_paid_at.isoformat())

    first = _send_webhook(client, body)
    assert first.status_code == 200 and first.json()["status"] == "processed"
    usage = client.get("/usage").json()
    assert usage["plan"] == "STARTER"
    assert usage["plan_expires_at"] is not None
    assert client.get("/billing/payment-status?ref=sub:starter:payment-001").json()["status"] == "confirmed"

    expiry = usage["plan_expires_at"]
    duplicate = _send_webhook(client, body)
    assert duplicate.status_code == 200 and duplicate.json()["status"] == "already_processed"
    assert client.get("/usage").json()["plan_expires_at"] == expiry
    active_checkout = client.post("/billing/checkout", json={"plan": "BUSINESS"})
    assert active_checkout.status_code == 409

    renewal_at = datetime.now(timezone.utc) - timedelta(days=1)
    renewal_body = _payment_body(
        paymentRef="sub:starter:payment-002",
        createdAt=renewal_at.isoformat(),
    )
    renewal = _send_webhook(client, renewal_body)
    assert renewal.status_code == 200 and renewal.json()["status"] == "processed"
    assert renewal.json()["expires_at"] > expiry

    with SessionLocal() as db:
        org = db.get(Organization, user["organization_id"])
        assert org.plan == "STARTER"


def test_invalid_signature_and_amount_never_grant_plan(client, monkeypatch):
    _configure_novakou(monkeypatch)
    register(client)
    body = _payment_body()
    invalid = _send_webhook(client, body, signature_override="0" * 64)
    assert invalid.status_code == 401
    assert client.get("/usage").json()["plan"] == "FREE"

    wrong_amount = _payment_body(amount=1)
    rejected = _send_webhook(client, wrong_amount)
    assert rejected.status_code == 422
    future_body = _payment_body(createdAt=(datetime.now(timezone.utc) + timedelta(days=10)).isoformat())
    assert _send_webhook(client, future_body).status_code == 422
    assert client.get("/usage").json()["plan"] == "FREE"


def test_expired_paid_plan_uses_free_entitlements_and_can_repurchase(client, monkeypatch):
    _configure_novakou(monkeypatch)
    user = register(client)
    with SessionLocal() as db:
        org = db.get(Organization, user["organization_id"])
        org.plan = "PROFESSIONAL"
        org.plan_expires_at = datetime(2020, 1, 1, tzinfo=timezone.utc)
        db.commit()

    assert client.get("/usage").json()["plan"] == "FREE"
    assert client.get("/analyses/kinds").json()[0]["available_in_plan"] is True
    checkout = client.post(
        "/billing/checkout",
        json={"plan": "STARTER"},
    )
    assert checkout.status_code == 200
