import hashlib
import json
from datetime import datetime
from uuid import uuid4
from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import select, func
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
from ..logging_utils import audit

router = APIRouter(prefix="/storage", tags=["storage"])


def _size_bytes(scene_json_obj: dict) -> int:
    payload = json.dumps(scene_json_obj, separators=(",", ":"), sort_keys=True)
    return len(payload.encode("utf-8"))


def _checksum(scene_json_obj: dict) -> str:
    payload = json.dumps(scene_json_obj, separators=(",", ":"), sort_keys=True)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


async def _ensure_quota(session: AsyncSession, owner_id: str, new_size: int) -> None:
    # count and sum size for the user
    stmt = select(func.count(Save.id), func.coalesce(func.sum(Save.size), 0)).where(Save.owner_id == owner_id)
    result = await session.execute(stmt)
    count, total_size = result.one()
    if count >= settings.max_saves_per_user:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="PAYLOAD_TOO_LARGE")
    if total_size + new_size > settings.max_total_bytes_per_user:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="PAYLOAD_TOO_LARGE")


@router.get("/saves", response_model=ResponseEnvelope[SaveListResponse])
async def list_saves(
    cursor: str | None = None,
    pageSize: int = 20,
    session: AsyncSession = Depends(get_session),
    current_user: UserOut = Depends(get_current_user),
):
    # naive cursor as offset integer for now
    offset = int(cursor) if cursor else 0
    page_size = min(max(pageSize, 1), 100)
    stmt = (
        select(Save)
        .where(Save.owner_id == current_user.id)
        .order_by(Save.updated_at.desc(), Save.id.desc())
        .offset(offset)
        .limit(page_size + 1)
    )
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
    next_cursor = str(offset + page_size) if has_more else None
    return ResponseEnvelope(ok=True, data=SaveListResponse(items=items, nextCursor=next_cursor))


@router.post(
    "/saves",
    response_model=ResponseEnvelope[dict],
    responses={400: {"model": ErrorEnvelope}, 413: {"model": ErrorEnvelope}, 409: {"model": ErrorEnvelope}},
)
async def create_save(
    body: SaveCreateRequest,
    session: AsyncSession = Depends(get_session),
    current_user: UserOut = Depends(get_current_user),
    idempotency_key: str | None = Header(default=None, convert_underscores=False, alias="Idempotency-Key"),
):
    if not idempotency_key:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="VALIDATION_FAILED")
    payload_dict = body.sceneJson.model_dump()
    size = _size_bytes(payload_dict)
    if size > settings.max_scene_bytes:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="PAYLOAD_TOO_LARGE")
    if body.checksum:
        if _checksum(payload_dict) != body.checksum:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="VALIDATION_FAILED")
    await _ensure_quota(session, current_user.id, size)
    now = datetime.utcnow()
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
    audit(
        "storage.create",
        "ok",
        userId=current_user.id,
        resourceId=save.id,
        size=size,
        checksum=body.checksum,
    )
    return ResponseEnvelope(ok=True, data={"id": save.id, "updatedAt": now.isoformat() + "Z"})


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
    session: AsyncSession = Depends(get_session),
    current_user: UserOut = Depends(get_current_user),
    idempotency_key: str | None = Header(default=None, convert_underscores=False, alias="Idempotency-Key"),
):
    if not idempotency_key:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="VALIDATION_FAILED")
    payload_dict = body.sceneJson.model_dump()
    size = _size_bytes(payload_dict)
    if size > settings.max_scene_bytes:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="PAYLOAD_TOO_LARGE")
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
    save.updated_at = datetime.utcnow()
    await session.commit()
    audit(
        "storage.update",
        "ok",
        userId=current_user.id,
        resourceId=save.id,
        size=size,
        checksum=body.checksum,
    )
    return ResponseEnvelope(ok=True, data={"id": save.id, "updatedAt": save.updated_at.isoformat() + "Z"})


@router.delete(
    "/saves/{save_id}", response_model=ResponseEnvelope[dict], responses={404: {"model": ErrorEnvelope}}
)
async def delete_save(
    save_id: str,
    session: AsyncSession = Depends(get_session),
    current_user: UserOut = Depends(get_current_user),
):
    stmt = select(Save).where(Save.id == save_id, Save.owner_id == current_user.id)
    result = await session.execute(stmt)
    save = result.scalar_one_or_none()
    if not save:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="NOT_FOUND")
    await session.delete(save)
    await session.commit()
    audit("storage.delete", "ok", userId=current_user.id, resourceId=save_id)
    return {"ok": True}
