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


def _setup(client, plan="PROFESSIONAL"):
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


def test_forecast_needs_professional(client):
    _, ds = _setup(client, plan="STARTER")
    r = client.post(f"/datasets/{ds}/analyses", json={"kind": "forecast", "params": {"date": "mois", "value": "ventes"}})
    assert r.status_code == 403
    out = client.post(f"/datasets/{ds}/auto-analysis").json()
    assert any(item["title"].startswith("Prévoir ventes") and item["needs"] == "Professional" for item in out["locked"])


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


def test_plans_follow_complexity(client):
    _, ds = _setup(client, plan="STARTER")
    run = lambda kind, **p: client.post(f"/datasets/{ds}/analyses", json={"kind": kind, "params": p}).status_code
    assert run("control_chart", value="ventes") == 201 and run("pareto", category="canal") == 201
    assert run("forecast", date="date", value="ventes") == 403
    plans = {p["plan"]: p for p in client.get("/plans").json()}
    assert plans["FREE"]["pareto"] and not plans["FREE"]["hypothesis_tests"]
    assert plans["STARTER"]["quality_tools"] and not plans["FREE"]["quality_tools"]
    assert plans["PROFESSIONAL"]["multivariate"] and plans["PROFESSIONAL"]["pls"] and not plans["STARTER"]["multivariate"]
    assert plans["BUSINESS"]["method_validation"] and not plans["PROFESSIONAL"]["method_validation"]
    assert plans["PROFESSIONAL"]["forecasting"] and plans["PROFESSIONAL"]["doe"] and not plans["STARTER"]["forecasting"]


def test_quality_tools_on_business_and_in_reports(client):
    pid, ds = _setup(client, plan="BUSINESS")
    runs = [("control_chart", {"value": "ventes"}), ("capability", {"value": "ventes", "lsl": 400, "usl": 900}),
            ("pareto", {"category": "canal"})]
    ids = []
    for kind, params in runs:
        r = client.post(f"/datasets/{ds}/analyses", json={"kind": kind, "params": params})
        assert r.status_code == 201, r.text
        ids.append(r.json()["id"])
    assert client.get(f"/analyses/{ids[0]}").json()["result"]["chart"] == "imr"
    for fmt in ("pdf", "docx"):
        rep = client.post(f"/projects/{pid}/reports", json={"title": "Qualité", "analysis_ids": ids, "format": fmt})
        assert rep.status_code == 201, rep.text
        assert client.get(f"/reports/{rep.json()['id']}/download").status_code == 200


def test_gage_rr_business_only_and_report(client):
    rows = ["piece,op,mesure"] + [f"P{i},{o},{10 + i * 0.5 + (0.05 if o == 'B' else 0) + 0.01 * k}"
                                  for i in range(1, 11) for o in "AB" for k in range(3)]
    u = register(client)
    set_plan(u["organization_id"], "PROFESSIONAL")
    pid = client.post("/projects", json={"name": "MSA"}).json()["id"]
    ds = upload_csv(client, pid, "\n".join(rows)).json()["id"]
    body = {"kind": "gage_rr", "params": {"part": "piece", "operator": "op", "value": "mesure", "tolerance": 6}}
    assert client.post(f"/datasets/{ds}/analyses", json=body).status_code == 403
    set_plan(u["organization_id"], "BUSINESS")
    r = client.post(f"/datasets/{ds}/analyses", json=body)
    assert r.status_code == 201, r.text
    assert r.json()["result"]["n_parts"] == 10 and r.json()["result"]["ndc"] >= 5
    rep = client.post(f"/projects/{pid}/reports", json={"title": "MSA", "analysis_ids": [r.json()["id"]], "format": "pdf"})
    assert rep.status_code == 201 and client.get(f"/reports/{rep.json()['id']}/download").status_code == 200


def test_doe_design_and_analysis_on_professional(client):
    u = register(client)
    set_plan(u["organization_id"], "STARTER")
    design = {"factors": [{"name": "temp", "low": 150, "high": 180}, {"name": "cat", "low": "A", "high": "B"}], "replicates": 2}
    assert client.post("/doe/design", json=design).status_code == 403
    set_plan(u["organization_id"], "PROFESSIONAL")
    d = client.post("/doe/design", json=design)
    assert d.status_code == 200 and d.json()["n_runs"] == 8
    rows = ["temp,cat,rendement"] + [f"{r['temp']},{r['cat']},{50 + (5 if r['temp'] == 180 else -5) + i * 0.1}"
                                     for i, r in enumerate(d.json()["rows"])]
    pid = client.post("/projects", json={"name": "DOE"}).json()["id"]
    ds = upload_csv(client, pid, "\n".join(rows)).json()["id"]
    r = client.post(f"/datasets/{ds}/analyses", json={"kind": "doe_factorial", "params": {"factors": ["temp", "cat"], "response": "rendement"}})
    assert r.status_code == 201, r.text
    top = r.json()["result"]["effects"][0]
    assert top["term"] == "temp" and top["significant"]
    rep = client.post(f"/projects/{pid}/reports", json={"title": "DOE", "analysis_ids": [r.json()["id"]], "format": "docx"})
    assert rep.status_code == 201 and client.get(f"/reports/{rep.json()['id']}/download").status_code == 200
