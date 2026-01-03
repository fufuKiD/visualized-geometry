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
    response.headers["X-CSRF-Token"] = csrf_for_jti(refresh_jti)
    return ResponseEnvelope(ok=True, data=LoginResponse(accessToken=access_token, expiresIn=settings.access_ttl_seconds, user=user))


@router.post("/refresh", response_model=ResponseEnvelope[RefreshResponse], responses={401: {"model": ErrorEnvelope}, 403: {"model": ErrorEnvelope}})
async def refresh(request: Request, response: Response):
    refresh_token = request.cookies.get("refresh_token")
    if not refresh_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_INVALID")
    csrf_header = request.headers.get("x-csrf-token") or request.headers.get("X-CSRF-Token")
    if not csrf_header:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="CSRF_MISSING")
    try:
        payload = decode_token(refresh_token)
        jti = payload.get("jti")
        sub = payload.get("sub")
        if not jti or not sub:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_INVALID")
        if not verify_csrf(jti, csrf_header):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="CSRF_INVALID")
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AUTH_EXPIRED")

    new_jti = str(uuid4())
    access_token = create_access_token(sub)
    new_refresh = create_refresh_token(sub, new_jti)
    response.set_cookie(
        key="refresh_token",
        value=new_refresh,
        httponly=True,
        secure=True,
        samesite="lax",
        max_age=settings.refresh_ttl_seconds,
        path="/auth/refresh",
    )
    response.headers["X-CSRF-Token"] = csrf_for_jti(new_jti)
    return ResponseEnvelope(ok=True, data=RefreshResponse(accessToken=access_token, expiresIn=settings.access_ttl_seconds))


@router.post("/logout", response_model=ResponseEnvelope[dict])
async def logout(response: Response):
    response.delete_cookie("refresh_token", path="/auth/refresh")
    return {"ok": True}


@router.get("/me", response_model=ResponseEnvelope[UserOut], responses={401: {"model": ErrorEnvelope}})
async def me(current_user: UserOut = Depends(get_current_user)):
    return ResponseEnvelope(ok=True, data=current_user)
