# Telegram + AI 发布方案

## 为什么采用 GitHub 作为内容数据库

当前博客使用 Astro Content Collections 从 `src/content/blog` 构建静态页面。Cloudflare Worker 不能直接修改 Pages 构建产物，因此机器人把确认后的文章提交回 GitHub，由已有的 GitHub Actions 负责构建和发布。这样保留了 Markdown、Git 历史、回滚能力和现有页面，不需要把整站改成动态数据库。

## 已实现的 MVP

- `/new 主题`：调用 Cloudflare Workers AI 生成中文 Markdown 草稿
- Telegram 私聊预览草稿
- `/publish`：二次确认后写入博客仓库
- `/cancel`：删除待发布草稿
- 管理员 chat ID 白名单和 Telegram webhook secret
- KV 保存草稿，24 小时过期
- GitHub Actions 自动触发 Cloudflare Pages 部署

入口代码在 `worker/src/index.js`，部署说明在 `worker/README.md`。

## 推荐的后续扩展

1. 增加 `/edit`、`/rewrite`、`/translate`，让 AI 基于待发布草稿局部修改。
2. 增加 `draft`、`scheduled`、`published` 三种状态，支持 `/schedule 2026-08-01 主题`；定时发布可用 Worker Cron + KV/D1。
3. 增加图片流程：AI 只生成封面提示词，图片存 R2，Markdown frontmatter 写入 URL。
4. 增加链接检查、代码块检查、敏感词检查和重复标题检查，检查不通过时只能保存草稿。
5. 多作者场景改用 D1 保存用户、草稿和审计记录；仍可由一个发布 Worker 提交 Markdown。
6. AI 调用抽象成 provider：默认 Workers AI，额度不足时切换到 OpenAI-compatible API，并用 AI Gateway 做缓存和用量观察。

## 免费优先的成本边界

最小部署只需要 Cloudflare Pages、Worker、KV、Workers AI、Telegram 和 GitHub。个人博客低频使用时可以维持在免费额度内；免费额度、模型和 GitHub Actions 分钟数会变化，部署前以各平台当前控制台为准。机器人不应把 API key 放在前端或仓库变量中，全部放进 Worker Secrets。
