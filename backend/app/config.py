from pydantic import Field
from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    app_env: str = Field("dev", validation_alias="APP_ENV")
    jwt_secret: str = Field(..., validation_alias="JWT_SECRET")
    jwt_alg: str = Field("HS256", validation_alias="JWT_ALG")
    access_ttl_seconds: int = Field(1800, validation_alias="ACCESS_TTL_SECONDS")
    refresh_ttl_seconds: int = Field(2_592_000, validation_alias="REFRESH_TTL_SECONDS")
    csrf_secret: str = Field(..., validation_alias="CSRF_SECRET")

    database_url: str = Field(..., validation_alias="DATABASE_URL")
    redis_url: str = Field(..., validation_alias="REDIS_URL")

    cors_origins: List[str] = Field(default_factory=list, validation_alias="CORS_ORIGINS")

    max_scene_bytes: int = Field(1_048_576, validation_alias="MAX_SCENE_BYTES")
    max_saves_per_user: int = Field(100, validation_alias="MAX_SAVES_PER_USER")
    max_total_bytes_per_user: int = Field(52_428_800, validation_alias="MAX_TOTAL_BYTES_PER_USER")

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        case_sensitive = False


settings = Settings()
