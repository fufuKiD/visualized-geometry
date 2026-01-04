import os
import pathlib
import asyncio
import pytest
from sqlmodel import select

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
from app.deps import AsyncSessionLocal, init_db
from app.models import User
from app.security import hash_password
from app.session_store import global_refresh_token_store


@pytest.fixture(scope="session", autouse=True)
def cleanup_db():
    # remove test db before/after session
    db_path = pathlib.Path("test.db")
    if db_path.exists():
        db_path.unlink()
    yield
    if db_path.exists():
        db_path.unlink()


@pytest.fixture(scope="session", autouse=True)
def ensure_schema():
    asyncio.run(init_db())


@pytest.fixture(autouse=True)
def reset_rate_limiter():
    global_rate_limiter._memory._counts.clear()


@pytest.fixture(autouse=True)
def reset_refresh_store():
    global_refresh_token_store._memory._data.clear()
    global_refresh_token_store._redis_failed = True
    global_refresh_token_store._redis = None


@pytest.fixture(autouse=True)
def seed_demo_user(ensure_schema):
    async def _seed():
        async with AsyncSessionLocal() as session:
            result = await session.execute(select(User).where(User.username == "demo"))
            user = result.scalar_one_or_none()
            if not user:
                user = User(id="user-1", username="demo", name="Demo User", password_hash=hash_password("demo"))
                session.add(user)
            else:
                user.password_hash = hash_password("demo")
                user.name = "Demo User"
            await session.commit()

    asyncio.run(_seed())


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c
