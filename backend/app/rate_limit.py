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
