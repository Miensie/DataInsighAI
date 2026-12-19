"""Prédictions sur de nouvelles données, analyses multivariées et équipe (invitations)."""
from app.db import SessionLocal
from app.models import TrainedModel

from .conftest import make_client, register, set_plan, upload_csv

TRAIN = "x1,x2,cat,y,classe\n" + "\n".join(
    f"{i},{(i * 7) % 13},{'a' if i % 3 else 'b'},{2 * i + (i * 7) % 13 + (5 if i % 3 else 0)},{'haut' if i > 40 else 'bas'}"
    for i in range(80))
NEW = "x1,x2,cat\n" + "\n".join(f"{i},{(i * 5) % 11},{'a' if i % 2 else 'b'}" for i in range(10)) + "\n3,,a\n"


def save_model(c, ds_id, body, expect="done"):
    """Enregistrement d'un modèle : tâche en arrière-plan (202) puis interrogation jusqu'à la fin."""
    import time
    r = c.post(f"/datasets/{ds_id}/models", json=body)
    assert r.status_code == 202, r.text
    job = r.json()["job_id"]
    for _ in range(300):
        j = c.get(f"/model-jobs/{job}").json()
        if j["status"] != "pending":
            break
        time.sleep(0.1)
    assert j["status"] == expect, j
    return j["model"] if expect == "done" else j


def _setup(c, plan="PROFESSIONAL"):
    u = register(c)
    set_plan(u["organization_id"], plan)
    p = c.post("/projects", json={"name": "P"}).json()
    ds = upload_csv(c, p["id"], TRAIN, "train.csv").json()
    new = upload_csv(c, p["id"], NEW, "nouveau.csv").json()
    return u, p, ds, new


def test_train_save_and_predict_regression(client):
    u, p, ds, new = _setup(client)
    body = {"name": "Mon modèle", "task": "regression", "target": "y", "features": ["x1", "x2", "cat"],
            "algorithm": "linear"}
    m = save_model(client, ds["id"], body)
    assert m["feature_schema"] == {"x1": "numeric", "x2": "numeric", "cat": "categorical"}
    assert m["metrics"]["n_final_training"] == 80
    assert client.get(f"/projects/{p['id']}/models").json()[0]["id"] == m["id"]
    # l'entraînement compte comme une analyse (historique + quota)
    assert any(a["kind"] == "ml_regression" for a in client.get(f"/projects/{p['id']}/analyses").json())

    r = client.post(f"/models/{m['id']}/predict", json={"dataset_id": new["id"]})
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["info"]["n_rows"] == 11 and out["info"]["rows_with_imputed_values"] == 1
    assert "prediction" in out["columns"] and len(out["rows"]) == 11
    # le modèle linéaire retrouve à peu près y = 2*x1 + x2 + 5*(cat == a)
    first = out["rows"][1]  # x1=1, x2=5, cat=a  -> 2 + 5 + 5 = 12
    assert abs(first["prediction"] - 12) < 0.5

    r = client.get(f"/models/{m['id']}/predict.csv", params={"dataset_id": new["id"]})
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    assert r.content.decode("utf-8-sig").splitlines()[0] == "x1,x2,cat,prediction"


def test_classification_probabilities_and_missing_columns(client):
    u, p, ds, new = _setup(client)
    m = save_model(client, ds["id"], {"name": "Clf", "task": "classification", "target": "classe",
                                                           "features": ["x1"], "algorithm": "logistic"})
    out = client.post(f"/models/{m['id']}/predict", json={"dataset_id": new["id"]}).json()
    assert set(out["info"]["classes"]) == {"bas", "haut"} and "proba_haut" in out["columns"]
    # un jeu sans la colonne attendue est refusé clairement
    m2 = save_model(client, ds["id"], {"name": "Reg", "task": "regression", "target": "x1",
                                                            "features": ["classe"], "algorithm": "decision_tree"})
    r = client.post(f"/models/{m2['id']}/predict", json={"dataset_id": new["id"]})
    assert r.status_code == 422 and "classe" in r.json()["detail"]


def test_tampered_model_is_never_loaded(client):
    u, p, ds, new = _setup(client)
    m = save_model(client, ds["id"], {"name": "M", "task": "regression", "target": "y",
                                                           "features": ["x1"], "algorithm": "linear"})
    with SessionLocal() as db:
        db.get(TrainedModel, m["id"]).signature = "0" * 64
        db.commit()
    r = client.post(f"/models/{m['id']}/predict", json={"dataset_id": new["id"]})
    assert r.status_code == 409


def test_models_gated_isolated_and_deleted(client):
    u, p, ds, new = _setup(client, plan="STARTER")
    r = client.post(f"/datasets/{ds['id']}/models", json={"name": "M", "task": "regression", "target": "y",
                                                           "features": ["x1"], "algorithm": "linear"})
    assert r.status_code == 403
    set_plan(u["organization_id"], "PROFESSIONAL")
    m = save_model(client, ds["id"], {"name": "M", "task": "regression", "target": "y",
                                                           "features": ["x1"], "algorithm": "linear"})
    with make_client() as other:
        register(other, "b@example.com")
        assert other.get(f"/models/{m['id']}").status_code == 404
        assert other.post(f"/models/{m['id']}/predict", json={"dataset_id": new["id"]}).status_code == 404
    assert client.delete(f"/models/{m['id']}").status_code == 204
    assert client.get(f"/projects/{p['id']}/models").json() == []


def test_multivariate_kinds(client):
    u, p, ds, new = _setup(client, plan="PROFESSIONAL")
    for kind, params in (("pca_analysis", {"columns": ["x1", "x2", "y"]}), ("kmeans", {"columns": ["x1", "y"], "k": 3}),
                         ("hierarchical_clustering", {"columns": ["x1", "y"], "k": 2})):
        r = client.post(f"/datasets/{ds['id']}/analyses", json={"kind": kind, "params": params})
        assert r.status_code == 201, (kind, r.text)
    set_plan(u["organization_id"], "STARTER")
    r = client.post(f"/datasets/{ds['id']}/analyses", json={"kind": "kmeans", "params": {}})
    assert r.status_code == 403


def test_team_invitation_flow_and_limit(client):
    owner = register(client)
    r = client.post("/team/invitations", json={"email": "membre@example.com"})
    assert r.status_code == 403  # FREE : pas d'équipe
    set_plan(owner["organization_id"], "BUSINESS")
    inv = client.post("/team/invitations", json={"email": "Membre@example.com"}).json()
    token = inv["link"].split("token=")[1]
    with make_client() as guest:
        assert guest.get("/team/invitations/lookup", params={"token": token}).json()["email"] == "membre@example.com"
        r = guest.post("/team/invitations/accept", json={"token": token, "password": "motdepasse-solide"})
        assert r.status_code == 201, r.text
        me = guest.get("/auth/me").json()
        assert me["organization_id"] == owner["organization_id"] and me["role"] == "member"
        # le membre voit les projets de l'espace mais ne gère ni l'équipe ni l'abonnement
        p = client.post("/projects", json={"name": "Partagé"}).json()
        assert any(x["id"] == p["id"] for x in guest.get("/projects").json())
        assert guest.post("/team/invitations", json={"email": "x@example.com"}).status_code == 403
        # lien à usage unique
        assert guest.post("/team/invitations/accept", json={"token": token, "password": "motdepasse-solide"}).status_code == 404
    team = client.get("/team").json()
    assert team["max_members"] == 5 and team["seats_used"] == 2
    # limite : 5 places au total (membres + invitations en attente)
    for i in range(3):
        assert client.post("/team/invitations", json={"email": f"m{i}@example.com"}).status_code == 201
    r = client.post("/team/invitations", json={"email": "trop@example.com"})
    assert r.status_code == 403
    # retrait d'un membre : son compte disparaît, l'espace reste
    member_id = next(m["id"] for m in team["members"] if m["role"] == "member")
    assert client.delete(f"/team/members/{member_id}").status_code == 204
    assert client.get("/projects").status_code == 200


def test_member_deletes_only_own_account(client):
    owner = register(client)
    set_plan(owner["organization_id"], "BUSINESS")
    token = client.post("/team/invitations", json={"email": "m@example.com"}).json()["link"].split("token=")[1]
    with make_client() as guest:
        guest.post("/team/invitations/accept", json={"token": token, "password": "motdepasse-solide"})
        r = guest.post("/auth/delete-account", json={"email": "m@example.com", "password": "motdepasse-solide"})
        assert r.status_code == 204
    assert client.get("/auth/me").status_code == 200
    assert len(client.get("/team").json()["members"]) == 1


def test_saving_reuses_identical_evaluation_and_errors_are_reported(client):
    """Après « Entraîner le modèle », l'enregistrement ne refait pas l'évaluation (seul le modèle final est ajusté)."""
    u, p, ds, new = _setup(client)
    params = {"target": "y", "features": ["x1", "x2"], "algorithm": "random_forest", "test_size": 0.2, "random_state": 42, "cv_folds": 3}
    a = client.post(f"/datasets/{ds['id']}/analyses", json={"kind": "ml_regression", "params": params})
    assert a.status_code == 201, a.text
    n_before = len(client.get(f"/projects/{p['id']}/analyses").json())
    m = save_model(client, ds["id"], {"name": "RF", "task": "regression", **params})
    assert m["analysis_id"] == a.json()["id"]
    assert len(client.get(f"/projects/{p['id']}/analyses").json()) == n_before  # pas de nouvelle analyse
    assert m["metrics"]["n_final_training"] == 80 and m["feature_schema"] == {"x1": "numeric", "x2": "numeric"}
    # une erreur pendant l'entraînement est renvoyée par la tâche, avec un message lisible
    j = save_model(client, ds["id"], {"name": "X", "task": "regression", "target": "cat", "features": ["x1"],
                                      "algorithm": "linear"}, expect="error")
    assert j["error"]
    # tâche d'un autre espace : introuvable
    r = client.post(f"/datasets/{ds['id']}/models", json={"name": "Y", "task": "regression", "target": "y", "features": ["x1"], "algorithm": "linear"})
    with make_client() as other:
        register(other, "c@example.com")
        assert other.get(f"/model-jobs/{r.json()['job_id']}").status_code == 404
    import time
    for _ in range(300):  # laisser la tâche se terminer avant la fin du test
        if client.get(f"/model-jobs/{r.json()['job_id']}").json()["status"] != "pending":
            break
        time.sleep(0.1)
