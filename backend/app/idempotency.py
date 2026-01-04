import json
import time
import asyncio
import hashlib
from typing import Any, Optional
import redis.asyncio as redis
from .config import settings

IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60


class _MemoryStore:
    def __init__(self) -> None:
        self._data: dict[str, tuple[float, str]] = {}
        self._lock = asyncio.Lock()

    async def get(self, key: str) -> Optional[dict[str, Any]]:
        async with self._lock:
            entry = self._data.get(key)
            if not entry:
                return None
            expires_at, payload = entry
            if expires_at < time.time():
                self._data.pop(key, None)
                return None
            return json.loads(payload)

    async def set(self, key: str, value: dict[str, Any], ttl: int) -> None:
        async with self._lock:
            expires_at = time.time() + ttl
            self._data[key] = (expires_at, json.dumps(value))


class IdempotencyStore:
    def __init__(self) -> None:
        self._redis: Optional[redis.Redis] = None
        self._memory = _MemoryStore()
        self._redis_failed = False

    async def _get_redis(self) -> Optional["redis.Redis"]:
        if self._redis_failed:
            return None
        if self._redis is None:
            try:
                self._redis = redis.from_url(settings.redis_url, encoding="utf-8", decode_responses=True)
            except Exception:
                self._redis_failed = True
                return None
        return self._redis

    async def close(self) -> None:
        if self._redis is not None:
            try:
                await self._redis.aclose()
            except Exception:
                pass

    async def get(self, key: str) -> Optional[dict[str, Any]]:
        redis = await self._get_redis()
        if redis:
            try:
                raw = await redis.get(key)
                return json.loads(raw) if raw else None
            except Exception:
                self._redis_failed = True
        return await self._memory.get(key)

    async def put_if_absent(self, key: str, value: dict[str, Any], ttl: int) -> bool:
        redis = await self._get_redis()
        if redis:
            try:
                ok = await redis.set(key, json.dumps(value), ex=ttl, nx=True)
                if ok:
                    return True
                return False
            except Exception:
                self._redis_failed = True
        existing = await self._memory.get(key)
        if existing:
            return False
        await self._memory.set(key, value, ttl)
        return True

    async def overwrite(self, key: str, value: dict[str, Any], ttl: int) -> None:
        redis = await self._get_redis()
        if redis:
            try:
                await redis.set(key, json.dumps(value), ex=ttl)
                return
            except Exception:
                self._redis_failed = True
        await self._memory.set(key, value, ttl)


global_idempotency_store = IdempotencyStore()


def build_idempotency_key(user_id: str, method: str, path: str, idempotency_key: str) -> str:
    return f"idemp:{user_id}:{method}:{path}:{idempotency_key}"


def fingerprint_payload(payload: str) -> str:
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()
import hashlib
import json
from typing import Any


def body_fingerprint(body: Any) -> str:
    payload = json.dumps(body, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()
