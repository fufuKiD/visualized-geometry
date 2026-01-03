from fastapi import Depends, Header, HTTPException, status
from typing import Optional
from .security import decode_token
from .schemas import UserOut


async def get_current_user(authorization: Optional[str] = Header(default=None)) -> UserOut:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_INVALID")
    token = authorization.split(" ", 1)[1]
    try:
        payload = decode_token(token)
        sub = payload.get("sub")
        if not sub:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_INVALID")
        # Stub user; replace with DB lookup.
        return UserOut(id=sub, name="Demo User", avatar=None)
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_INVALID")
