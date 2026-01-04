from datetime import datetime
from typing import Generic, List, Optional, TypeVar
from pydantic import BaseModel, Field

T = TypeVar("T")


class ResponseEnvelope(BaseModel, Generic[T]):
    ok: bool = True
    data: Optional[T] = None


class ErrorEnvelope(BaseModel):
    ok: bool = False
    code: str
    message: str


class UserOut(BaseModel):
    id: str
    name: str
    avatar: Optional[str] = None


class LoginRequest(BaseModel):
    username: str
    password: str


class RegisterRequest(BaseModel):
    username: str
    password: str
    name: Optional[str] = None


class LoginResponse(BaseModel):
    accessToken: str
    expiresIn: int
    user: UserOut


class RefreshResponse(BaseModel):
    accessToken: str
    expiresIn: int


class SceneJsonPoint(BaseModel):
    id: str
    label: str
    xExpr: Optional[str] = None
    yExpr: Optional[str] = None
    xValue: float
    yValue: float


class SceneJsonSegment(BaseModel):
    id: str
    p1Id: str
    p2Id: str
    label: Optional[str] = None


class SceneJsonCircle(BaseModel):
    id: str
    centerId: str
    radiusExpr: Optional[str] = None
    radiusValue: float = Field(ge=0)
    label: Optional[str] = None


class SceneJsonRelation(BaseModel):
    id: str
    type: str
    entities: List[str]
    source: Optional[str] = Field(default="deterministic")


class SceneJsonComposite(BaseModel):
    id: str
    type: str
    points: List[str]
    segments: List[str]
    relations: Optional[List[str]] = None


class SceneJson(BaseModel):
    version: str = Field(pattern="^VG_SCENE_V1$")
    points: List[SceneJsonPoint]
    segments: List[SceneJsonSegment]
    circles: List[SceneJsonCircle]
    relations: List[SceneJsonRelation]
    composites: List[SceneJsonComposite]


class SaveCreateRequest(BaseModel):
    name: str
    sceneJson: SceneJson
    version: int = Field(ge=0)
    clientId: str
    checksum: Optional[str] = None


class SaveUpdateRequest(SaveCreateRequest):
    expectedVersion: Optional[int] = Field(default=None, ge=0)


class SaveListItem(BaseModel):
    id: str
    name: str
    version: int
    updatedAt: datetime
    size: int


class SaveListResponse(BaseModel):
    items: List[SaveListItem]
    nextCursor: Optional[str] = None


class SaveDetailResponse(BaseModel):
    id: str
    name: str
    sceneJson: SceneJson
    version: int
    updatedAt: datetime
    size: int


class OkOnly(BaseModel):
    ok: bool = True


class AiRequest(BaseModel):
    prompt: str = Field(min_length=1)
    mode: Optional[str] = Field(default="reason")
    context: Optional[str] = Field(default=None, max_length=8000)


class AiResponse(BaseModel):
    content: str
    model: Optional[str] = None
    truncated: Optional[bool] = None
