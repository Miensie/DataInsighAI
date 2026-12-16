"""Suivi des erreurs : une erreur inattendue part chez Sentry, sans données de client."""
import sentry_sdk
from sentry_sdk.transport import Transport

from app.monitoring import init_monitoring, scrub

from .conftest import register, upload_csv


class Capture(Transport):
    events: list = []

    def __init__(self, options=None):
        super().__init__(options)

    def capture_envelope(self, envelope):
        for item in envelope.items:
            if item.type == "event":
                Capture.events.append(item.payload.json)


def test_disabled_without_dsn():
    assert init_monitoring("", "production") is False


def test_scrub_removes_client_data():
    ev = {"request": {"method": "POST", "url": "https://x/datasets/0b7a6f8e-1111-2222-3333-444455556666/analyses?tok=1",
                      "data": {"secret": 1}, "cookies": {"access": "a"}, "headers": {"Authorization": "x"}},
          "user": {"ip_address": "1.2.3.4"},
          "exception": {"values": [{"value": "boom pour awa@ex.com", "stacktrace": {"frames": [{"vars": {"df": "lignes"}}]}}]},
          "breadcrumbs": {"values": [{"message": "envoi à awa@ex.com", "data": {"url": "/x"}}]}}
    out = scrub(ev)
    assert out["request"] == {"method": "POST", "url": "https://x/datasets/{id}/analyses"}
    assert "user" not in out
    assert out["exception"]["values"][0]["value"] == "boom pour {e-mail}"
    assert "vars" not in out["exception"]["values"][0]["stacktrace"]["frames"][0]
    assert out["breadcrumbs"]["values"][0] == {"message": "envoi à {e-mail}"}


def test_unexpected_error_is_reported(client, monkeypatch):
    Capture.events = []
    assert init_monitoring("https://cle@o0.ingest.sentry.io/1", "test", transport=Capture)
    try:
        u = register(client)
        pid = client.post("/projects", json={"name": "P"}).json()["id"]
        ds = upload_csv(client, pid).json()
        from app.routers import analyses

        def boom(df, params):
            raise RuntimeError("panne inattendue")
        model, _ = analyses.REGISTRY["descriptive"]
        monkeypatch.setitem(analyses.REGISTRY, "descriptive", (model, boom))
        r = client.post(f"/datasets/{ds['id']}/analyses", json={"kind": "descriptive", "params": {}})
        assert r.status_code == 500
        sentry_sdk.flush()
        assert Capture.events, "aucune erreur transmise"
        ev = Capture.events[-1]
        text = str(ev)
        assert "panne inattendue" in text
        assert u["email"] not in text and "'vars'" not in text
    finally:
        sentry_sdk.init()  # client désactivé pour les autres tests
