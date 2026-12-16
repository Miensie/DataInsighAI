"""Rappels de fin de pass : envoi via Resend simulé (httpx.MockTransport), un seul envoi par étape et par échéance."""
import json
from datetime import datetime, timedelta, timezone

import httpx
import pytest

from app import mailer
from app.config import get_settings
from app.db import SessionLocal
from app.models import Organization

from .conftest import make_client, register

CRON = {"X-Cron-Secret": "cron-test-secret"}


@pytest.fixture
def resend(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "resend_api_key", "re_test")
    monkeypatch.setattr(s, "mail_from", "DataEasy <contact@inovgen.app>")
    monkeypatch.setattr(s, "cron_secret", "cron-test-secret")
    monkeypatch.setattr(s, "domain", "https://dataeasy.example")
    sent: list[httpx.Request] = []

    def handler(req: httpx.Request) -> httpx.Response:
        sent.append(req)
        return httpx.Response(200, json={"id": f"em_{len(sent)}"})
    monkeypatch.setattr(mailer, "transport_factory", lambda: httpx.MockTransport(handler))
    return sent


def _set(org_id: str, plan: str, end: datetime):
    with SessionLocal() as db:
        o = db.get(Organization, org_id)
        o.plan, o.plan_expires_at = plan, end
        db.commit()


def _bodies(sent):
    return [json.loads(r.content) for r in sent]


def test_cron_requires_secret(client, resend):
    assert client.post("/billing/reminders/run").status_code == 401
    assert client.post("/billing/reminders/run", headers={"X-Cron-Secret": "faux"}).status_code == 401
    assert client.post("/billing/reminders/run", headers=CRON).status_code == 200


def test_reminders_j7_j1_then_expiry_once_each(client, resend):
    owner = register(client)
    resend.clear()  # l'e-mail de confirmation d'adresse envoyé à l'inscription n'est pas un rappel
    org = owner["organization_id"]
    now = datetime.now(timezone.utc)
    _set(org, "STARTER", now + timedelta(days=6))
    assert client.post("/billing/reminders/run", headers=CRON).json()["sent"] == 1
    assert client.post("/billing/reminders/run", headers=CRON).json()["sent"] == 0  # pas de doublon
    b = _bodies(resend)[0]
    assert b["to"] == ["a@example.com"] and "7 jours" in b["subject"] and "https://dataeasy.example/billing" in b["text"]
    assert resend[0].headers["authorization"] == "Bearer re_test" and resend[0].url.path == "/emails"
    assert resend[0].headers["idempotency-key"].startswith(f"rappel-{org}-")

    _set(org, "STARTER", now + timedelta(hours=12))
    # nouvelle échéance = nouveau cycle : seul le rappel le plus proche (moins de 24 h) part
    assert client.post("/billing/reminders/run", headers=CRON).json()["sent"] == 1
    assert "24 heures" in _bodies(resend)[1]["subject"]

    _set(org, "STARTER", now - timedelta(minutes=1))
    r = client.post("/billing/reminders/run", headers=CRON).json()
    assert r["sent"] == 1 and r["expired"] == 1 and "terminé" in _bodies(resend)[2]["subject"]
    with SessionLocal() as db:
        o = db.get(Organization, org)
        assert o.plan == "FREE" and o.plan_expires_at is None


def test_no_mail_configured_still_expires_passes(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "cron_secret", "cron-test-secret")
    monkeypatch.setattr(get_settings(), "resend_api_key", "")
    owner = register(client)
    _set(owner["organization_id"], "PROFESSIONAL", datetime.now(timezone.utc) - timedelta(hours=1))
    r = client.post("/billing/reminders/run", headers=CRON).json()
    assert r == {"checked": 1, "sent": 0, "failed": 0, "expired": 1}


def test_reset_password_email_is_sent(client, resend):
    register(client)
    with make_client() as anon:
        assert anon.post("/auth/forgot-password", json={"email": "a@example.com"}).status_code == 200
    b = _bodies(resend)[-1]
    assert b["to"] == ["a@example.com"] and "https://dataeasy.example/reset-password?token=" in b["text"]


def test_security_logs_are_purged_after_twelve_months(client, monkeypatch):
    from app.models import AuditLog
    from app.reminders import purge_old_logs
    register(client)
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        db.add(AuditLog(event="auth.login_failed", detail={"email": "x@example.com"}, created_at=now - timedelta(days=400)))
        db.commit()
        n_before = db.query(AuditLog).count()
        assert purge_old_logs(db, now) == 1
        assert db.query(AuditLog).count() == n_before - 1
