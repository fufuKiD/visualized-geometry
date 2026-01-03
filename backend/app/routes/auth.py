from fastapi import APIRouter, Depends, HTTPException, Response, status
from uuid import uuid4
from ..schemas import (
    LoginRequest,
    LoginResponse,
    RefreshResponse,
    ResponseEnvelope,
    ErrorEnvelope,
    UserOut,
)
from ..security import create_access_token, create_refresh_token
from ..config import settings

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=ResponseEnvelope[LoginResponse], responses={401: {"model": ErrorEnvelope}})
async def login(body: LoginRequest, response: Response):
    if body.username != "demo" or body.password != "demo":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_INVALID")

    user = UserOut(id="user-1", name="Demo User", avatar=None)
    access_token = create_access_token(user.id)
    refresh_jti = str(uuid4())
    refresh_token = create_refresh_token(user.id, refresh_jti)

    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        secure=True,
        samesite="lax",
        max_age=settings.refresh_ttl_seconds,
        path="/auth/refresh",
    )
    return ResponseEnvelope(ok=True, data=LoginResponse(accessToken=access_token, expiresIn=settings.access_ttl_seconds, user=user))


@router.post("/refresh", response_model=ResponseEnvelope[RefreshResponse], responses={401: {"model": ErrorEnvelope}, 403: {"model": ErrorEnvelope}})
async def refresh(response: Response):
    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_INVALID")


@router.post("/logout", response_model=ResponseEnvelope[dict])
async def logout(response: Response):
    response.delete_cookie("refresh_token", path="/auth/refresh")
    return {"ok": True}


@router.get("/me", response_model=ResponseEnvelope[UserOut], responses={401: {"model": ErrorEnvelope}})
async def me():
    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_INVALID")
