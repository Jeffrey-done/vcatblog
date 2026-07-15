# VCATBLOG Telegram 发布机器人

## 工作流

`/new 主题` -> Cloudflare Workers AI 生成草稿 -> Telegram 预览 -> `/publish` -> GitHub Contents API 提交 Markdown -> GitHub Actions -> Cloudflare Pages。

机器人只允许 `TELEGRAM_ADMIN_CHAT_ID` 使用，草稿保存在 KV，24 小时后自动过期。

## 部署

1. 在 Cloudflare 创建一个 KV namespace，把 ID 填入 `wrangler.toml`。
2. 在 GitHub 创建 Fine-grained token，仅授予目标仓库 `Contents: Read and write`。
3. 安装并登录 Wrangler：`cd worker && npm install && npx wrangler login`。
4. 设置变量：

```bash
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
npx wrangler secret put TELEGRAM_ADMIN_CHAT_ID
npx wrangler secret put GITHUB_TOKEN
npx wrangler secret put GITHUB_REPO
npx wrangler deploy
```

5. 设置 Telegram webhook（把 URL 和 secret 替换成实际值）：

```bash
curl "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook?url=https://<WORKER_DOMAIN>/telegram/webhook&secret_token=<WEBHOOK_SECRET>"
```

免费层说明：Pages、Worker 基础请求、KV 小量状态和 GitHub Actions 通常足够个人博客使用；Workers AI 的免费额度和模型可用性以 Cloudflare 控制台当前显示为准，超出后可把 AI 调用替换为任意 OpenAI-compatible API。
