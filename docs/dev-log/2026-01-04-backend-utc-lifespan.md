# 2026-01-04 backend UTC & error branches

## Done
- Added error-path coverage for storage auth/idempotency/validation (missing CSRF/cookie, missing idempotency key, checksum mismatch, payload > limit) to keep regressions visible.
- Switched FastAPI app to lifespan for startup/shutdown; ensure Redis clients use `aclose` to avoid warnings.
- Normalized timestamps to timezone-aware UTC at creation/update to match envelopes and auditing.
- Refreshed docs to mention auth rate-limit and lifespan wiring.

## Notes / follow-ups
- Remaining warnings: pydantic `Config` deprecation, Starlette `TestClient` cookie API deprecation, `HTTP_413` alias; to clean later.
- Frontend can rely on stable cursor pagination and UTC timestamps in storage responses.
