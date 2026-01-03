import json
import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from uuid import uuid4


def setup_logging() -> None:
    logging.basicConfig(level=logging.INFO, format="%(message)s")


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def audit(event: str, result: str, **fields: Any) -> None:
    payload: Dict[str, Any] = {
        "ts": _utc_now_iso(),
        "event": event,
        "result": result,
    }
    payload.update({k: v for k, v in fields.items() if v is not None})
    logging.info(json.dumps(payload, separators=(",", ":")))


def gen_request_id() -> str:
    return str(uuid4())
