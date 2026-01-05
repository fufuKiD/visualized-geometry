from pydantic import Field, ConfigDict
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

    # Default local dev origins; override via CORS_ORIGINS env
    cors_origins: List[str] = Field(
        default_factory=lambda: ["http://localhost:5173", "http://127.0.0.1:5173"],
        validation_alias="CORS_ORIGINS",
    )

    ai_api_key: str | None = Field(default=None, validation_alias="AI_API_KEY")
    ai_api_base: str = Field("https://api.openai.com", validation_alias="AI_API_BASE")
    ai_model: str = Field("gpt-4o-mini", validation_alias="AI_MODEL")
    ai_timeout_seconds: int = Field(20, validation_alias="AI_TIMEOUT_SECONDS")
    ai_rate_limit_per_minute: int = Field(10, validation_alias="AI_RATE_LIMIT_PER_MINUTE")
    ai_max_prompt_chars: int = Field(4000, validation_alias="AI_MAX_PROMPT_CHARS")

    max_scene_bytes: int = Field(1_048_576, validation_alias="MAX_SCENE_BYTES")
    max_saves_per_user: int = Field(100, validation_alias="MAX_SAVES_PER_USER")
    max_total_bytes_per_user: int = Field(52_428_800, validation_alias="MAX_TOTAL_BYTES_PER_USER")

    model_config = ConfigDict(env_file=".env", env_file_encoding="utf-8", case_sensitive=False)


settings = Settings()
