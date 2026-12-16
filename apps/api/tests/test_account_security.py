"""Sécurité des comptes : limitation des essais de mot de passe et confirmation de l'adresse e-mail."""
import json
import re

import httpx
import pytest

from app import mailer
from app.config import get_settings
from app.db import SessionLocal
from app.models import User

from .conftest import make_client, register

PWD = "motdepasse-solide-123"


@pytest.fixture
def resend(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "resend_api_key", "re_test")
    monkeypatch.setattr(s, "mail_from", "DataEasy <contact@inovgen.app>")
    monkeypatch.setattr(s, "domain", "https://dataeasy.example")
    sent: list[dict] = []

    def handler(req: httpx.Request) -> httpx.Response:
        sent.append(json.loads(req.content))
        return httpx.Response(200, json={"id": f"em_{len(sent)}"})
    monkeypatch.setattr(mailer, "transport_factory", lambda: httpx.MockTransport(handler))
    return sent


def _token(mail: dict) -> str:
    return re.search(r"verify-email\?token=([\w-]+)", mail["text"]).group(1)


def test_login_is_locked_after_repeated_failures(client):
    with make_client() as c:
        c.post("/auth/register", json={"email": "a@example.com", "password": PWD})
    with make_client() as anon:
        for _ in range(4):
            assert anon.post("/auth/login", json={"email": "a@example.com", "password": "mauvais-mot-de-passe"}).status_code == 401
        assert anon.post("/auth/login", json={"email": "A@example.com", "password": "mauvais-mot-de-passe"}).status_code == 401
        r = anon.post("/auth/login", json={"email": "a@example.com", "password": PWD})  # bon mot de passe, mais bloqué
        assert r.status_code == 429 and "Trop de tentatives" in r.json()["detail"]["message"]
        assert int(r.headers["retry-after"]) > 0
        # une autre adresse n'est pas touchée
        assert anon.post("/auth/login", json={"email": "b@example.com", "password": "x" * 10}).status_code == 401


def test_successful_login_resets_the_counter(client):
    with make_client() as c:
        c.post("/auth/register", json={"email": "a@example.com", "password": PWD})
    with make_client() as anon:
        for _ in range(4):
            anon.post("/auth/login", json={"email": "a@example.com", "password": "mauvais-mot-de-passe"})
        assert anon.post("/auth/login", json={"email": "a@example.com", "password": PWD}).status_code == 200
        for _ in range(4):
            assert anon.post("/auth/login", json={"email": "a@example.com", "password": "mauvais-mot-de-passe"}).status_code == 401


def test_new_account_must_confirm_email_before_creating_anything(resend):
    with make_client() as c:
        r = c.post("/auth/register", json={"email": "new@example.com", "password": PWD, "full_name": "Awa"})
        assert r.status_code == 201 and r.json()["email_verified"] is False
        assert len(resend) == 1 and resend[0]["to"] == ["new@example.com"] and "Confirmez" in resend[0]["subject"]
        assert "https://dataeasy.example/verify-email?token=" in resend[0]["text"] and "Confirmer mon adresse" in resend[0]["html"]
        # consultation possible, création refusée
        assert c.get("/projects").status_code == 200
        r = c.post("/projects", json={"name": "P"})
        assert r.status_code == 403 and r.json()["detail"]["code"] == "email_not_verified"
        # renvoi du lien : limité
        for _ in range(3):
            assert c.post("/auth/resend-verification").status_code == 200
        assert c.post("/auth/resend-verification").status_code == 429
        token = _token(resend[-1])
    with make_client() as other_device:  # le lien fonctionne sans session (ouvert depuis le téléphone, par ex.)
        assert other_device.post("/auth/verify-email", json={"token": "faux-jeton-1234567"}).status_code == 400
        r = other_device.post("/auth/verify-email", json={"token": token})
        assert r.status_code == 200 and r.json()["email_verified"] is True
    with make_client() as c:
        c.post("/auth/login", json={"email": "new@example.com", "password": PWD})
        assert c.get("/auth/me").json()["email_verified"] is True
        assert c.post("/projects", json={"name": "P"}).status_code == 201


def test_without_mail_sending_accounts_are_confirmed_directly(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "resend_api_key", "")
    u = register(client)
    assert client.get("/auth/me").json()["email_verified"] is True
    assert client.post("/projects", json={"name": "P"}).status_code == 201


def test_password_reset_mails_are_limited(resend):
    with make_client() as c:
        c.post("/auth/register", json={"email": "a@example.com", "password": PWD})
    resend.clear()
    with make_client() as anon:
        for _ in range(6):
            assert anon.post("/auth/forgot-password", json={"email": "a@example.com"}).status_code == 200
    assert len(resend) == 3  # trois e-mails au plus par heure, la réponse restant identique


def test_reset_link_confirms_the_address(resend):
    with make_client() as c:
        c.post("/auth/register", json={"email": "a@example.com", "password": PWD})
    with make_client() as anon:
        anon.post("/auth/forgot-password", json={"email": "a@example.com"})
        tok = re.search(r"reset-password\?token=([\w-]+)", resend[-1]["text"]).group(1)
        assert anon.post("/auth/reset-password", json={"token": tok, "new_password": "nouveau-mot-de-passe"}).status_code == 200
    with SessionLocal() as db:
        assert db.query(User).one().email_verified_at is not None
