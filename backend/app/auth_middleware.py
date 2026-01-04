from fastapi import HTTPException, Request, status
from starlette.middleware.base import BaseHTTPMiddleware
from sqlalchemy import select
from .security import decode_token
from .deps import AsyncSessionLocal
from .models import User
from .schemas import UserOut


class AuthMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        # Parse Bearer once and attach to request.state for downstream deps/audit.
        request.state.user = None
        auth_header = request.headers.get("authorization")
        if auth_header and auth_header.lower().startswith("bearer "):
            token = auth_header.split(" ", 1)[1]
            try:
                payload = decode_token(token)
                sub = payload.get("sub")
                if not sub:
                    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_INVALID")
                async with AsyncSessionLocal() as session:
                    result = await session.execute(select(User).where(User.id == sub))
                    user = result.scalar_one_or_none()
                    if not user:
                        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_INVALID")
                    request.state.user = UserOut(id=user.id, name=user.name, avatar=user.avatar)
            except HTTPException:
                raise
            except Exception:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_INVALID")
        return await call_next(request)
