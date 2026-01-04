import asyncio
import time
from typing import Optional

import redis.asyncio as redis

from .config import settings


class _MemoryJTIStore:
    def __init__(self) -> None:
        self._data: dict[str, float] = {}
        self._lock = asyncio.Lock()

    async def allow(self, key: str, ttl: int) -> None:
        async with self._lock:
            self._data[key] = time.time() + ttl

    async def is_allowed(self, key: str) -> bool:
        async with self._lock:
            expires_at = self._data.get(key)
            if not expires_at:
                return False
            if expires_at < time.time():
                self._data.pop(key, None)
                return False
            return True

    async def revoke(self, key: str) -> None:
        async with self._lock:
            self._data.pop(key, None)


class RefreshTokenStore:
    def __init__(self) -> None:
        self._redis: Optional[redis.Redis] = None
        self._redis_failed = False
        self._memory = _MemoryJTIStore()

    async def _get_redis(self) -> Optional[redis.Redis]:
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

    @staticmethod
    def _key(jti: str) -> str:
        return f"refresh:jti:{jti}"

    async def allow(self, jti: str, ttl: int) -> None:
        redis_conn = await self._get_redis()
        key = self._key(jti)
        if redis_conn:
            try:
                await redis_conn.set(key, "1", ex=ttl)
                return
            except Exception:
                self._redis_failed = True
        await self._memory.allow(key, ttl)

    async def is_allowed(self, jti: str) -> bool:
        redis_conn = await self._get_redis()
        key = self._key(jti)
        if redis_conn:
            try:
                val = await redis_conn.get(key)
                if val is not None:
                    return True
                return False
            except Exception:
                self._redis_failed = True
        return await self._memory.is_allowed(key)

    async def revoke(self, jti: str) -> None:
        redis_conn = await self._get_redis()
        key = self._key(jti)
        if redis_conn:
            try:
                await redis_conn.delete(key)
            except Exception:
                self._redis_failed = True
        await self._memory.revoke(key)

    async def rotate(self, old_jti: str, new_jti: str, ttl: int) -> None:
        await self.allow(new_jti, ttl)
        if old_jti:
            await self.revoke(old_jti)


global_refresh_token_store = RefreshTokenStore()
