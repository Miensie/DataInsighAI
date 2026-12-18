"""Audit, priorité 3 : sessions révoquées, double authentification, compteur anti-essais, messages Sentry."""
import time

from app.monitoring import scrub
from app.security import _totp_at, totp_match

from .conftest import make_client, register


def _code(secret: str, offset: int = 0) -> str:
    return _totp_at(secret, int(time.time() // 30) + offset)


def test_totp_matches_rfc6238_vector():
    # RFC 6238, annexe B : secret ASCII « 12345678901234567890 », t = 59 s -> 94287082 (8 chiffres), 6 derniers
    import base64
    secret = base64.b32encode(b"12345678901234567890").decode()
    assert _totp_at(secret, 59 // 30) == "287082"
    assert totp_match(secret, "287082", now=59) == 1 and totp_match(secret, "000000", now=59) is None


def test_password_change_cuts_other_sessions_immediately(client):
    register(client)
    other = make_client()
    other.cookies.update(client.cookies)  # même compte sur un autre appareil (jeton d'accès encore valable)
    assert other.get("/projects").status_code == 200
    time.sleep(1.1)  # jeton de l'autre appareil émis avant le changement (précision : la seconde)
    r = client.post("/auth/change-password", json={"current_password": "motdepasse-solide", "new_password": "nouveau-mot-de-passe"})
    assert r.status_code == 204
    assert other.get("/projects").status_code == 401  # coupé sans attendre l'expiration (15 min)
    assert client.get("/projects").status_code == 200  # la session courante continue


def test_two_factor_login_flow(client):
    u = register(client, "deux@ex.com")
    setup = client.post("/auth/2fa/setup").json()
    assert setup["uri"].startswith("otpauth://totp/DataEasy:") and setup["qr"].startswith("data:image/svg+xml")
    assert client.post("/auth/2fa/enable", json={"code": "000000"}).status_code == 422
    assert client.post("/auth/2fa/enable", json={"code": _code(setup["secret"])}).json()["totp_enabled"] is True

    c = make_client()
    r = c.post("/auth/login", json={"email": "deux@ex.com", "password": "motdepasse-solide"})
    assert r.status_code == 401 and r.json()["detail"]["code"] == "totp_required" and "access_token" not in c.cookies
    assert c.post("/auth/login", json={"email": "deux@ex.com", "password": "motdepasse-solide", "code": "123456"}).status_code == 401
    ok = c.post("/auth/login", json={"email": "deux@ex.com", "password": "motdepasse-solide", "code": _code(setup["secret"], 1)})
    assert ok.status_code == 200 and ok.json()["totp_enabled"] is True
    # un code déjà utilisé ne sert pas deux fois
    again = make_client().post("/auth/login", json={"email": "deux@ex.com", "password": "motdepasse-solide",
                                                    "code": _code(setup["secret"], 1)})
    assert again.status_code == 401
    # désactivation : mot de passe ET code exigés
    assert c.post("/auth/2fa/disable", json={"password": "faux", "code": _code(setup["secret"])}).status_code == 403
    assert c.post("/auth/2fa/disable", json={"password": "motdepasse-solide", "code": "000000"}).status_code == 403
    assert u["email"] == "deux@ex.com"


def test_sentry_hides_quoted_values():
    ev = scrub({"exception": {"values": [{"value": "could not convert string to float: 'Client X'"}]}})
    assert ev["exception"]["values"][0]["value"] == "could not convert string to float: '…'"


def test_recovery_codes_work_once(client):
    register(client, "secours@ex.com")
    secret = client.post("/auth/2fa/setup").json()["secret"]
    on = client.post("/auth/2fa/enable", json={"code": _code(secret)}).json()
    codes = on["recovery_codes"]
    assert len(codes) == 8 and len(set(codes)) == 8 and client.get("/auth/me").json()["recovery_codes_left"] == 8
    login = {"email": "secours@ex.com", "password": "motdepasse-solide"}
    c = make_client()
    assert c.post("/auth/login", json={**login, "code": codes[0].upper()}).status_code == 200  # téléphone perdu
    assert make_client().post("/auth/login", json={**login, "code": codes[0]}).status_code == 401  # une seule fois
    assert c.get("/auth/me").json()["recovery_codes_left"] == 7
    # nouveaux codes : les anciens ne marchent plus ; un code de secours ne suffit pas pour en générer
    assert c.post("/auth/2fa/recovery-codes", json={"code": codes[1]}).status_code == 403
    new = c.post("/auth/2fa/recovery-codes", json={"code": _code(secret, 1)}).json()["recovery_codes"]
    assert make_client().post("/auth/login", json={**login, "code": codes[2]}).status_code == 401
    assert make_client().post("/auth/login", json={**login, "code": new[0]}).status_code == 200


def test_welcome_email_sent_once_after_confirmation(client, monkeypatch):
    from app import mailer
    from app.db import SessionLocal
    from app.models import EmailVerificationToken
    from app.security import new_opaque_token
    sent = []
    monkeypatch.setattr(mailer, "configured", lambda: True)
    monkeypatch.setattr(mailer, "send", lambda to, subject, text, html=None, **k: sent.append((subject, html, k)) or True)
    u = client.post("/auth/register", json={"email": "bienvenue@ex.com", "password": "motdepasse-solide", "full_name": "<b>Awa</b>"},
                    headers={"X-Lang": "en"}).json()
    assert [s for s, *_ in sent] == ["Confirm your DataEasy e-mail address"]  # pas d'accueil avant confirmation
    raw, hashed = new_opaque_token()
    from datetime import datetime, timedelta, timezone
    with SessionLocal() as db:
        db.add(EmailVerificationToken(user_id=u["id"], token_hash=hashed, expires_at=datetime.now(timezone.utc) + timedelta(hours=1)))
        db.commit()
    assert client.post("/auth/verify-email", json={"token": raw}).status_code == 200
    subject, html, k = sent[-1]
    assert subject == "Welcome to DataEasy" and "Analyze my file" in html and "&lt;b&gt;Awa" in html  # langue du compte, nom échappé
    assert k["idempotency_key"].startswith("accueil-")
    client.post("/auth/verify-email", json={"token": raw})
    assert sum(s == "Welcome to DataEasy" for s, *_ in sent) == 1  # une seule fois
