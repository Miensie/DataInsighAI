"""Partage en lecture seule et reprise du travail sur le fichier du mois suivant."""
import time

from .conftest import make_client, register, set_plan, upload_csv

NOV = "region,ventes,remise\n" + "\n".join(f"{'Nord' if i % 2 else 'Sud'},{100 + i * 3 + (20 if i % 2 else 0)},{i % 5}" for i in range(40)) + "\n"
DEC = "region,ventes,remise\n" + "\n".join(f"{'Nord' if i % 2 else 'Sud'},{120 + i * 2 + (5 if i % 2 else 0)},{i % 4}" for i in range(50)) + "\n"


def wait(c, job_id):
    for _ in range(400):
        j = c.get(f"/jobs/{job_id}").json()
        if j["status"] != "pending":
            return j
        time.sleep(0.05)
    raise AssertionError("tâche trop longue")


def _project(c, plan="STARTER"):
    u = register(c)
    set_plan(u["organization_id"], plan)
    p = c.post("/projects", json={"name": "Ventes"}).json()
    nov = upload_csv(c, p["id"], NOV, "ventes_novembre.csv").json()
    return u, p, nov


def test_share_analysis_read_only_then_revoke(client):
    _, p, nov = _project(client)
    a = client.post(f"/datasets/{nov['id']}/analyses", json={"kind": "ttest_independent", "params": {"value": "ventes", "group": "region"}}).json()
    s = client.post("/shares", json={"target_type": "analysis", "target_id": a["id"], "expires_in_days": 30})
    assert s.status_code == 201, s.text
    s = s.json()
    token = s["url"].rsplit("/", 1)[1]
    assert s["active"] and len(token) >= 40
    with make_client() as anon:  # sans compte
        pub = anon.get(f"/public/shares/{token}")
        assert pub.status_code == 200
        body = pub.json()
        assert body["analysis"]["kind"] == "ttest_independent" and "p_value" in body["analysis"]["result"]
        assert body["project"] == "Ventes" and "rows" not in body  # ni données, ni accès au projet
        assert anon.get(f"/projects/{p['id']}/analyses").status_code == 401
        assert anon.get(f"/public/shares/{token}/file").status_code == 404  # pas de fichier pour une analyse
    assert client.get("/shares", params={"target_type": "analysis", "target_id": a["id"]}).json()[0]["views"] == 1
    # un autre espace ne peut ni lister ni révoquer
    with make_client() as other:
        register(other, "b@example.com")
        assert other.post("/shares", json={"target_type": "analysis", "target_id": a["id"]}).status_code == 404
        assert other.delete(f"/shares/{s['id']}").status_code == 404
    assert client.delete(f"/shares/{s['id']}").status_code == 204
    with make_client() as anon:
        r = anon.get(f"/public/shares/{token}")
        assert r.status_code == 404 and "désactivé" in r.json()["detail"]
        assert anon.get("/public/shares/jeton-invente-1234567890abcdef").status_code == 404


def test_share_report_pdf_preview_and_deletion(client):
    _, p, nov = _project(client)
    a = client.post(f"/datasets/{nov['id']}/analyses", json={"kind": "descriptive", "params": {"columns": ["ventes"]}}).json()
    rep = client.post(f"/projects/{p['id']}/reports", json={"title": "Bilan", "analysis_ids": [a["id"]], "format": "pdf"}).json()
    s = client.post("/shares", json={"target_type": "report", "target_id": rep["id"], "expires_in_days": None}).json()
    token = s["url"].rsplit("/", 1)[1]
    assert s["expires_at"] is None
    with make_client() as anon:
        assert anon.get(f"/public/shares/{token}").json()["report"]["title"] == "Bilan"
        f = anon.get(f"/public/shares/{token}/file")
        assert f.status_code == 200 and f.content[:4] == b"%PDF"
        assert f.headers["content-disposition"].startswith("inline") and f.headers["x-frame-options"] == "SAMEORIGIN"
        assert anon.get(f"/public/shares/{token}/file?download=true").headers["content-disposition"].startswith("attachment")
    client.delete(f"/reports/{rep['id']}")
    with make_client() as anon:
        assert anon.get(f"/public/shares/{token}").status_code == 404


def test_replay_month_redoes_steps_analyses_and_report(client):
    _, p, nov = _project(client)
    r0 = client.post(f"/datasets/{nov['id']}/transforms", json={"steps": [{"op": "fill_missing", "params": {"column": "remise", "strategy": "median"}}]})
    assert r0.status_code == 200, r0.text
    t = client.post(f"/datasets/{nov['id']}/analyses", json={"kind": "ttest_independent", "params": {"value": "ventes", "group": "region"}}).json()
    client.post(f"/datasets/{nov['id']}/analyses", json={"kind": "ttest_independent", "params": {"value": "ventes", "group": "region"}})  # doublon
    d = client.post(f"/datasets/{nov['id']}/analyses", json={"kind": "descriptive", "params": {"columns": ["ventes", "remise"]}}).json()
    rep = client.post(f"/projects/{p['id']}/reports", json={"title": "Bilan mensuel", "objective": "Suivre les ventes",
                                                            "analysis_ids": [d["id"], t["id"]], "format": "docx"}).json()
    dec = upload_csv(client, p["id"], DEC, "ventes_decembre.csv").json()

    src = client.get(f"/datasets/{dec['id']}/replay-sources").json()
    assert [s["id"] for s in src] == [nov["id"]]
    plan = client.get(f"/datasets/{dec['id']}/replay-plan", params={"source": nov["id"]}).json()
    assert len(plan["analyses"]) == 2 and len(plan["steps"]) == 1 and [r["id"] for r in plan["reports"]] == [rep["id"]]

    r = client.post(f"/datasets/{dec['id']}/replay", json={"source_id": nov["id"], "copy_steps": True,
                                                            "analysis_ids": [a["id"] for a in plan["analyses"]], "report_ids": [rep["id"]]})
    assert r.status_code == 202, r.text
    j = wait(client, r.json()["job_id"])
    assert j["status"] == "done", j
    res = j["result"]
    assert res["steps"]["copied"] == 1
    assert all("new_id" in a for a in res["analyses"]) and len(res["analyses"]) == 2
    new_rep = res["reports"][0]
    assert new_rep["title"] == "Bilan mensuel | " + dec["name"] and new_rep["format"] == "docx"
    reports = {x["id"]: x for x in client.get("/reports").json()}
    assert set(reports[new_rep["new_id"]]["analysis_ids"]) == {a["new_id"] for a in res["analyses"]}
    ds = client.get(f"/projects/{p['id']}/datasets").json()
    assert next(x for x in ds if x["id"] == dec["id"])["transform_steps"][0]["op"] == "fill_missing"
    # les nouvelles analyses portent sur le fichier de décembre (résultats différents)
    news = {a["id"]: a for a in client.get(f"/projects/{p['id']}/analyses").json()}
    assert news[res["analyses"][1]["new_id"]]["dataset_id"] == dec["id"]


def test_replay_reports_missing_columns_per_analysis(client):
    _, p, nov = _project(client)
    a = client.post(f"/datasets/{nov['id']}/analyses", json={"kind": "descriptive", "params": {"columns": ["remise"]}}).json()
    other = upload_csv(client, p["id"], "region,ventes\nNord,1\nSud,2\nNord,3\n", "sans_remise.csv").json()
    j = wait(client, client.post(f"/datasets/{other['id']}/replay", json={"source_id": nov["id"], "analysis_ids": [a["id"]]}).json()["job_id"])
    assert j["status"] == "done" and "error" in j["result"]["analyses"][0]
    # fichier d'un autre projet refusé
    p2 = client.post("/projects", json={"name": "Autre"}).json()
    x = upload_csv(client, p2["id"], NOV, "x.csv").json()
    assert client.post(f"/datasets/{x['id']}/replay", json={"source_id": nov["id"], "analysis_ids": [a["id"]]}).status_code == 422
