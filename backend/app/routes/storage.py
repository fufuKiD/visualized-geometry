from datetime import datetime
from fastapi import APIRouter, HTTPException, status
from ..schemas import (
    SaveCreateRequest,
    SaveUpdateRequest,
    SaveListResponse,
    SaveDetailResponse,
    SaveListItem,
    ResponseEnvelope,
    ErrorEnvelope,
)
from ..config import settings

router = APIRouter(prefix="/storage", tags=["storage"])


@router.get("/saves", response_model=ResponseEnvelope[SaveListResponse])
async def list_saves(cursor: str | None = None, pageSize: int = 20):
    return ResponseEnvelope(ok=True, data=SaveListResponse(items=[], nextCursor=None))


@router.post("/saves", response_model=ResponseEnvelope[dict], responses={400: {"model": ErrorEnvelope}, 413: {"model": ErrorEnvelope}, 409: {"model": ErrorEnvelope}})
async def create_save(body: SaveCreateRequest):
    if len(body.sceneJson.model_dump_json()) > settings.max_scene_bytes:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="PAYLOAD_TOO_LARGE")
    now = datetime.utcnow().isoformat() + "Z"
    return ResponseEnvelope(ok=True, data={"id": "save-1", "updatedAt": now})


@router.get("/saves/{save_id}", response_model=ResponseEnvelope[SaveDetailResponse], responses={404: {"model": ErrorEnvelope}})
async def get_save(save_id: str):
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="NOT_FOUND")


@router.put("/saves/{save_id}", response_model=ResponseEnvelope[dict], responses={400: {"model": ErrorEnvelope}, 409: {"model": ErrorEnvelope}, 413: {"model": ErrorEnvelope}})
async def update_save(save_id: str, body: SaveUpdateRequest):
    if len(body.sceneJson.model_dump_json()) > settings.max_scene_bytes:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="PAYLOAD_TOO_LARGE")
    now = datetime.utcnow().isoformat() + "Z"
    return ResponseEnvelope(ok=True, data={"id": save_id, "updatedAt": now})


@router.delete("/saves/{save_id}", response_model=ResponseEnvelope[dict], responses={404: {"model": ErrorEnvelope}})
async def delete_save(save_id: str):
    return {"ok": True}
