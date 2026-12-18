"""Chimiométrie dans l'API : PLS (Professional) et profil d'exactitude (Business), résultats et rapports."""
import numpy as np

from .conftest import register, set_plan, upload_csv


def _accuracy_csv():
    rng = np.random.default_rng(5)
    lines = ["niveau,jour,reference,reponse,plan"]
    for d in range(1, 4):
        for x in (0.4, 2.0, 4.0):
            for _ in range(2):
                lines.append(f"N{x},J{d},{x},{68 * x + 0.5 + rng.normal(0, .4):.4f},etalonnage")
            for _ in range(3):
                lines.append(f"N{x},J{d},{x},{68 * x * (1 + rng.normal(0, .02)) + 0.5:.4f},validation")
    return "\n".join(lines)


def _pls_csv():
    rng = np.random.default_rng(1)
    lat = rng.normal(size=(40, 2))
    X = lat @ rng.normal(size=(2, 5)) + rng.normal(scale=.1, size=(40, 5))
    y = 2 * lat[:, 0] + lat[:, 1]
    return "a,b,c,d,e,y\n" + "\n".join(",".join(f"{v:.5f}" for v in [*row, t]) for row, t in zip(X, y))


def test_plans_and_reports(client):
    u = register(client)
    pid = client.post("/projects", json={"name": "Labo"}).json()["id"]
    acc = upload_csv(client, pid, _accuracy_csv(), "validation.csv").json()["id"]
    params = {"level": "niveau", "series": "jour", "reference": "reference", "response": "reponse",
              "plan": "plan", "calibration_value": "etalonnage", "model": "best"}
    set_plan(u["organization_id"], "PROFESSIONAL")
    assert client.post(f"/datasets/{acc}/analyses", json={"kind": "accuracy_profile", "params": params}).status_code == 403
    set_plan(u["organization_id"], "BUSINESS")
    a = client.post(f"/datasets/{acc}/analyses", json={"kind": "accuracy_profile", "params": params})
    assert a.status_code == 201, a.text
    assert a.json()["result"]["valid"] is True and len(a.json()["result"]["levels"]) == 3
    pls_ds = upload_csv(client, pid, _pls_csv(), "pls.csv").json()["id"]
    p = client.post(f"/datasets/{pls_ds}/analyses", json={"kind": "pls_regression", "params": {"target": "y", "features": list("abcde")}})
    assert p.status_code == 201, p.text
    assert p.json()["result"]["q2"] > 0.8
    for fmt in ("pdf", "docx", "xlsx"):
        r = client.post(f"/projects/{pid}/reports", json={"title": "Validation", "analysis_ids": [a.json()["id"], p.json()["id"]], "format": fmt})
        assert r.status_code == 201, (fmt, r.text)


def test_accuracy_plan_workbook_generated_then_analyzed(client):
    import base64
    u = register(client)
    pid = client.post("/projects", json={"name": "Validation"}).json()["id"]
    body = {"demo": "feinberg"}
    set_plan(u["organization_id"], "PROFESSIONAL")
    assert client.post("/accuracy/plan", json=body).status_code == 403
    set_plan(u["organization_id"], "BUSINESS")
    assert client.post("/accuracy/plan", json={"K": 1}).status_code == 422
    r = client.post("/accuracy/plan", json=body)
    assert r.status_code == 200 and r.json()["filename"].endswith(".xlsx")
    up = client.post(f"/projects/{pid}/datasets", files={"file": ("plan.xlsx", base64.b64decode(r.json()["content"]),
                     "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")})
    assert up.status_code == 201, up.text
    params = {"level": "Niveau", "series": "Série", "reference": "X", "response": "Y", "plan": "Plan",
              "calibration_value": "Étalonnage", "model": "best_weighted", "lam": 0.1, "beta": 0.8,
              "method_name": "Vitamine B3 <HPLC>", "unit": "mg/L"}
    a = client.post(f"/datasets/{up.json()['id']}/analyses", json={"kind": "accuracy_profile", "params": params})
    assert a.status_code == 201, a.text
    res = a.json()["result"]
    assert len(res["levels"]) == 3 and res["method_name"] == "Vitamine B3 <HPLC>"
    assert all(len(c["candidates"]) == 8 for c in res["calibration"])
