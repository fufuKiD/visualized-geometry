import hashlib
import json
from typing import Any


def body_fingerprint(body: Any) -> str:
    payload = json.dumps(body, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()
