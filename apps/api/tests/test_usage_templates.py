"""Modèles par usage : validation des rôles, analyses adaptées au métier, calculs Pareto et capabilité."""
import io

import numpy as np
import pandas as pd

from .conftest import register, set_plan


def _upload(client, df: pd.DataFrame, plan="STARTER"):
    owner = register(client)
    set_plan(owner["organization_id"], plan)
    pid = client.post("/projects", json={"name": "P"}).json()["id"]
    buf = io.StringIO()
    df.to_csv(buf, index=False)
    r = client.post(f"/projects/{pid}/datasets", files={"file": ("d.csv", buf.getvalue().encode(), "text/csv")})
    assert r.status_code == 201, r.text
    return r.json()["id"], pid


def _ventes(n=150):
    rng = np.random.default_rng(3)
    region = rng.choice(["Abidjan", "Bouaké", "Yamoussoukro"], n, p=[0.6, 0.25, 0.15])
    remise = rng.uniform(0, 20, n)
    montant = np.where(region == "Abidjan", 200.0, 120.0) + 4 * remise + rng.normal(0, 15, n)
    return pd.DataFrame({"region": region, "remise": remise, "montant": montant})


def test_list_templates(client):
    register(client)
    ids = [t["id"] for t in client.get("/usage-templates").json()]
    assert ids == ["ventes", "qualite", "enquete", "finances", "rh"]


def test_ventes_template(client):
    ds, pid = _upload(client, _ventes())
    r = client.post(f"/datasets/{ds}/usage-templates/ventes",
                    json={"roles": {"montant": "montant", "groupes": ["region"], "facteurs": ["remise"]}})
    assert r.status_code == 200, r.text
    out = r.json()
    text = " ".join(f["text"] for f in out["key_findings"] + out["other_findings"])
    assert out["title"] == "Ventes et commerce"
    assert "Répartition du total de « montant » selon « region »" in text
    assert "« montant » diffère selon « region »" in text
    assert "« remise » explique" in text and "« remise » : +" in text      # effet de la remise construit dans les données
    assert len(client.get(f"/projects/{pid}/analyses").json()) == out["analyses_created"]


def test_role_validation(client):
    ds, _ = _upload(client, _ventes())
    bad = [({"montant": "region", "groupes": ["region"]}, "nombres"),
           ({"groupes": ["region"]}, "Indiquez"),
           ({"montant": "montant", "groupes": ["remise"]}, "valeurs différentes"),
           ({"montant": "montant", "groupes": ["region"], "inconnu": 1}, "inconnu"),
           ({"montant": "montant", "groupes": ["region"], "facteurs": ["montant"]}, "un seul rôle")]
    for roles, msg in bad:
        r = client.post(f"/datasets/{ds}/usage-templates/ventes", json={"roles": roles})
        assert r.status_code == 422 and msg in str(r.json()["detail"]), (roles, r.text)
    assert client.post(f"/datasets/{ds}/usage-templates/autre", json={"roles": {}}).status_code == 404


def _qualite_df():
    rng = np.random.default_rng(4)
    n = 90
    return pd.DataFrame({"lot": rng.choice(["L1", "L2", "L3"], n), "teneur": rng.normal(10, 0.2, n),
                         "defaut": rng.choice(["Rayure", "Bulle", "Tache", "Couleur"], n, p=[0.5, 0.3, 0.15, 0.05])})


ROLES_Q = {"mesure": "teneur", "lot": "lot", "defaut": "defaut", "lsl": "9,5", "usl": "10.5"}


def test_qualite_template_on_business(client):
    ds, pid = _upload(client, _qualite_df(), plan="BUSINESS")
    out = client.post(f"/datasets/{ds}/usage-templates/qualite", json={"roles": ROLES_Q}).json()
    text = " ".join(f["text"] for f in out["key_findings"] + out["other_findings"])
    assert "Cpk" in text and "Pareto de « defaut »" in text and not out["locked"]
    kinds = {a["kind"] for a in client.get(f"/projects/{pid}/analyses").json()}
    assert {"capability", "pareto"} <= kinds


def test_qualite_template_gating_by_plan(client):
    ds, pid = _upload(client, _qualite_df(), plan="FREE")
    out = client.post(f"/datasets/{ds}/usage-templates/qualite", json={"roles": ROLES_Q}).json()
    locked = {i["title"]: i["needs"] for i in out["locked"]}
    assert locked["Capabilité de teneur"] == "Starter" and set(locked.values()) == {"Starter"}  # Pareto inclus dès Free
    assert "Pareto de « defaut »" in " ".join(f["text"] for f in out["key_findings"])
