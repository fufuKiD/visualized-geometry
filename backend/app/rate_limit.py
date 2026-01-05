import time
import asyncio
from typing import Optional
import redis.asyncio as redis
from .config import settings


class _MemoryLimiter:
    def __init__(self) -> None:
        self._counts: dict[str, tuple[int, int]] = {}
        self._lock = asyncio.Lock()

    async def hit(self, key: str, limit: int, window_seconds: int) -> int:
        now = int(time.time())
        window = now // window_seconds
        async with self._lock:
            current_window, count = self._counts.get(key, (window, 0))
            if current_window != window:
                count = 0
                current_window = window
            count += 1
            self._counts[key] = (current_window, count)
            if count > limit:
                reset_at = (current_window + 1) * window_seconds
                return max(0, reset_at - now)
            return 0


class RateLimiter:
    def __init__(self) -> None:
        self._redis: Optional[redis.Redis] = None
        self._redis_failed = False
        self._memory = _MemoryLimiter()

    async def _get_redis(self) -> Optional["redis.Redis"]:
        if self._redis_failed:
            return None
        if self._redis is None:
            try:
                # Fail fast if Redis 未运行，避免阻塞登录请求
                self._redis = redis.from_url(
                    settings.redis_url,
                    encoding="utf-8",
                    decode_responses=True,
                    socket_connect_timeout=0.5,
                    socket_timeout=0.5,
                )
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

    async def hit(self, key: str, limit: int, window_seconds: int) -> int:
        redis = await self._get_redis()
        if redis:
            try:
                # use INCR and EXPIRE for simple window counter
                count = await redis.incr(key)
                if count == 1:
                    await redis.expire(key, window_seconds)
                if count > limit:
                    ttl = await redis.ttl(key)
                    return max(0, int(ttl))
                return 0
            except Exception:
                self._redis_failed = True
        return await self._memory.hit(key, limit, window_seconds)


global_rate_limiter = RateLimiter()


def bucket_id(kind: str, identifier: str) -> str:
    return f"rl:{kind}:{identifier}"
from typing import Optional
from fastapi import HTTPException, status


class RateLimiterStub:
    """Placeholder rate limiter; replace with Redis/Gateway integration."""

    def __init__(self) -> None:
        self.enabled = False

    async def check(self, key: str, limit: int, window_seconds: int) -> None:
        if not self.enabled:
            return
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="RATE_LIMITED")


def get_rate_limiter() -> RateLimiterStub:
    return RateLimiterStub()
