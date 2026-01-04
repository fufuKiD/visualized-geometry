# 2026-01-04 接通 DB 登录与 refresh jti 吊销

## 背景
- 认证此前使用 demo 账号硬编码，未校验密码哈希，也未真正吊销 refresh jti。

## 变更
- 登录改为按用户名从 DB 查用户并校验密码哈希，用户名小写规范化后参与限流桶。
- refresh 流程校验 jti 是否在允许列表，不在则返回过期；旋转时记录新 jti 并吊销旧 jti；登出会吊销当前 refresh。
- 新增 refresh session store（Redis 优先，连接失败回退内存），应用 lifespan 关闭。
- 测试装置自动插入 demo 用户并重置 refresh store，适配 DB 登录链路。

## 影响
- 认证链路与 README 描述对齐：真实用户表+密码哈希+refresh jti 吊销。
- 测试使用真实链路，可覆盖 jti 允许/吊销逻辑。

## 后续
- 继续完善迁移脚本与配置样例，补充更多登录/刷新异常用例测试。

## 追加：DB 初始化与种子脚本（Step 3）
- 新增 `python -m app.bootstrap` 一键初始化表并可选种子 demo 用户（默认用户名/密码均为 demo，可通过 `--demo-password` 覆盖，`--skip-seed` 可跳过）。
- 连接串示例更新：`postgresql+asyncpg://user:pass@host:5432/dbname?sslmode=require&channel_binding=require`，对齐 Neon 需求。
- `.env.example` 保持 serverless Postgres 默认，提示 channel_binding 必填。
- 后续：把 bootstrap 挂到 CI/部署前置钩子，增加基础迁移/种子验证用例。
