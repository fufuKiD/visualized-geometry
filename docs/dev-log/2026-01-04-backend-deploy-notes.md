# 2026-01-04 后端部署与运维指引

## 背景
- 前端 AI 调用已下沉到后端，需要给出安全的部署与运维指引，避免随意放开 CORS 或暴露 Key。

## 要点
- 平台：推荐 AWS Lambda + API Gateway（HTTP API），或 Cloudflare Workers/Pages Functions；全程 HTTPS。
- 环境：使用 `.env` 提供数据库/Redis/AI Key；`CORS_ORIGINS` 仅允许可信前端域（不要使用 *）。
- 安全：FastAPI 已内置安全头中间件；网关层可加 WAF 与速率限制；保持 HttpOnly/Secure refresh cookie 配置。
- 打包：`pip install -r requirements.txt --target build/`，连同 `app/` 打包 zip 部署；Workers 用 `wrangler`，将密钥写入 Secrets。
- 运行：建议开启最小并发/预热以降低冷启动；监控 4xx/5xx 与速率限制命中。

## 变更
- README 增加“部署与运维”小节，强调安全头、CORS、打包与冷启动策略。

## 后续
- 如需自动化：可补充 GitHub Actions 打包并发布到目标平台；接入集中式日志和告警。