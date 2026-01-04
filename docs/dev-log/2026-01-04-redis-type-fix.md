# 2026-01-04 修复 Redis 类型注解

## 背景
- `_get_redis` 的返回类型标注引用未定义的 `Redis`，可能导致模块加载 NameError。

## 变更
- `app/idempotency.py` 与 `app/rate_limit.py` 的 `_get_redis` 返回类型改为 `redis.Redis`。

## 影响
- 避免类型注解引发运行时错误，模块加载更稳定。

## 后续
- 按计划接通真实用户存储与 jti 吊销。
