import os
import pathlib
import shutil
import pytest

# Set test env before importing app settings
TEST_DB = "sqlite+aiosqlite:///./test.db"

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("JWT_SECRET", "test-secret")
os.environ.setdefault("JWT_ALG", "HS256")
os.environ.setdefault("ACCESS_TTL_SECONDS", "1800")
os.environ.setdefault("REFRESH_TTL_SECONDS", "2592000")
os.environ.setdefault("CSRF_SECRET", "test-csrf-secret")
os.environ.setdefault("DATABASE_URL", TEST_DB)
os.environ.setdefault("REDIS_URL", "redis://localhost:6379/0")
os.environ.setdefault("CORS_ORIGINS", "[\"http://localhost:5173\"]")
os.environ.setdefault("MAX_SCENE_BYTES", "1048576")
os.environ.setdefault("MAX_SAVES_PER_USER", "100")
os.environ.setdefault("MAX_TOTAL_BYTES_PER_USER", "52428800")

from fastapi.testclient import TestClient
from app.rate_limit import global_rate_limiter
from app.main import app  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def cleanup_db():
    # remove test db before/after session
    db_path = pathlib.Path("test.db")
    if db_path.exists():
        db_path.unlink()
    yield
    if db_path.exists():
        db_path.unlink()


@pytest.fixture(autouse=True)
def reset_rate_limiter():
    global_rate_limiter._memory._counts.clear()


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c
