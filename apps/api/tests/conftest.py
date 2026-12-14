import os
import tempfile

_tmp = tempfile.mkdtemp()
# TEST_DATABASE_URL permet de lancer la suite sur PostgreSQL (ex. postgres://user@localhost:5432/test)
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{_tmp}/test.db"
os.environ["STORAGE_DIR"] = f"{_tmp}/storage"
os.environ["SECRET_KEY"] = "test-secret-key-test-secret-key-1234"
os.environ["ENV"] = "test"
os.environ["REFRESH_COOKIE_PATH"] = "/auth"  # indépendant du .env local (qui vaut /api/auth derrière le proxy)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.db import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Organization  # noqa: E402

CSRF = {"X-Requested-With": "DataInsight"}


@pytest.fixture(autouse=True)
def fresh_db():
    import shutil
    shutil.rmtree(os.environ["STORAGE_DIR"], ignore_errors=True)  # isolation du stockage entre tests
    os.makedirs(os.environ["STORAGE_DIR"], exist_ok=True)
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield


def make_client() -> TestClient:
    return TestClient(app, headers=CSRF)


@pytest.fixture
def client():
    with make_client() as c:
        yield c


def register(c: TestClient, email="a@example.com", password="motdepasse-solide"):
    r = c.post("/auth/register", json={"email": email, "password": password, "full_name": "Test"})
    assert r.status_code == 201, r.text
    return r.json()


def set_plan(org_id: str, plan: str):
    with SessionLocal() as db:
        db.get(Organization, org_id).plan = plan
        db.commit()


CSV = "groupe,valeur,x\n" + "\n".join(
    f"{'A' if i % 2 == 0 else 'B'},{10 + (i % 7) + (3 if i % 2 else 0)},{i}" for i in range(40))


def upload_csv(c: TestClient, project_id: str, content: str = CSV, name="data.csv"):
    return c.post(f"/projects/{project_id}/datasets", files={"file": (name, content.encode(), "text/csv")})
