from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from jose import JWTError
from uuid import uuid4
from ..schemas import (
    LoginRequest,
    LoginResponse,
    RefreshResponse,
    ResponseEnvelope,
    ErrorEnvelope,
    UserOut,
)
from ..security import create_access_token, create_refresh_token, decode_token, csrf_for_jti, verify_csrf
from ..config import settings
from ..auth_deps import get_current_user
from ..logging_utils import audit
from ..rate_limit import global_rate_limiter, bucket_id

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=ResponseEnvelope[LoginResponse], responses={401: {"model": ErrorEnvelope}})
async def login(body: LoginRequest, response: Response, request: Request):
    ip = request.client.host if request.client else "unknown"
    retry_after = max(
        await global_rate_limiter.hit(bucket_id("login-ip", ip), limit=5, window_seconds=60),
        await global_rate_limiter.hit(bucket_id("login-user", body.username.lower()), limit=5, window_seconds=60),
    )
    if retry_after > 0:
        headers = {"Retry-After": str(retry_after)}
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="RATE_LIMITED", headers=headers)
    if body.username != "demo" or body.password != "demo":
        audit("auth.login", "fail", reason="AUTH_INVALID", username=body.username)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_INVALID")

    user = UserOut(id="user-1", name="Demo User", avatar=None)
    access_token = create_access_token(user.id)
    refresh_jti = str(uuid4())
    refresh_token = create_refresh_token(user.id, refresh_jti)
    cookie_secure = settings.app_env == "prod"

    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        secure=cookie_secure,
        samesite="lax",
        max_age=settings.refresh_ttl_seconds,
        path="/auth/refresh",
    )
    csrf = csrf_for_jti(refresh_jti)
    response.headers["X-CSRF-Token"] = csrf
    audit("auth.login", "ok", userId=user.id)
    return ResponseEnvelope(ok=True, data=LoginResponse(accessToken=access_token, expiresIn=settings.access_ttl_seconds, user=user))


@router.post("/refresh", response_model=ResponseEnvelope[RefreshResponse], responses={401: {"model": ErrorEnvelope}, 403: {"model": ErrorEnvelope}})
async def refresh(request: Request, response: Response):
    ip = request.client.host if request.client else "unknown"
    retry_after = await global_rate_limiter.hit(bucket_id("refresh-ip", ip), limit=20, window_seconds=60)
    if retry_after > 0:
        headers = {"Retry-After": str(retry_after)}
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="RATE_LIMITED", headers=headers)
    refresh_token = request.cookies.get("refresh_token")
    if not refresh_token:
        audit("auth.refresh", "fail", reason="AUTH_INVALID")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_INVALID")
    csrf_header = request.headers.get("x-csrf-token") or request.headers.get("X-CSRF-Token")
    if not csrf_header:
        audit("auth.refresh", "fail", reason="CSRF_MISSING")
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="CSRF_MISSING")
    try:
        payload = decode_token(refresh_token)
        jti = payload.get("jti")
        sub = payload.get("sub")
        if not jti or not sub:
            audit("auth.refresh", "fail", reason="AUTH_INVALID")
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_INVALID")
        if not verify_csrf(jti, csrf_header):
            audit("auth.refresh", "fail", reason="CSRF_INVALID", userId=sub)
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="CSRF_INVALID")
    except JWTError:
        audit("auth.refresh", "fail", reason="AUTH_EXPIRED")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_EXPIRED")

    new_jti = str(uuid4())
    access_token = create_access_token(sub)
    new_refresh = create_refresh_token(sub, new_jti)
    cookie_secure = settings.app_env == "prod"
    response.set_cookie(
        key="refresh_token",
        value=new_refresh,
        httponly=True,
        secure=cookie_secure,
        samesite="lax",
        max_age=settings.refresh_ttl_seconds,
        path="/auth/refresh",
    )
    response.headers["X-CSRF-Token"] = csrf_for_jti(new_jti)
    audit("auth.refresh", "ok", userId=sub)
    return ResponseEnvelope(ok=True, data=RefreshResponse(accessToken=access_token, expiresIn=settings.access_ttl_seconds))


@router.post("/logout", response_model=ResponseEnvelope[dict])
async def logout(response: Response):
    response.delete_cookie("refresh_token", path="/auth/refresh")
    audit("auth.logout", "ok")
    return {"ok": True}


@router.get("/me", response_model=ResponseEnvelope[UserOut], responses={401: {"model": ErrorEnvelope}})
async def me(current_user: UserOut = Depends(get_current_user)):
    return ResponseEnvelope(ok=True, data=current_user)
