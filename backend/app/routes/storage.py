import hashlib
import json
import base64
from datetime import datetime, timezone
from uuid import uuid4
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy import select, func, or_, and_
from sqlalchemy.exc import NoResultFound
from sqlalchemy.ext.asyncio import AsyncSession
from ..schemas import (
    SaveCreateRequest,
    SaveUpdateRequest,
    SaveListResponse,
    SaveDetailResponse,
    SaveListItem,
    ResponseEnvelope,
    ErrorEnvelope,
    UserOut,
)
from ..config import settings
from ..deps import get_session
from ..models import Save
from ..auth_deps import get_current_user
from ..logging_utils import audit_req
from ..idempotency import (
    global_idempotency_store,
    build_idempotency_key,
    fingerprint_payload,
    IDEMPOTENCY_TTL_SECONDS,
)
from ..rate_limit import global_rate_limiter, bucket_id

router = APIRouter(prefix="/storage", tags=["storage"])


def _size_bytes(scene_json_obj: dict) -> int:
    payload = json.dumps(scene_json_obj, separators=(",", ":"), sort_keys=True)
    return len(payload.encode("utf-8"))


def _checksum(scene_json_obj: dict) -> str:
    payload = json.dumps(scene_json_obj, separators=(",", ":"), sort_keys=True)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _encode_cursor(ts: datetime, save_id: str) -> str:
    raw = f"{ts.isoformat()}|{save_id}"
    return base64.urlsafe_b64encode(raw.encode("utf-8")).decode("utf-8")


def _decode_cursor(cursor: str) -> tuple[datetime, str]:
    try:
        raw = base64.urlsafe_b64decode(cursor.encode("utf-8")).decode("utf-8")
        ts_str, save_id = raw.split("|", 1)
        return datetime.fromisoformat(ts_str), save_id
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="VALIDATION_FAILED")


async def _rate_limit_or_raise(request: Request, user_id: str) -> None:
    ip = request.client.host if request.client else "unknown"
    ip_retry = await global_rate_limiter.hit(bucket_id("ip", ip), limit=60, window_seconds=60)
    user_retry = await global_rate_limiter.hit(bucket_id("user", user_id), limit=120, window_seconds=60)
    retry_after = max(ip_retry, user_retry)
    if retry_after > 0:
        headers = {"Retry-After": str(retry_after)}
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="RATE_LIMITED", headers=headers)


async def _ensure_quota(session: AsyncSession, owner_id: str, new_size: int) -> None:
    # count and sum size for the user
    stmt = select(func.count(Save.id), func.coalesce(func.sum(Save.size), 0)).where(Save.owner_id == owner_id)
    result = await session.execute(stmt)
    count, total_size = result.one()
    if count >= settings.max_saves_per_user:
        raise HTTPException(status_code=status.HTTP_413_CONTENT_TOO_LARGE, detail="PAYLOAD_TOO_LARGE")
    if total_size + new_size > settings.max_total_bytes_per_user:
        raise HTTPException(status_code=status.HTTP_413_CONTENT_TOO_LARGE, detail="PAYLOAD_TOO_LARGE")


@router.get("/saves", response_model=ResponseEnvelope[SaveListResponse])
async def list_saves(
    cursor: str | None = None,
    pageSize: int = 20,
    session: AsyncSession = Depends(get_session),
    current_user: UserOut = Depends(get_current_user),
):
    page_size = min(max(pageSize, 1), 100)
    after_ts = None
    after_id = None
    if cursor:
        after_ts, after_id = _decode_cursor(cursor)
    stmt = select(Save).where(Save.owner_id == current_user.id)
    if after_ts and after_id:
        stmt = stmt.where(or_(Save.updated_at < after_ts, and_(Save.updated_at == after_ts, Save.id < after_id)))
    stmt = stmt.order_by(Save.updated_at.desc(), Save.id.desc()).limit(page_size + 1)
    result = await session.execute(stmt)
    rows = result.scalars().all()
    has_more = len(rows) > page_size
    rows = rows[:page_size]
    items = [
        SaveListItem(
            id=s.id,
            name=s.name,
            version=s.version,
            updatedAt=s.updated_at,
            size=s.size,
        )
        for s in rows
    ]
    next_cursor = _encode_cursor(rows[-1].updated_at, rows[-1].id) if has_more and rows else None
    return ResponseEnvelope(ok=True, data=SaveListResponse(items=items, nextCursor=next_cursor))


@router.post(
    "/saves",
    response_model=ResponseEnvelope[dict],
    responses={400: {"model": ErrorEnvelope}, 413: {"model": ErrorEnvelope}, 409: {"model": ErrorEnvelope}},
)
async def create_save(
    body: SaveCreateRequest,
    request: Request,
    session: AsyncSession = Depends(get_session),
    current_user: UserOut = Depends(get_current_user),
    idempotency_key: str | None = Header(default=None, convert_underscores=False, alias="Idempotency-Key"),
):
    if not idempotency_key:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="VALIDATION_FAILED")
    await _rate_limit_or_raise(request, current_user.id)
    body_fingerprint_source = json.dumps(body.model_dump(mode="json"), separators=(",", ":"), sort_keys=True)
    fingerprint = fingerprint_payload(body_fingerprint_source)
    idemp_key = build_idempotency_key(
        current_user.id,
        "POST",
        request.url.path,
        idempotency_key,
    )
    cached = await global_idempotency_store.get(idemp_key)
    if cached:
        if cached.get("fingerprint") != fingerprint:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="IDEMPOTENT_MISMATCH")
        return ResponseEnvelope(ok=True, data=cached["response"])
    payload_dict = body.sceneJson.model_dump()
    size = _size_bytes(payload_dict)
    if size > settings.max_scene_bytes:
        raise HTTPException(status_code=status.HTTP_413_CONTENT_TOO_LARGE, detail="PAYLOAD_TOO_LARGE")
    if body.checksum:
        if _checksum(payload_dict) != body.checksum:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="VALIDATION_FAILED")
    await _ensure_quota(session, current_user.id, size)
    now = datetime.now(timezone.utc)
    save = Save(
        id=str(uuid4()),
        owner_id=current_user.id,
        name=body.name,
        version=body.version,
        scene_json=json.dumps(payload_dict, separators=(",", ":"), sort_keys=True),
        updated_at=now,
        size=size,
        checksum=body.checksum,
        client_id=body.clientId,
    )
    session.add(save)
    await session.commit()
    audit_req(
        request,
        "storage.create",
        "ok",
        userId=current_user.id,
        resourceId=save.id,
        size=size,
        checksum=body.checksum,
    )
    response_data = {"id": save.id, "updatedAt": now.isoformat().replace("+00:00", "Z")}
    await global_idempotency_store.put_if_absent(
        idemp_key,
        {"fingerprint": fingerprint, "response": response_data},
        IDEMPOTENCY_TTL_SECONDS,
    )
    return ResponseEnvelope(ok=True, data=response_data)


@router.get(
    "/saves/{save_id}", response_model=ResponseEnvelope[SaveDetailResponse], responses={404: {"model": ErrorEnvelope}}
)
async def get_save(
    save_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: UserOut = Depends(get_current_user),
):
    stmt = select(Save).where(Save.id == save_id, Save.owner_id == current_user.id)
    result = await session.execute(stmt)
    save = result.scalar_one_or_none()
    if not save:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="NOT_FOUND")
    return ResponseEnvelope(
        ok=True,
        data=SaveDetailResponse(
            id=save.id,
            name=save.name,
            sceneJson=json.loads(save.scene_json),
            version=save.version,
            updatedAt=save.updated_at,
            size=save.size,
        ),
    )


@router.put(
    "/saves/{save_id}",
    response_model=ResponseEnvelope[dict],
    responses={400: {"model": ErrorEnvelope}, 409: {"model": ErrorEnvelope}, 413: {"model": ErrorEnvelope}},
)
async def update_save(
    save_id: str,
    body: SaveUpdateRequest,
    request: Request,
    session: AsyncSession = Depends(get_session),
    current_user: UserOut = Depends(get_current_user),
    idempotency_key: str | None = Header(default=None, convert_underscores=False, alias="Idempotency-Key"),
):
    if not idempotency_key:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="VALIDATION_FAILED")
    await _rate_limit_or_raise(request, current_user.id)
    body_fingerprint_source = json.dumps(body.model_dump(mode="json"), separators=(",", ":"), sort_keys=True)
    fingerprint = fingerprint_payload(body_fingerprint_source)
    idemp_key = build_idempotency_key(
        current_user.id,
        "PUT",
        request.url.path,
        idempotency_key,
    )
    cached = await global_idempotency_store.get(idemp_key)
    if cached:
        if cached.get("fingerprint") != fingerprint:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="IDEMPOTENT_MISMATCH")
        return ResponseEnvelope(ok=True, data=cached["response"])
    payload_dict = body.sceneJson.model_dump()
    size = _size_bytes(payload_dict)
    if size > settings.max_scene_bytes:
        raise HTTPException(status_code=status.HTTP_413_CONTENT_TOO_LARGE, detail="PAYLOAD_TOO_LARGE")
    if body.checksum and _checksum(payload_dict) != body.checksum:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="VALIDATION_FAILED")

    stmt = select(Save).where(Save.id == save_id, Save.owner_id == current_user.id)
    result = await session.execute(stmt)
    save = result.scalar_one_or_none()
    if not save:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="NOT_FOUND")

    if body.expectedVersion is not None and save.version != body.expectedVersion:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="VERSION_CONFLICT")

    # quota: adjust total by replacing existing size with new size
    delta = size - save.size
    if delta > 0:
        await _ensure_quota(session, current_user.id, delta)

    save.name = body.name
    save.version = body.version
    save.scene_json = json.dumps(payload_dict, separators=(",", ":"), sort_keys=True)
    save.size = size
    save.checksum = body.checksum
    save.client_id = body.clientId
    save.updated_at = datetime.now(timezone.utc)
    await session.commit()
    audit_req(
        request,
        "storage.update",
        "ok",
        userId=current_user.id,
        resourceId=save.id,
        size=size,
        checksum=body.checksum,
    )
    response_data = {"id": save.id, "updatedAt": save.updated_at.isoformat().replace("+00:00", "Z")}
    await global_idempotency_store.put_if_absent(
        idemp_key,
        {"fingerprint": fingerprint, "response": response_data},
        IDEMPOTENCY_TTL_SECONDS,
    )
    return ResponseEnvelope(ok=True, data=response_data)


@router.delete(
    "/saves/{save_id}", response_model=ResponseEnvelope[dict], responses={404: {"model": ErrorEnvelope}}
)
async def delete_save(
    save_id: str,
    request: Request,
    session: AsyncSession = Depends(get_session),
    current_user: UserOut = Depends(get_current_user),
    idempotency_key: str | None = Header(default=None, convert_underscores=False, alias="Idempotency-Key"),
):
    if not idempotency_key:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="VALIDATION_FAILED")
    await _rate_limit_or_raise(request, current_user.id)
    idemp_key = build_idempotency_key(
        current_user.id,
        "DELETE",
        request.url.path,
        idempotency_key,
    )
    cached = await global_idempotency_store.get(idemp_key)
    if cached:
        return ResponseEnvelope(ok=True, data=cached.get("response", {"ok": True}))
    stmt = select(Save).where(Save.id == save_id, Save.owner_id == current_user.id)
    result = await session.execute(stmt)
    save = result.scalar_one_or_none()
    if not save:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="NOT_FOUND")
    await session.delete(save)
    await session.commit()
    audit_req(request, "storage.delete", "ok", userId=current_user.id, resourceId=save_id)
    response_data = {"ok": True}
    await global_idempotency_store.put_if_absent(
        idemp_key,
        {"fingerprint": fingerprint_payload(save_id), "response": response_data},
        IDEMPOTENCY_TTL_SECONDS,
    )
    return ResponseEnvelope(ok=True, data=response_data)
