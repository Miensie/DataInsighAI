"""Modèles par usage : validation des rôles, analyses adaptées au métier, calculs Pareto et capabilité."""
import io

import numpy as np
import pandas as pd

from app.usage_templates import capability, pareto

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


def test_qualite_template_and_free_plan(client):
    rng = np.random.default_rng(4)
    n = 90
    lot = rng.choice(["L1", "L2", "L3"], n)
    df = pd.DataFrame({"lot": lot, "teneur": rng.normal(10, 0.2, n),
                       "defaut": rng.choice(["Rayure", "Bulle", "Tache", "Couleur"], n, p=[0.5, 0.3, 0.15, 0.05])})
    ds, pid = _upload(client, df, plan="FREE")
    out = client.post(f"/datasets/{ds}/usage-templates/qualite",
                      json={"roles": {"mesure": "teneur", "lot": "lot", "defaut": "defaut", "lsl": "9,5", "usl": "10.5"}}).json()
    text = " ".join(f["text"] for f in out["key_findings"] + out["other_findings"])
    assert "Cpk" in text and "Pareto de « defaut »" in text
    assert out["locked"]                                                    # comparaisons réservées à Starter
    kinds = {a["kind"] for a in client.get(f"/projects/{pid}/analyses").json()}
    assert kinds <= {"descriptive", "correlation", "normality"}


def test_capability_and_pareto_arithmetic():
    df = pd.DataFrame({"x": [9.0, 10.0, 11.0, 10.0, 10.0, 12.5]})
    f = capability(df, "x", 8.0, 12.0)[0]["text"]
    sd = df["x"].std(ddof=1)
    assert f"Cpk = {round((12 - df['x'].mean()) / (3 * sd), 2)}".replace(".", ",") in f
    assert "1 mesure(s) sur 6 hors spécification" in f
    p = pareto(pd.DataFrame({"d": ["a"] * 6 + ["b"] * 3 + ["c"]}), "d")[0]["text"]
    assert "2 type(s) sur 3 représentent 80 % des cas" in p and "a : 60 % (6)" in p
