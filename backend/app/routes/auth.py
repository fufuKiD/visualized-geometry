from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from jose import JWTError
from uuid import uuid4
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from ..schemas import (
    LoginRequest,
    RegisterRequest,
    LoginResponse,
    RefreshResponse,
    ResponseEnvelope,
    ErrorEnvelope,
    UserOut,
)
from ..security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    csrf_for_jti,
    verify_csrf,
    verify_password,
    hash_password,
)
from ..config import settings
from ..auth_deps import get_current_user
from ..logging_utils import audit_req
from ..rate_limit import global_rate_limiter, bucket_id
from ..deps import get_session
from ..models import User
from ..session_store import global_refresh_token_store

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=ResponseEnvelope[LoginResponse], responses={400: {"model": ErrorEnvelope}, 409: {"model": ErrorEnvelope}})
async def register(body: RegisterRequest, response: Response, request: Request, session: AsyncSession = Depends(get_session)):
    username_normalized = body.username.strip().lower()
    if len(body.password) < 6:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="PASSWORD_WEAK")

    existing = await session.execute(select(User).where(User.username == username_normalized))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="USER_EXISTS")

    user = User(
        id=str(uuid4()),
        username=username_normalized,
        name=body.name.strip() if body.name else username_normalized,
        password_hash=hash_password(body.password),
    )
    session.add(user)
    await session.commit()

    user_out = UserOut(id=user.id, name=user.name, avatar=user.avatar)
    access_token = create_access_token(user.id)
    refresh_jti = str(uuid4())
    refresh_token = create_refresh_token(user.id, refresh_jti)
    cookie_secure = settings.app_env == "prod"
    await global_refresh_token_store.allow(refresh_jti, settings.refresh_ttl_seconds)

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
    audit_req(request, "auth.register", "ok", userId=user.id)
    return ResponseEnvelope(ok=True, data=LoginResponse(accessToken=access_token, expiresIn=settings.access_ttl_seconds, user=user_out))


@router.post("/login", response_model=ResponseEnvelope[LoginResponse], responses={401: {"model": ErrorEnvelope}})
async def login(body: LoginRequest, response: Response, request: Request, session: AsyncSession = Depends(get_session)):
    ip = request.client.host if request.client else "unknown"
    username_normalized = body.username.strip().lower()
    retry_after = max(
        await global_rate_limiter.hit(bucket_id("login-ip", ip), limit=5, window_seconds=60),
        await global_rate_limiter.hit(bucket_id("login-user", username_normalized), limit=5, window_seconds=60),
    )
    if retry_after > 0:
        headers = {"Retry-After": str(retry_after)}
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="RATE_LIMITED", headers=headers)
    result = await session.execute(select(User).where(User.username == username_normalized))
    user = result.scalar_one_or_none()
    if not user or not verify_password(body.password, user.password_hash):
        audit_req(request, "auth.login", "fail", reason="AUTH_INVALID", username=body.username)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_INVALID")

    user_out = UserOut(id=user.id, name=user.name, avatar=user.avatar)
    access_token = create_access_token(user.id)
    refresh_jti = str(uuid4())
    refresh_token = create_refresh_token(user.id, refresh_jti)
    cookie_secure = settings.app_env == "prod"
    await global_refresh_token_store.allow(refresh_jti, settings.refresh_ttl_seconds)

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
    audit_req(request, "auth.login", "ok", userId=user.id)
    return ResponseEnvelope(ok=True, data=LoginResponse(accessToken=access_token, expiresIn=settings.access_ttl_seconds, user=user_out))


@router.post("/refresh", response_model=ResponseEnvelope[RefreshResponse], responses={401: {"model": ErrorEnvelope}, 403: {"model": ErrorEnvelope}})
async def refresh(request: Request, response: Response):
    ip = request.client.host if request.client else "unknown"
    retry_after = await global_rate_limiter.hit(bucket_id("refresh-ip", ip), limit=20, window_seconds=60)
    if retry_after > 0:
        headers = {"Retry-After": str(retry_after)}
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="RATE_LIMITED", headers=headers)
    refresh_token = request.cookies.get("refresh_token")
    if not refresh_token:
        audit_req(request, "auth.refresh", "fail", reason="AUTH_INVALID")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_INVALID")
    csrf_header = request.headers.get("x-csrf-token") or request.headers.get("X-CSRF-Token")
    if not csrf_header:
        audit_req(request, "auth.refresh", "fail", reason="CSRF_MISSING")
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="CSRF_MISSING")
    try:
        payload = decode_token(refresh_token)
        jti = payload.get("jti")
        sub = payload.get("sub")
        if not jti or not sub:
            audit_req(request, "auth.refresh", "fail", reason="AUTH_INVALID")
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_INVALID")
        allowed = await global_refresh_token_store.is_allowed(jti)
        if not allowed:
            audit_req(request, "auth.refresh", "fail", reason="AUTH_EXPIRED", userId=sub)
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_EXPIRED")
        if not verify_csrf(jti, csrf_header):
            audit_req(request, "auth.refresh", "fail", reason="CSRF_INVALID", userId=sub)
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="CSRF_INVALID")
    except JWTError:
        audit_req(request, "auth.refresh", "fail", reason="AUTH_EXPIRED")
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
    await global_refresh_token_store.rotate(jti, new_jti, settings.refresh_ttl_seconds)
    audit_req(request, "auth.refresh", "ok", userId=sub)
    return ResponseEnvelope(ok=True, data=RefreshResponse(accessToken=access_token, expiresIn=settings.access_ttl_seconds))


@router.post("/logout", response_model=ResponseEnvelope[dict])
async def logout(request: Request, response: Response):
    refresh_token = request.cookies.get("refresh_token")
    if refresh_token:
        try:
            payload = decode_token(refresh_token)
            jti = payload.get("jti")
            if jti:
                await global_refresh_token_store.revoke(jti)
        except Exception:
            pass
    response.delete_cookie("refresh_token", path="/auth/refresh")
    audit_req(request, "auth.logout", "ok")
    return {"ok": True}


@router.get("/me", response_model=ResponseEnvelope[UserOut], responses={401: {"model": ErrorEnvelope}})
async def me(current_user: UserOut = Depends(get_current_user)):
    return ResponseEnvelope(ok=True, data=current_user)
