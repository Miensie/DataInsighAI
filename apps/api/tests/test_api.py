import dataclasses
from pathlib import Path

import pandas as pd
import pytest
from sqlalchemy import select
from scipy import stats

from app import plans
from app.config import get_settings
from app.routers import auth as auth_router

from .conftest import CSV, make_client, register, set_plan, upload_csv


def _project(c, name="P1"):
    r = c.post("/projects", json={"name": name})
    assert r.status_code == 201, r.text
    return r.json()["id"]


# ---------------- authentification ----------------
def test_register_login_me_logout(client):
    u = register(client)
    assert client.get("/auth/me").json()["email"] == "a@example.com"
    client.post("/auth/logout")
    assert client.get("/auth/me").status_code == 401
    assert client.post("/auth/login", json={"email": "a@example.com", "password": "mauvais-mot-de-passe"}).status_code == 401
    assert client.post("/auth/login", json={"email": "a@example.com", "password": "motdepasse-solide"}).status_code == 200
    assert u["role"] == "owner"


def test_weak_password_and_duplicate_email(client):
    assert client.post("/auth/register", json={"email": "x@example.com", "password": "court"}).status_code == 422
    register(client)
    assert client.post("/auth/register", json={"email": "A@example.com", "password": "motdepasse-solide"}).status_code == 409


def test_csrf_header_required_for_cookie_auth(client):
    register(client)
    bare = make_client()
    bare.cookies.update(client.cookies)
    bare.headers.pop("X-Requested-With")
    assert bare.get("/projects").status_code == 200  # lecture autorisée
    assert bare.post("/projects", json={"name": "x"}).status_code == 403  # écriture refusée sans en-tête


def test_refresh_rotation_and_reuse_detection(client):
    register(client)
    old = client.cookies.get("refresh_token", path="/auth")
    assert client.post("/auth/refresh").status_code == 200
    new = client.cookies.get("refresh_token", path="/auth")
    assert old != new
    tab = make_client()  # second onglet qui renouvelle au même moment avec l'ancien jeton : toléré 30 s
    tab.cookies.set("refresh_token", old, path="/auth")
    assert tab.post("/auth/refresh").status_code == 200
    from datetime import datetime, timedelta, timezone
    from app.db import SessionLocal
    from app.models import RefreshToken
    from app.security import hash_token
    with SessionLocal() as db:  # plus tard, l'ancien jeton réutilisé = vol suspecté
        db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(old))).revoked_at = \
            datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()
    attacker = make_client()
    attacker.cookies.set("refresh_token", old, path="/auth")
    assert attacker.post("/auth/refresh").status_code == 401  # ancien jeton réutilisé
    assert client.post("/auth/refresh").status_code == 401  # tous les jetons révoqués par précaution


def test_password_reset_flow(client, monkeypatch):
    register(client)
    sent = {}
    monkeypatch.setattr(auth_router, "send_reset_email", lambda e, t: sent.update(email=e, token=t))
    r1 = client.post("/auth/forgot-password", json={"email": "a@example.com"})
    r2 = client.post("/auth/forgot-password", json={"email": "inconnu@example.com"})
    assert r1.json() == r2.json()  # pas d'énumération de comptes
    assert client.post("/auth/reset-password", json={"token": "faux", "new_password": "nouveau-mot-de-passe"}).status_code == 400
    assert client.post("/auth/reset-password", json={"token": sent["token"], "new_password": "nouveau-mot-de-passe"}).status_code == 200
    assert client.post("/auth/reset-password", json={"token": sent["token"], "new_password": "encore-un-autre-mdp"}).status_code == 400  # usage unique
    c2 = make_client()
    assert c2.post("/auth/login", json={"email": "a@example.com", "password": "nouveau-mot-de-passe"}).status_code == 200


# ---------------- isolation entre organisations ----------------
def test_tenant_isolation(client):
    register(client, "a@example.com")
    pid = _project(client)
    ds = upload_csv(client, pid).json()
    an = client.post(f"/datasets/{ds['id']}/analyses", json={"kind": "descriptive", "params": {}}).json()

    other = make_client()
    register(other, "b@example.com")
    assert other.get("/projects").json() == []
    for url in (f"/projects/{pid}", f"/projects/{pid}/datasets", f"/datasets/{ds['id']}",
                f"/datasets/{ds['id']}/preview", f"/analyses/{an['id']}", f"/projects/{pid}/analyses"):
        assert other.get(url).status_code == 404, url
    assert other.delete(f"/projects/{pid}").status_code == 404
    assert other.post(f"/datasets/{ds['id']}/analyses", json={"kind": "descriptive", "params": {}}).status_code == 404
    assert other.post(f"/analyses/{an['id']}/duplicate").status_code == 404
    assert other.post(f"/projects/{pid}/datasets", files={"file": ("d.csv", b"a,b\n1,2\n", "text/csv")}).status_code == 404
    assert client.get(f"/datasets/{ds['id']}").status_code == 200  # le propriétaire n'est pas impacté


# ---------------- quotas côté serveur ----------------
def test_project_quota(client):
    register(client)
    for i in range(3):
        _project(client, f"p{i}")
    r = client.post("/projects", json={"name": "p4"})
    assert r.status_code == 403 and r.json()["detail"]["code"] == "plan_limit"


def test_ml_feature_gating_and_real_training(client):
    u = register(client)
    pid = _project(client)
    ds = upload_csv(
        client, pid,
        "x,y,label\n" + "".join(f"{i},{2*i},{0 if i < 30 else 1}\n" for i in range(60)),
    ).json()
    blocked = client.post(
        f"/datasets/{ds['id']}/analyses",
        json={"kind": "ml_regression", "params": {
            "target": "y", "features": ["x"], "algorithm": "random_forest",
            "test_size": 0.2, "random_state": 42,
        }},
    )
    assert blocked.status_code == 403
    set_plan(u["organization_id"], "PROFESSIONAL")
    allowed = client.post(
        f"/datasets/{ds['id']}/analyses",
        json={"kind": "ml_classification", "params": {
            "target": "label", "features": ["x"], "algorithm": "random_forest",
            "test_size": 0.2, "random_state": 42,
        }},
    )
    assert allowed.status_code == 201, allowed.text
    result = allowed.json()["result"]
    assert result["task"] == "classification"
    assert 0 <= result["metrics"]["accuracy"] <= 1
    assert len(result["confusion_matrix"]) == 2
    assert result["cross_validation"]["folds"] == 3

    comparison = client.post(
        f"/datasets/{ds['id']}/analyses",
        json={"kind": "ml_regression", "params": {
            "target": "y", "features": ["x"], "algorithm": "compare",
            "test_size": 0.2, "random_state": 42, "cv_folds": 3,
        }},
    )
    assert comparison.status_code == 201, comparison.text
    assert [model["algorithm"] for model in comparison.json()["result"]["models"]] == [
        "linear", "random_forest", "decision_tree",
    ]


def test_feature_gating_and_upgrade(client):
    u = register(client)
    pid = _project(client)
    ds = upload_csv(client, pid).json()
    ok = client.post(f"/datasets/{ds['id']}/analyses", json={"kind": "descriptive", "params": {}})
    assert ok.status_code == 201
    blocked = client.post(f"/datasets/{ds['id']}/analyses",
                          json={"kind": "ttest_independent", "params": {"value": "valeur", "group": "groupe"}})
    assert blocked.status_code == 403 and blocked.json()["detail"]["code"] == "feature_not_in_plan"
    set_plan(u["organization_id"], "STARTER")
    allowed = client.post(f"/datasets/{ds['id']}/analyses",
                          json={"kind": "ttest_independent", "params": {"value": "valeur", "group": "groupe"}})
    assert allowed.status_code == 201, allowed.text


def test_monthly_analysis_quota(client, monkeypatch):
    register(client)
    monkeypatch.setitem(plans.PLANS, "FREE", dataclasses.replace(plans.PLANS["FREE"], max_analyses_per_month=2))
    pid = _project(client)
    ds = upload_csv(client, pid).json()
    for _ in range(2):
        assert client.post(f"/datasets/{ds['id']}/analyses", json={"kind": "descriptive", "params": {}}).status_code == 201
    r = client.post(f"/datasets/{ds['id']}/analyses", json={"kind": "descriptive", "params": {}})
    assert r.status_code == 403 and r.json()["detail"]["code"] == "quota_exceeded"
    assert client.get("/usage").json()["analyses_this_month"] == {"used": 2, "limit": 2}


# ---------------- import de fichiers ----------------
def test_upload_validation(client):
    register(client)
    pid = _project(client)
    assert client.post(f"/projects/{pid}/datasets", files={"file": ("virus.exe", b"MZ...", "application/octet-stream")}).status_code == 415
    assert client.post(f"/projects/{pid}/datasets", files={"file": ("faux.xlsx", b"ceci n'est pas un xlsx", "application/octet-stream")}).status_code == 422
    assert client.post(f"/projects/{pid}/datasets", files={"file": ("vide.csv", b"", "text/csv")}).status_code == 422
    big = ("a,b\n" + "1,2\n" * 2_000_000).encode()  # > 5 Mo (offre FREE)
    assert client.post(f"/projects/{pid}/datasets", files={"file": ("gros.csv", big, "text/csv")}).status_code == 413
    traversal = upload_csv(client, pid, name="../../etc/passwd.csv")
    assert traversal.status_code == 201 and "/" not in traversal.json()["original_filename"]


def test_upload_xlsx_json_and_profile(client, tmp_path):
    register(client)
    pid = _project(client)
    df = pd.DataFrame({"a": [1, 2, 2, 100, 3], "b": ["x", "y", "y", "z", None], "const": 1})
    xl = tmp_path / "d.xlsx"
    df.to_excel(xl, index=False)
    r = client.post(f"/projects/{pid}/datasets", files={"file": ("d.xlsx", xl.read_bytes(), "application/octet-stream")})
    assert r.status_code == 201, r.text
    prof = client.get(f"/datasets/{r.json()['id']}").json()["profile"]
    assert prof["n_rows"] == 5 and prof["constant_columns"] == ["const"]
    col = {c["name"]: c for c in prof["columns"]}
    assert col["b"]["n_missing"] == 1
    js = client.post(f"/projects/{pid}/datasets", files={"file": ("d.json", df.to_json(orient="records").encode(), "application/json")})
    assert js.status_code == 201


def test_csv_semicolon_and_cp1252(client):
    register(client)
    pid = _project(client)
    content = "nom;valeur\nélève;1\nété;2\n".encode("cp1252")
    r = client.post(f"/projects/{pid}/datasets", files={"file": ("fr.csv", content, "text/csv")})
    assert r.status_code == 201, r.text
    assert client.get(f"/datasets/{r.json()['id']}/preview").json()["rows"][0]["nom"] == "élève"


# ---------------- transformations traçables / réversibles ----------------
def test_transforms_are_logged_reversible_and_original_untouched(client):
    register(client)
    pid = _project(client)
    csv = "a,b\n1,2\n1,2\n3,\n"
    ds = upload_csv(client, pid, csv).json()
    r = client.post(f"/datasets/{ds['id']}/transforms", json={"steps": [{"op": "drop_duplicates"}]})
    assert r.status_code == 200 and r.json()["n_rows"] == 2
    assert client.get(f"/datasets/{ds['id']}/preview").json()["n_rows"] == 2
    assert client.get(f"/datasets/{ds['id']}/preview?transformed=false").json()["n_rows"] == 3  # original conservé
    bad = client.post(f"/datasets/{ds['id']}/transforms", json={"steps": [{"op": "rm_rf"}]})
    assert bad.status_code == 422
    assert client.get(f"/datasets/{ds['id']}").json()["transform_steps"] == [{"op": "drop_duplicates", "params": {}}]
    assert client.delete(f"/datasets/{ds['id']}/transforms/last").json()["transform_steps"] == []
    assert client.delete(f"/datasets/{ds['id']}/transforms/last").status_code == 409


# ---------------- analyses : résultats réels et reproductibles ----------------
def test_analysis_results_match_scipy_and_are_reproducible(client):
    u = register(client)
    set_plan(u["organization_id"], "STARTER")
    pid = _project(client)
    ds = upload_csv(client, pid).json()
    body = {"kind": "ttest_independent", "params": {"value": "valeur", "group": "groupe", "equal_var": False}}
    a1 = client.post(f"/datasets/{ds['id']}/analyses", json=body).json()
    a2 = client.post(f"/analyses/{a1['id']}/duplicate").json()
    df = pd.read_csv(__import__("io").StringIO(CSV))
    ref = stats.ttest_ind(df[df.groupe == "A"].valeur, df[df.groupe == "B"].valeur, equal_var=False)
    assert a1["result"]["p_value"] == pytest.approx(ref.pvalue)
    assert a1["result"]["statistic"] == pytest.approx(ref.statistic)
    assert a1["result"]["p_value"] == a2["result"]["p_value"] and a1["id"] != a2["id"]  # reproductible


def test_regression_and_input_errors(client):
    u = register(client)
    set_plan(u["organization_id"], "STARTER")
    pid = _project(client)
    ds = upload_csv(client, pid).json()
    r = client.post(f"/datasets/{ds['id']}/analyses",
                    json={"kind": "linear_regression", "params": {"target": "valeur", "features": ["x"]}})
    assert r.status_code == 201 and 0 <= r.json()["result"]["r2"] <= 1
    assert client.post(f"/datasets/{ds['id']}/analyses", json={"kind": "linear_regression", "params": {"target": "nope", "features": ["x"]}}).status_code == 422
    assert client.post(f"/datasets/{ds['id']}/analyses", json={"kind": "anova_oneway", "params": {"value": "valeur", "group": "groupe", "evil": 1}}).status_code == 422  # champs inconnus refusés
    assert client.post(f"/datasets/{ds['id']}/analyses", json={"kind": "exec_python", "params": {}}).status_code == 404


def test_results_are_strict_json_even_with_nan(client):
    register(client)
    pid = _project(client)
    ds = upload_csv(client, pid, "a,b\n5,1\n5,2\n5,3\n").json()  # colonne constante -> écart-type nul
    r = client.post(f"/datasets/{ds['id']}/analyses", json={"kind": "correlation", "params": {}})
    assert r.status_code == 201  # NaN converti en null, pas d'erreur de sérialisation


# ---------------- suppression effective ----------------
def test_delete_dataset_project_and_account_remove_files(client):
    register(client)
    storage_dir = Path(get_settings().storage_dir)
    pid = _project(client)
    ds = upload_csv(client, pid).json()
    assert any(storage_dir.rglob("*.csv"))
    assert client.delete(f"/datasets/{ds['id']}").status_code == 204
    assert not any(storage_dir.rglob("*.csv"))
    upload_csv(client, pid)
    assert client.delete(f"/projects/{pid}").status_code == 204
    assert not any(storage_dir.rglob("*.csv"))
    pid2 = _project(client, "p2")
    upload_csv(client, pid2)
    bad = client.post("/auth/delete-account", json={"email": "a@example.com", "password": "mauvais-mot-de-passe"})
    assert bad.status_code == 403
    ok = client.post("/auth/delete-account", json={"email": "a@example.com", "password": "motdepasse-solide"})
    assert ok.status_code == 204
    assert not any(storage_dir.rglob("*.csv"))
    assert make_client().post("/auth/login", json={"email": "a@example.com", "password": "motdepasse-solide"}).status_code == 401


def test_production_refuses_weak_secret(monkeypatch):
    from app.config import Settings
    with pytest.raises(RuntimeError):
        Settings(env="production", secret_key="dev-insecure-change-me", cookie_secure=True).validate_for_runtime()


# ---------------- graphiques, profil courant, variable calculée ----------------
def _chart(c, ds, kind, **params):
    return c.post(f"/datasets/{ds}/charts", json={"kind": kind, "params": params})


def test_charts_endpoints_all_plans_and_validation(client):
    register(client)  # offre FREE : les graphiques de base sont autorisés
    pid = _project(client)
    ds = upload_csv(client, pid).json()["id"]
    h = _chart(client, ds, "histogram", column="valeur")
    assert h.status_code == 200 and sum(b["count"] for b in h.json()["data"]["bins"]) == 40
    assert _chart(client, ds, "bar", column="groupe").json()["data"]["categories"][0]["count"] == 20
    box = _chart(client, ds, "boxplot", value="valeur", group="groupe").json()["data"]["boxes"]
    assert [b["label"] for b in box] == ["A", "B"]
    sc = _chart(client, ds, "scatter", x="x", y="valeur", color="groupe").json()["data"]
    assert sc["n_total"] == 40 and len(sc["points"]) == 40
    assert len(_chart(client, ds, "heatmap").json()["data"]["matrix"]) == 2
    assert _chart(client, ds, "histogram", column="groupe").status_code == 422  # variable non numérique
    assert _chart(client, ds, "histogram", column="valeur", evil=1).status_code == 422
    assert _chart(client, ds, "pie3d").status_code == 404
    assert client.get("/usage").json()["analyses_this_month"]["used"] == 0  # pas décompté du quota


def test_charts_isolated_between_orgs(client):
    register(client)
    ds = upload_csv(client, _project(client)).json()["id"]
    other = make_client()
    register(other, "b@example.com")
    assert _chart(other, ds, "histogram", column="valeur").status_code == 404


def test_derive_via_api_then_chart_and_current_profile(client):
    register(client)
    ds = upload_csv(client, _project(client)).json()["id"]
    step = {"op": "derive", "params": {"name": "ratio", "func": "div", "a": "valeur", "b": "x"}}
    assert client.post(f"/datasets/{ds}/transforms", json={"steps": [step]}).status_code == 200
    cols = [c["name"] for c in client.get(f"/datasets/{ds}/profile").json()["columns"]]
    assert "ratio" in cols
    orig = [c["name"] for c in client.get(f"/datasets/{ds}/profile?transformed=false").json()["columns"]]
    assert "ratio" not in orig  # l'original n'a pas changé
    assert _chart(client, ds, "histogram", column="ratio").status_code == 200
    bad = {"op": "derive", "params": {"name": "z", "func": "add", "a": "valeur", "b": "__import__('os')"}}
    assert client.post(f"/datasets/{ds}/transforms", json={"steps": [bad]}).status_code == 422


def test_new_kinds_gated_and_working(client):
    u = register(client)
    ds = upload_csv(client, _project(client)).json()["id"]
    body = {"kind": "levene", "params": {"value": "valeur", "group": "groupe"}}
    assert client.post(f"/datasets/{ds}/analyses", json=body).status_code == 403  # offre FREE
    set_plan(u["organization_id"], "STARTER")
    assert client.post(f"/datasets/{ds}/analyses", json=body).status_code == 201
    two = client.post(f"/datasets/{ds}/analyses", json={"kind": "tukey_hsd", "params": {"value": "valeur", "group": "groupe"}})
    assert two.status_code == 422 and "3 groupes" in two.json()["detail"]  # message métier lisible
    kinds = {k["kind"]: k["available_in_plan"] for k in client.get("/analyses/kinds").json()}
    assert kinds["tukey_hsd"] and kinds["wilcoxon"]


# ---------------- espace « Analyse statistique » : nouvelles analyses ----------------
def _stat_csv():
    import numpy as np
    rng = np.random.default_rng(3)
    rows = ["a;b;y;t1;t2;t3;x"]
    for i in range(48):
        a, b = ("P", "Q")[i % 2], ("u", "v", "w")[i % 3]
        y = 10 + (3 if a == "Q" else 0) + (2 if b == "w" else 0) + rng.normal(0, 1)
        t1 = rng.normal(5, 1); x = rng.normal(0, 2)
        rows.append(f"{a};{b};{y:.3f};{t1:.3f};{t1 + 0.8 + rng.normal(0, .3):.3f};{t1 + 1.6 + rng.normal(0, .3):.3f};{x:.3f}".replace(".", ","))
    return "\n".join(rows)


def test_statistical_analysis_new_kinds(client):
    u = register(client)
    ds = upload_csv(client, _project(client), _stat_csv()).json()["id"]
    steps = [{"op": "cast", "params": {"column": c, "to": "numeric"}} for c in ("y", "t1", "t2", "t3", "x")]
    assert client.post(f"/datasets/{ds}/transforms", json={"steps": steps}).status_code == 200
    run = lambda kind, **p: client.post(f"/datasets/{ds}/analyses", json={"kind": kind, "params": p})
    assert run("anova_twoway", value="y", factor_a="a", factor_b="b").status_code == 403  # offre FREE
    set_plan(u["organization_id"], "STARTER")
    tw = run("anova_twoway", value="y", factor_a="a", factor_b="b")
    assert tw.status_code == 201, tw.text
    eff = {e["effect"]: e for e in tw.json()["result"]["effects"]}
    assert eff["a"]["significant"] and eff["b"]["significant"] and set(eff) == {"a", "b", "a × b"}
    fr = run("friedman", columns=["t1", "t2", "t3"]).json()["result"]
    assert fr["decision"] == "Rejet de H0" and fr["df"] == 2
    assert run("welch_anova", value="y", group="b").status_code == 201
    assert run("lilliefors", column="y").json()["result"]["p_value"] > 0
    poly = run("polynomial_regression", target="y", feature="x", degree=3).json()["result"]
    assert len(poly["curve"]["x"]) == 100 and poly["polynomial"]["degree"] == 3
    assert run("regularized_regression", target="y", features=["x", "t1", "a"], method="lasso").status_code == 403  # Professional
    set_plan(u["organization_id"], "PROFESSIONAL")
    reg = run("regularized_regression", target="y", features=["x", "t1", "a"], method="lasso")
    assert reg.status_code == 201 and reg.json()["result"]["method"] == "lasso"
    # erreurs lisibles et validation stricte
    assert run("friedman", columns=["t1", "t2"]).status_code == 422
    assert run("polynomial_regression", target="y", feature="x", degree=9).status_code == 422
    bad = run("regularized_regression", target="y", features=["x"], method="svm")
    assert bad.status_code == 422 and "Méthode inconnue" in bad.json()["detail"]
