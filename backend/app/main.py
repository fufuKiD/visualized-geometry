from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from starlette.middleware.base import BaseHTTPMiddleware
from starlette import status
from contextlib import asynccontextmanager
from .config import settings
from .routes import auth, storage
from .routes import ai
from .schemas import ErrorEnvelope
from .deps import init_db, engine
from .idempotency import global_idempotency_store
from .rate_limit import global_rate_limiter
from .session_store import global_refresh_token_store
from .logging_utils import setup_logging, gen_request_id
from .auth_middleware import AuthMiddleware


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("Content-Security-Policy", "default-src 'self'")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "same-origin")
        return response


class RequestContextMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        request.state.request_id = gen_request_id()
        request.state.client_ip = request.client.host if request.client else None
        request.state.user_agent = request.headers.get("user-agent")
        response = await call_next(request)
        response.headers.setdefault("X-Request-Id", request.state.request_id)
        return response


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield
    await engine.dispose()
    await global_idempotency_store.close()
    await global_rate_limiter.close()
    await global_refresh_token_store.close()


def create_app() -> FastAPI:
    app = FastAPI(title="Visualized Geometry API", version="1.0.0", lifespan=lifespan)
    setup_logging()

    app.add_middleware(GZipMiddleware, minimum_size=500)
    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(RequestContextMiddleware)
    app.add_middleware(AuthMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(request: Request, exc: RequestValidationError):
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content=ErrorEnvelope(ok=False, code="VALIDATION_FAILED", message=str(exc)).model_dump(),
        )

    @app.exception_handler(HTTPException)
    async def http_exception_handler(request: Request, exc: HTTPException):
        detail = exc.detail if isinstance(exc.detail, str) else "SERVER_ERROR"
        return JSONResponse(
            status_code=exc.status_code,
            content=ErrorEnvelope(ok=False, code=detail, message=detail).model_dump(),
        )

    @app.exception_handler(Exception)
    async def general_exception_handler(request: Request, exc: Exception):
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content=ErrorEnvelope(ok=False, code="SERVER_ERROR", message="internal error").model_dump(),
        )

    app.include_router(auth.router)
    app.include_router(storage.router)
    app.include_router(ai.router)

    @app.get("/health")
    async def health():
        return {"ok": True, "data": {"status": "up"}}

    return app


app = create_app()
