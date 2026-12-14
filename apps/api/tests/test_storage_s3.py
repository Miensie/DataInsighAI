"""Stockage S3 testé contre un S3 simulé (moto) : même contrat que le stockage local."""
import pytest

moto = pytest.importorskip("moto")


def test_s3_storage_roundtrip(tmp_path, monkeypatch):
    import boto3
    from app.storage import S3Storage
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "test")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "test")
    monkeypatch.setenv("AWS_DEFAULT_REGION", "us-east-1")
    with moto.mock_aws():
        boto3.client("s3").create_bucket(Bucket="datainsight")
        st = S3Storage("datainsight")
        src = tmp_path / "a.csv"
        src.write_bytes("x;y\n1;é\n".encode())
        st.save("org/ds/a.csv", src)
        out = tmp_path / "b.csv"
        st.fetch("org/ds/a.csv", out)
        assert out.read_bytes() == src.read_bytes()
        st.delete("org/ds/a.csv")
        with pytest.raises(FileNotFoundError):
            st.fetch("org/ds/a.csv", tmp_path / "c.csv")


def test_render_postgres_url_uses_psycopg3():
    from app.config import Settings
    assert Settings(database_url="postgres://u:p@h:5432/db").database_url == "postgresql+psycopg://u:p@h:5432/db"
    assert Settings(database_url="postgresql://u:p@h/db").database_url == "postgresql+psycopg://u:p@h/db"
    assert Settings(database_url="sqlite:///./x.db").database_url == "sqlite:///./x.db"


def test_path_style_addressing(tmp_path, monkeypatch):
    import boto3
    from app.storage import S3Storage
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "test")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "test")
    monkeypatch.setenv("AWS_DEFAULT_REGION", "eu-west-3")
    with moto.mock_aws():
        boto3.client("s3", region_name="eu-west-3").create_bucket(
            Bucket="datainsight", CreateBucketConfiguration={"LocationConstraint": "eu-west-3"})
        st = S3Storage("datainsight", force_path_style=True)
        assert st.client.meta.config.s3["addressing_style"] == "path"
        src = tmp_path / "f"
        src.write_bytes(b"ok")
        st.save("k", src)
        st.fetch("k", tmp_path / "g")
        assert (tmp_path / "g").read_bytes() == b"ok"


def test_transaction_pooler_engine_options():
    from sqlalchemy.pool import NullPool
    from app.db import engine_options
    pooled = engine_options("postgresql+psycopg://postgres.ref:pw@aws-0-eu-west-3.pooler.supabase.com:6543/postgres")
    assert pooled == {"connect_args": {"prepare_threshold": None}, "poolclass": NullPool}
    assert engine_options("postgresql+psycopg://u:p@aws-0-x.pooler.supabase.com:5432/postgres") == {"pool_pre_ping": True}
    assert engine_options("postgresql+psycopg://u:p@h:5432/db", transaction_pooler=True)["poolclass"] is NullPool
