"""Prévisions côté API : analyse enregistrée, droits de l'offre, intégration à l'analyse automatique, au modèle
« Ventes » et aux rapports."""
import io

import numpy as np
import pandas as pd

from .conftest import register, set_plan, upload_csv


def _csv(n=36):
    rng = np.random.default_rng(5)
    idx = pd.date_range("2024-01-01", periods=n, freq="MS")
    y = 500 + np.arange(n) * 10 + 80 * np.sin(2 * np.pi * np.arange(n) / 12) + rng.normal(0, 15, n)
    df = pd.DataFrame({"mois": idx.strftime("%d/%m/%Y"), "ventes": y.round(1),
                       "canal": rng.choice(["Web", "Boutique"], n)})
    buf = io.StringIO()
    df.to_csv(buf, index=False)
    return buf.getvalue()


def _setup(client, plan="STARTER"):
    u = register(client)
    set_plan(u["organization_id"], plan)
    pid = client.post("/projects", json={"name": "Prévisions"}).json()["id"]
    return pid, upload_csv(client, pid, _csv()).json()["id"]


def test_forecast_analysis_is_saved_and_reportable(client):
    pid, ds = _setup(client)
    r = client.post(f"/datasets/{ds}/analyses", json={"kind": "forecast", "params": {"date": "mois", "value": "ventes", "horizon": "6"}})
    assert r.status_code == 201, r.text
    res = r.json()["result"]
    assert res["frequency"] == "M" and len(res["forecast"]) == 6 and res["forecast"][0]["date"] == "2027-01-01"
    rep = client.post(f"/projects/{pid}/reports", json={"title": "Prévisions", "analysis_ids": [r.json()["id"]], "format": "pdf"})
    assert rep.status_code == 201, rep.text
    assert client.get(f"/reports/{rep.json()['id']}/download").status_code == 200


def test_forecast_needs_starter(client):
    _, ds = _setup(client, plan="FREE")
    r = client.post(f"/datasets/{ds}/analyses", json={"kind": "forecast", "params": {"date": "mois", "value": "ventes"}})
    assert r.status_code == 403
    out = client.post(f"/datasets/{ds}/auto-analysis").json()
    assert any(item["title"].startswith("Prévoir ventes") for item in out["locked"])


def test_auto_analysis_and_sales_template_forecast(client):
    _, ds = _setup(client)
    out = client.post(f"/datasets/{ds}/auto-analysis").json()
    text = " ".join(f["text"] for f in out["key_findings"] + out["other_findings"])
    assert "Prévision de « ventes » pour les 6 prochains mois" in text
    t = client.post(f"/datasets/{ds}/usage-templates/ventes",
                    json={"roles": {"montant": "ventes", "groupes": ["canal"], "date": "mois"}}).json()
    assert any(f["kind"] == "forecast" for f in t["key_findings"] + t["other_findings"])
    bad = client.post(f"/datasets/{ds}/usage-templates/ventes",
                      json={"roles": {"montant": "ventes", "groupes": ["canal"], "date": "canal"}})
    assert bad.status_code == 422 and "dates lisibles" in bad.json()["detail"]
