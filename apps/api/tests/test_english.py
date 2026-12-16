"""Version anglaise : en-tête X-Lang, langue enregistrée sur le compte, résultats et rapports en anglais."""
import io

import docx

from datainsight_engine.i18n import T, using_lang

from .conftest import register, set_plan, upload_csv

CSV = "groupe,valeur,x\n" + "\n".join(
    f"{'ABC'[i % 3]},{10 + (i % 7) + (i % 3) * 2},{i * 0.5 + (i % 4)}" for i in range(60))
EN = {"X-Lang": "en"}


def test_translation_helper():
    assert T("Moyenne") == "Moyenne"
    with using_lang("en"):
        assert T("Moyenne") == "Mean"
        assert T("phrase absente du dictionnaire") == "phrase absente du dictionnaire"


def test_account_locale(client):
    u = register(client)
    assert u.get("locale", "fr") == "fr"
    me = client.patch("/auth/me", json={"locale": "en"})
    assert me.status_code == 200 and me.json()["locale"] == "en"
    assert client.get("/auth/me").json()["locale"] == "en"
    assert client.patch("/auth/me", json={"locale": "de"}).status_code == 422
    r = client.patch("/auth/me", json={"full_name": "Koffi"}).json()
    assert r["full_name"] == "Koffi" and r["locale"] == "en"


def test_results_errors_and_report_in_english(client):
    u = register(client)
    set_plan(u["organization_id"], "PROFESSIONAL")
    pid = client.post("/projects", json={"name": "Lots"}).json()["id"]
    ds = upload_csv(client, pid, CSV).json()
    a = client.post(f"/datasets/{ds['id']}/analyses", json={"kind": "anova_oneway", "params": {"value": "valeur", "group": "groupe"}},
                    headers=EN)
    assert a.status_code == 201, a.text
    body = str(a.json())
    assert "H0" in body and "Rejet de H0" not in body and "Non-rejet" not in body
    fr = client.post(f"/datasets/{ds['id']}/analyses", json={"kind": "inconnue", "params": {}})
    en = client.post(f"/datasets/{ds['id']}/analyses", json={"kind": "inconnue", "params": {}}, headers=EN)
    assert fr.status_code == en.status_code and fr.json() != en.json()

    r = client.post(f"/projects/{pid}/reports", headers=EN, json={"title": "Lots", "objective": "Compare batches",
                                                                   "analysis_ids": [a.json()["id"]], "format": "docx"})
    assert r.status_code == 201, r.text
    d = client.get(f"/reports/{r.json()['id']}/download")
    text = "\n".join(p.text for p in docx.Document(io.BytesIO(d.content)).paragraphs)
    assert "Methodology" in text and "Méthodologie" not in text
