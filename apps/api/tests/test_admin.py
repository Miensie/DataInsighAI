"""Page de suivi administrateur : accès réservé, statistiques et offre de test sans paiement."""
from datetime import datetime, timedelta, timezone

import pytest

from app.config import get_settings
from app.db import SessionLocal
from app.models import Organization, Payment, User
from tests.conftest import make_client

PWD = "motdepasse-solide-123"


@pytest.fixture
def admin_env(monkeypatch):
    monkeypatch.setattr(get_settings(), "admin_emails", "Admin@Example.com, autre@example.com")


def _register(c, email):
    r = c.post("/auth/register", json={"email": email, "password": PWD, "full_name": email.split("@")[0]})
    assert r.status_code == 201, r.text
    return r.json()


def test_admin_routes_hidden_for_regular_users(admin_env):
    with make_client() as c:
        _register(c, "client@example.com")
        assert c.get("/auth/me").json()["is_admin"] is False
        assert c.get("/admin/overview").status_code == 404
        assert c.post("/admin/my-plan", json={"plan": "BUSINESS"}).status_code == 404


def test_admin_overview_counts_and_excludes_admin_workspace(admin_env):
    with make_client() as c1:
        _register(c1, "client@example.com")
        p = c1.post("/projects", json={"name": "P"}).json()
        c1.post(f"/projects/{p['id']}/datasets", files={"file": ("d.csv", b"g,x\na,1\nb,2\na,3\nb,4\n", "text/csv")})
        ds = c1.get(f"/projects/{p['id']}/datasets").json()[0]
        assert c1.post(f"/datasets/{ds['id']}/auto-analysis", json={}).status_code == 200
    with make_client() as c2:
        _register(c2, "inactif@example.com")
    with make_client() as a:
        _register(a, "admin@example.com")
        assert a.get("/auth/me").json()["is_admin"] is True
        # deux achats du même espace : 1 acheteur, 1 renouvellement
        with SessionLocal() as db:
            org_id = db.query(User).filter_by(email="client@example.com").one().organization_id
            now = datetime.now(timezone.utc)
            for k, amount in enumerate(["7 000 FCFA", "14 500 FCFA"]):
                db.add(Payment(organization_id=org_id, offer_id="x", plan="STARTER" if k == 0 else "PROFESSIONAL", days=30,
                               status="completed", amount=amount, applied_at=now - timedelta(days=40 - 35 * k), created_by="u"))
            org = db.get(Organization, org_id); org.plan = "PROFESSIONAL"; org.plan_expires_at = now + timedelta(days=3)
            db.commit()
        r = a.get("/admin/overview")
        assert r.status_code == 200, r.text
        o = r.json()
        assert o["signups"]["users"] == 2 and o["signups"]["workspaces"] == 2  # l'administrateur n'est pas compté
        assert o["activation"]["users_with_analysis"] == 1 and o["activation"]["share_users_with_analysis"] == 0.5
        steps = {s["step"]: s["count"] for s in o["activation"]["funnel"]}
        assert steps["Fichier importé"] == 1 and steps["Analyse lancée"] == 1 and steps["Pass acheté"] == 1
        assert o["sales"]["count"] == 2 and o["sales"]["amount"] == 21_500
        assert o["renewals"]["renewed"] == 1 and o["renewals"]["rate"] == 1 and o["renewals"]["renewal_sales"] == 1
        assert [e["email"] for e in o["renewals"]["expiring_7_days"]] == ["client@example.com"]
        assert o["sales"]["recent"][0]["renewal"] is True


def test_admin_can_test_every_plan_without_paying(admin_env):
    with make_client() as a:
        _register(a, "admin@example.com")
        assert a.post("/admin/my-plan", json={"plan": "INCONNU"}).status_code == 422
        assert a.post("/admin/my-plan", json={"plan": "BUSINESS"}).json() == {"plan": "BUSINESS"}
        u = a.get("/usage").json()
        assert u["plan"] == "BUSINESS"
        with SessionLocal() as db:
            org = db.query(Organization).one()
            assert org.plan_expires_at is None  # pas d'échéance : l'offre ne retombe pas en gratuit
        assert a.post("/admin/my-plan", json={"plan": "FREE"}).json() == {"plan": "FREE"}
