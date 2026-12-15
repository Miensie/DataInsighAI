"""« Analyser mon fichier » : choix automatique des analyses, enregistrement, droits de l'offre et quota."""
import io

import numpy as np
import pandas as pd

from app.auto_analysis import num, pval

from .conftest import register, set_plan


def _csv() -> bytes:
    rng = np.random.default_rng(1)
    n = 120
    region = rng.choice(["Nord", "Sud", "Est"], n)
    canal = rng.choice(["Boutique", "Web"], n)
    base = np.where(region == "Sud", 140.0, 100.0)
    ventes = base + rng.normal(0, 10, n)
    df = pd.DataFrame({"id": range(1, n + 1), "region": region, "canal": canal, "ventes": ventes,
                       "marge": ventes * 0.3 + rng.normal(0, 2, n), "remise": rng.normal(5, 1, n)})
    buf = io.StringIO()
    df.to_csv(buf, index=False)
    return buf.getvalue().encode()


def _dataset(client) -> tuple[str, str]:
    owner = register(client)
    pid = client.post("/projects", json={"name": "Ventes"}).json()["id"]
    r = client.post(f"/projects/{pid}/datasets", files={"file": ("ventes.csv", _csv(), "text/csv")})
    assert r.status_code == 201, r.text
    return owner["organization_id"], r.json()["id"], pid


def test_auto_analysis_on_starter_finds_the_real_effects(client):
    org, ds, pid = _dataset(client)
    set_plan(org, "STARTER")
    r = client.post(f"/datasets/{ds}/auto-analysis")
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["n_rows"] == 120 and "id" not in out["numeric_columns"]
    assert any("identifiant" in t for t in out["quality"])
    keys = " ".join(f["text"] for f in out["key_findings"])
    assert "« ventes » diffère selon « region »" in keys            # effet construit dans les données
    assert "« ventes » et « marge » augmentent ensemble" in keys    # corrélation construite
    assert out["locked"] == [] and out["analyses_created"] >= 4
    saved = client.get(f"/projects/{pid}/analyses").json()
    assert len(saved) == out["analyses_created"]                    # enregistrées dans le projet
    assert all(f["analysis_id"] in {a["id"] for a in saved} for f in out["key_findings"])


def test_auto_analysis_on_free_runs_only_included_methods(client):
    _, ds, pid = _dataset(client)
    out = client.post(f"/datasets/{ds}/auto-analysis").json()
    kinds = {a["kind"] for a in client.get(f"/projects/{pid}/analyses").json()}
    assert kinds <= {"descriptive", "correlation", "normality"}
    assert out["locked"] and all(item["needs"] == "Starter" for item in out["locked"])


def test_auto_analysis_is_isolated(client):
    _, ds, _ = _dataset(client)
    from .conftest import make_client
    with make_client() as other:
        register(other, email="b@example.com")
        assert other.post(f"/datasets/{ds}/auto-analysis").status_code == 404


def test_french_number_format():
    assert num(1234.5) == "1 234" and num(12.3456) == "12,35" and num(0.000123) == "0,000123" and num(2.0) == "2"
    assert pval(0.0004) == "p < 0,001" and pval(0.0421) == "p = 0,042"
