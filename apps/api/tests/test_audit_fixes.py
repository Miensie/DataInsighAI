"""Correctifs de l'audit de sécurité : e-mail de confirmation, quota, formules, administrateur, fichiers compressés."""
import io

import numpy as np
import openpyxl
import pyarrow as pa
import pyarrow.parquet as pq
import pytest

from app import mailer
from app.config import Settings
from app.reports.render import csv_safe

from .conftest import register, set_plan, upload_csv


def test_confirmation_email_escapes_the_name(client, monkeypatch):
    sent = []
    monkeypatch.setattr(mailer, "configured", lambda: True)
    monkeypatch.setattr(mailer, "send", lambda to, subject, text, html=None, **k: sent.append(html) or True)
    client.post("/auth/register", json={"email": "v@ex.com", "password": "motdepasse-solide",
                                        "full_name": '<a href="https://piege.invalid">cliquez</a>'})
    assert sent and '<a href="https://piege.invalid">' not in sent[0] and "&lt;a href=" in sent[0]


def test_deleting_analyses_does_not_restore_quota(client):
    register(client)  # offre gratuite : 50 analyses par mois
    pid = client.post("/projects", json={"name": "Q"}).json()["id"]
    ds = upload_csv(client, pid).json()["id"]
    ids = [client.post(f"/datasets/{ds}/analyses", json={"kind": "descriptive", "params": {}}).json()["id"] for _ in range(50)]
    for a in ids[:5]:
        assert client.delete(f"/analyses/{a}").status_code == 204
    assert client.post(f"/datasets/{ds}/analyses", json={"kind": "descriptive", "params": {}}).status_code == 403
    assert client.get("/usage").json()["analyses_this_month"]["used"] == 50


def test_csv_and_xlsx_never_carry_formulas(client):
    assert csv_safe("=HYPERLINK(\"x\")") == "'=HYPERLINK(\"x\")" and csv_safe("-") == "'-" and csv_safe(-3.5) == -3.5
    u = register(client)
    set_plan(u["organization_id"], "BUSINESS")
    pid = client.post("/projects", json={"name": "P"}).json()["id"]
    csv = "groupe,valeur\n" + "\n".join(f"{'=1+1' if i % 2 else 'B'},{i % 7}" for i in range(40))
    ds = upload_csv(client, pid, csv).json()["id"]
    a = client.post(f"/datasets/{ds}/analyses", json={"kind": "descriptive", "params": {"group": "groupe"}})
    if a.status_code != 201:
        a = client.post(f"/datasets/{ds}/analyses", json={"kind": "anova_oneway", "params": {"value": "valeur", "group": "groupe"}})
    assert a.status_code == 201, a.text
    r = client.post(f"/projects/{pid}/reports", json={"title": "=2+2", "analysis_ids": [a.json()["id"]], "format": "xlsx"})
    wb = openpyxl.load_workbook(io.BytesIO(client.get(f"/reports/{r.json()['id']}/download").content))
    cells = [c for s in wb.worksheets for row in s.iter_rows() for c in row]
    assert not [c for c in cells if c.data_type == "f"]
    assert any(c.value == "=2+2" for c in cells)  # le texte reste lisible, sans être exécuté


def test_admin_requires_confirmed_address(client, monkeypatch):
    from app.config import get_settings
    from app.routers.admin import is_admin
    monkeypatch.setattr(get_settings(), "admin_emails", "boss@ex.com")

    class U:
        email, email_verified_at = "boss@ex.com", None
    assert is_admin(U()) is False
    U.email_verified_at = "2026-12-18"
    assert is_admin(U()) is True


def test_compressed_parquet_is_read_within_budget(tmp_path):
    from datainsight_engine.io import MAX_CELLS, read_table
    p = tmp_path / "bombe.parquet"
    pq.write_table(pa.table({"a": np.zeros(3_000_000, dtype=np.int8), "b": np.zeros(3_000_000, dtype=np.int8)}), p)
    df = read_table(p, max_rows=10_000_000)
    assert len(df) == MAX_CELLS // 2  # 6 millions de cellules dans un petit fichier : lecture limitée


def test_default_secret_refused_outside_dev():
    with pytest.raises(RuntimeError):
        Settings(env="staging", secret_key="dev-insecure-change-me").validate_for_runtime()
    Settings(env="development", secret_key="dev-insecure-change-me").validate_for_runtime()


def test_xlsx_too_large_once_decompressed_is_refused(tmp_path, monkeypatch):
    from datainsight_engine import io as dio
    p = tmp_path / "t.xlsx"
    wb = openpyxl.Workbook(); wb.active.append([1, 2, 3]); wb.save(p)
    dio.read_table(p)  # sous la limite : lu normalement
    monkeypatch.setattr(dio, "MAX_XLSX_XML_MB", 0)
    with pytest.raises(dio.UnsupportedFormat):
        dio.read_table(p)
