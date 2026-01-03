from datetime import datetime, timezone
from typing import Optional
from sqlmodel import Field, SQLModel


class User(SQLModel, table=True):
    id: str = Field(primary_key=True)
    username: str = Field(index=True, unique=True)
    name: str
    avatar: Optional[str] = None
    password_hash: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class Save(SQLModel, table=True):
    id: str = Field(primary_key=True)
    owner_id: str = Field(index=True)
    name: str
    version: int = Field(default=0, ge=0)
    scene_json: str
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    size: int = Field(default=0, ge=0)
    checksum: Optional[str] = None
    client_id: Optional[str] = None
