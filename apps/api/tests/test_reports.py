"""Rapports : contenu vérifié contre les résultats enregistrés, dans les 4 formats ; droits par offre ; paramètres."""
import csv
import io

import pytest

from .conftest import make_client, register, set_plan, upload_csv

CSV = "groupe,valeur,x\n" + "\n".join(
    f"{'ABC'[i % 3]},{10 + (i % 7) + (i % 3) * 2},{i * 0.5 + (i % 4)}" for i in range(60))


@pytest.fixture
def setup(client):
    u = register(client)
    set_plan(u["organization_id"], "PROFESSIONAL")
    pid = client.post("/projects", json={"name": "Lots 2026"}).json()["id"]
    ds = upload_csv(client, pid, CSV).json()
    runs = [("anova_oneway", {"value": "valeur", "group": "groupe"}), ("descriptive", {"columns": ["valeur", "x"]}),
            ("linear_regression", {"target": "valeur", "features": ["x"]}), ("correlation", {})]
    ans = [client.post(f"/datasets/{ds['id']}/analyses", json={"kind": k, "params": p}).json() for k, p in runs]
    return pid, ans


def _make(client, pid, ans, fmt, **kw):
    body = {"title": "Contrôle des lots", "objective": "Comparer les lots", "analysis_ids": [a["id"] for a in ans],
            "format": fmt, **kw}
    r = client.post(f"/projects/{pid}/reports", json=body)
    assert r.status_code == 201, r.text
    d = client.get(f"/reports/{r.json()['id']}/download")
    assert d.status_code == 200
    return r.json(), d


def test_pdf_contains_real_values(client, setup):
    from pypdf import PdfReader
    pid, ans = setup
    meta, d = _make(client, pid, ans, "pdf")
    assert d.content[:4] == b"%PDF" and d.headers["content-type"] == "application/pdf"
    text = " ".join(p.extract_text() for p in PdfReader(io.BytesIO(d.content)).pages)
    for section in ("Présentation des données", "Objectif de l'étude", "Méthodologie", "Résultats", "Interprétations",
                    "Conclusion", "Limites de l'analyse", "Comparer les lots"):
        assert section in text, section
    f = ans[0]["result"]["statistic"]
    assert f"{f:.4f}".rstrip("0").replace(".", ",") in text  # F de l'ANOVA, tel que calculé
    assert ans[0]["result"]["decision"] in text


def test_docx_xlsx_csv(client, setup):
    from docx import Document
    from openpyxl import load_workbook
    pid, ans = setup
    _, d = _make(client, pid, ans, "docx", conclusion="Les lots sont conformes.")
    doc = Document(io.BytesIO(d.content))
    heads = [p.text for p in doc.paragraphs if p.style.name.startswith("Heading")]
    assert "7. Limites de l'analyse" in heads and "Les lots sont conformes." in [p.text for p in doc.paragraphs]
    assert len(doc.inline_shapes) >= 3  # boxplot, histogrammes, résidus, corrélation
    _, d = _make(client, pid, ans, "xlsx")
    wb = load_workbook(io.BytesIO(d.content))
    assert wb.sheetnames[0] == "Synthèse" and {"A1", "A2", "A3", "A4"} <= set(wb.sheetnames)
    r2 = next(row[1] for row in wb["A3"].iter_rows(values_only=True) if row[0] == "R²")
    assert isinstance(r2, float) and r2 == pytest.approx(ans[2]["result"]["r2"], rel=1e-12)  # valeur numérique, pas du texte
    _, d = _make(client, pid, ans, "csv")
    rows = list(csv.reader(io.StringIO(d.content.decode("utf-8-sig")), delimiter=";"))
    p = next(r for r in rows if r[0] == ans[0]["id"] and r[2] == "p_value")
    assert float(p[3]) == pytest.approx(ans[0]["result"]["p_value"])


def test_report_rights_and_isolation(client, setup):
    pid, ans = setup
    meta, _ = _make(client, pid, ans[:1], "pdf")
    assert [r["id"] for r in client.get("/reports").json()] == [meta["id"]]
    other = make_client()
    register(other, "b@example.com")
    assert other.get(f"/reports/{meta['id']}/download").status_code == 404
    pid2 = other.post("/projects", json={"name": "x"}).json()["id"]
    r = other.post(f"/projects/{pid2}/reports", json={"title": "t", "analysis_ids": [ans[0]["id"]], "format": "pdf"})
    assert r.status_code == 403  # offre FREE : export non inclus
    set_plan(other.get("/auth/me").json()["organization_id"], "STARTER")
    r = other.post(f"/projects/{pid2}/reports", json={"title": "t", "analysis_ids": [ans[0]["id"]], "format": "pdf"})
    assert r.status_code == 404  # analyse d'une autre organisation
    assert client.delete(f"/reports/{meta['id']}").status_code == 204
    assert client.get("/reports").json() == []


def test_settings_profile_password_org_logo(client, setup):
    from PIL import Image
    assert client.patch("/auth/me", json={"full_name": "Koffi A."}).json()["full_name"] == "Koffi A."
    assert client.post("/auth/change-password", json={"current_password": "faux-mot-de-passe",
                                                      "new_password": "nouveau-mdp-solide"}).status_code == 403
    assert client.post("/auth/change-password", json={"current_password": "motdepasse-solide",
                                                      "new_password": "nouveau-mdp-solide"}).status_code == 204
    assert client.get("/auth/me").status_code == 200  # session courante conservée
    fresh = make_client()
    assert fresh.post("/auth/login", json={"email": "a@example.com", "password": "nouveau-mdp-solide"}).status_code == 200
    assert client.patch("/organization", json={"name": "SCCI Labo"}).json()["name"] == "SCCI Labo"
    assert client.put("/organization/logo", files={"file": ("l.png", b"pas une image", "image/png")}).status_code == 422
    buf = io.BytesIO()
    Image.new("RGB", (120, 40), "#0B1F4B").save(buf, "PNG")
    assert client.put("/organization/logo", files={"file": ("l.png", buf.getvalue(), "image/png")}).status_code == 200
    assert client.get("/organization").json()["has_logo"] is True
    assert client.get("/organization/logo").content == buf.getvalue()
    pid, ans = setup
    _, d = _make(client, pid, ans[:1], "pdf")
    from pypdf import PdfReader
    reader = PdfReader(io.BytesIO(d.content))
    assert "SCCI Labo" in reader.pages[0].extract_text() and len(reader.pages[0].images) >= 1
    assert client.delete("/organization/logo").status_code == 204
    assert client.get("/organization/logo").status_code == 404


def test_new_chart_kinds(client, setup):
    pid, ans = setup
    ds_id = ans[0]["dataset_id"]
    for kind, params in [("pie", {"column": "groupe"}), ("line", {"x": "x", "y": "valeur"}),
                         ("violin", {"value": "valeur", "group": "groupe"}), ("pca", {"color": "groupe"})]:
        r = client.post(f"/datasets/{ds_id}/charts", json={"kind": kind, "params": params})
        assert r.status_code == 200, (kind, r.text)
    pca = r.json()["data"]
    assert abs(sum(pca["explained_variance_ratio"]) - 1) < 1e-9 and pca["scores"][0]["group"] in "ABC"
    assert client.post(f"/datasets/{ds_id}/charts", json={"kind": "pca", "params": {"columns": ["x"]}}).status_code == 422


def test_usage_counters_and_activity(client, setup):
    pid, ans = setup
    u = client.get("/usage").json()
    assert u["analyses_total"] == 4 and u["models_trained"] == 0
    ds_id = ans[0]["dataset_id"]
    r = client.post(f"/datasets/{ds_id}/analyses", json={"kind": "ml_regression", "params": {
        "target": "valeur", "features": ["x"], "algorithm": "linear"}})
    assert r.status_code == 201, r.text
    assert client.get("/usage").json()["models_trained"] == 1
    events = [a["event"] for a in client.get("/activity").json()]
    assert events[0] == "analysis.run" and "dataset.uploaded" in events and "project.created" in events
    assert "auth.login" not in events
    other = make_client()
    register(other, "b@example.com")
    assert other.get("/activity").json() == []


def test_public_plans_match_limits(client):
    from app.plans import PLANS
    r = client.get("/plans").json()  # sans authentification
    assert [p["plan"] for p in r] == list(PLANS)
    free = r[0]
    assert free["max_projects"] == PLANS["FREE"].max_projects and free["machine_learning"] is False
