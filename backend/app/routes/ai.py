import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from ..schemas import AiRequest, AiResponse, ResponseEnvelope, ErrorEnvelope, UserOut
from ..config import settings
from ..auth_deps import get_current_user
from ..logging_utils import audit_req
from ..rate_limit import global_rate_limiter, bucket_id

router = APIRouter(prefix="/ai", tags=["ai"])


async def _call_model(prompt: str, mode: str | None, context: str | None) -> str:
    if not settings.ai_api_key:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="SERVER_ERROR")
    headers = {"Authorization": f"Bearer {settings.ai_api_key}"}
    payload = {
        "model": settings.ai_model,
        "messages": [
            {"role": "system", "content": "You are a helpful geometry assistant."},
            {"role": "user", "content": prompt if not context else f"Context:\n{context}\n\nQuestion:\n{prompt}"},
        ],
    }
    if mode:
        payload["mode"] = mode
    try:
        async with httpx.AsyncClient(base_url=settings.ai_api_base, timeout=settings.ai_timeout_seconds) as client:
            resp = await client.post("/v1/chat/completions", headers=headers, json=payload)
            if resp.status_code >= 500:
                raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="SERVER_ERROR")
            if resp.status_code == 401:
                raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="SERVER_ERROR")
            if resp.status_code >= 400:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="VALIDATION_FAILED")
            data = resp.json()
            choices = data.get("choices") or []
            if not choices:
                raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="SERVER_ERROR")
            message = choices[0].get("message", {})
            content = message.get("content", "").strip()
            return content
    except HTTPException:
        raise
    except httpx.TimeoutException:
        raise HTTPException(status_code=status.HTTP_504_GATEWAY_TIMEOUT, detail="SERVER_ERROR")
    except Exception:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="SERVER_ERROR")


@router.post("/ask", response_model=ResponseEnvelope[AiResponse], responses={401: {"model": ErrorEnvelope}, 429: {"model": ErrorEnvelope}})
async def ask_ai(
    body: AiRequest,
    request: Request,
    current_user: UserOut = Depends(get_current_user),
):
    prompt = body.prompt.strip()
    if not prompt:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="VALIDATION_FAILED")

    rate_limit = await global_rate_limiter.hit(bucket_id("ai-user", current_user.id), limit=settings.ai_rate_limit_per_minute, window_seconds=60)
    if rate_limit > 0:
        headers = {"Retry-After": str(rate_limit)}
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="RATE_LIMITED", headers=headers)

    truncated = False
    max_len = settings.ai_max_prompt_chars
    if len(prompt) > max_len:
        prompt = prompt[:max_len]
        truncated = True
    context = body.context
    if context and len(context) > max_len:
        context = context[:max_len]
        truncated = True

    content = await _call_model(prompt, body.mode, context)
    audit_req(
        request,
        "ai.ask",
        "ok",
        userId=current_user.id,
        promptLen=len(body.prompt),
        contextLen=len(body.context) if body.context else 0,
        truncated=truncated,
    )
    return ResponseEnvelope(ok=True, data=AiResponse(content=content, model=settings.ai_model, truncated=truncated))
*** End File