# VCATBLOG

轻量静态博客系统，基于 Astro + Tailwind CSS，部署在 Cloudflare Pages。

## 技术栈

- **框架**: Astro 5.x
- **样式**: Tailwind CSS 3.x
- **内容**: Markdown + Astro Content Collections
- **部署**: GitHub Actions → Cloudflare Pages
- **评论**: Giscus (GitHub Discussions)
- **搜索**: Pagefind (构建时生成索引)
- **代码高亮**: Shiki (Astro 内置)
- **数学公式**: KaTeX (remark-math + rehype-katex)
- **Sitemap**: @astrojs/sitemap

## 项目结构

```
src/
├── components/     # Astro 组件
├── content/blog/   # 博客文章 (Markdown)
├── layouts/        # 页面布局
├── pages/          # 路由页面
├── styles/         # 全局样式
└── utils/          # 工具函数
```

## 常用命令

```bash
npm run dev      # 启动开发服务器
npm run build    # 构建 + Pagefind 索引
npm run preview  # 预览构建结果
```

## 写文章

在 `src/content/blog/` 下创建 `.md` 文件，frontmatter 格式：

```yaml
---
title: "文章标题"
description: "文章描述"
pubDate: 2026-06-07
tags: ["标签1", "标签2"]
cover: ""          # 可选，封面图 URL
draft: false       # true 为草稿，不会发布
---
```

## 部署

推送到 `main` 分支自动触发 GitHub Actions 构建并部署到 Cloudflare Pages。

需要配置 GitHub Secrets:
- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

## 代码风格

- 使用 TypeScript strict 模式
- 路径别名: `@/*` → `src/*`
- 组件使用 Astro 语法，脚本使用 `is:inline`
- 暗色模式使用 Tailwind `dark:` 前缀
