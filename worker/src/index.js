const MAX_TOPIC_LENGTH = 500;
const MAX_TELEGRAM_MESSAGE = 3900;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/') {
      return json({ ok: true, service: 'vcatblog-telegram-bot' });
    }

    if (request.method !== 'POST' || url.pathname !== '/telegram/webhook') {
      return new Response('Not found', { status: 404 });
    }

    if (env.TELEGRAM_WEBHOOK_SECRET) {
      const supplied = request.headers.get('X-Telegram-Bot-Api-Secret-Token');
      if (supplied !== env.TELEGRAM_WEBHOOK_SECRET) return new Response('Unauthorized', { status: 401 });
    }

    const update = await request.json();
    const message = update.message;
    if (!message?.chat?.id || !message.text) return json({ ok: true });

    const chatId = String(message.chat.id);
    if (String(env.TELEGRAM_ADMIN_CHAT_ID) !== chatId) return json({ ok: true });

    const text = message.text.trim();
    const command = text.split(/\s+/)[0].toLowerCase();
    const argument = text.slice(command.length).trim();

    try {
      if (command === '/start' || command === '/help') {
        await sendMessage(env, chatId, helpText());
      } else if (command === '/new' || command === '/generate') {
        await generateDraft(env, chatId, argument);
      } else if (command === '/publish') {
        await publishDraft(env, chatId);
      } else if (command === '/cancel') {
        await env.BOT_KV.delete(pendingKey(chatId));
        await sendMessage(env, chatId, '已取消待发布草稿。');
      } else {
        await sendMessage(env, chatId, '使用 /new 主题 生成文章，确认后发送 /publish 发布。');
      }
    } catch (error) {
      console.error(error);
      await sendMessage(env, chatId, `处理失败：${error.message || '未知错误'}`);
    }

    return json({ ok: true });
  },
};

async function generateDraft(env, chatId, topic) {
  if (!topic) throw new Error('请提供主题，例如：/new Cloudflare Workers 入门');
  if (topic.length > MAX_TOPIC_LENGTH) throw new Error(`主题不能超过 ${MAX_TOPIC_LENGTH} 个字符`);

  await sendMessage(env, chatId, '正在生成草稿，请稍等……');
  const response = await env.AI.run(env.AI_MODEL || '@cf/meta/llama-3.1-8b-instruct', {
    messages: [
      { role: 'system', content: systemPrompt() },
      { role: 'user', content: `请围绕这个主题写一篇文章：${topic}` },
    ],
    max_tokens: 1800,
  });

  const post = parsePost(response?.response || response?.result || response);
  const draft = { ...post, topic, slug: slugify(post.title), createdAt: new Date().toISOString() };
  await env.BOT_KV.put(pendingKey(chatId), JSON.stringify(draft), { expirationTtl: 86400 });
  await sendMessage(env, chatId, formatDraft(draft));
}

async function publishDraft(env, chatId) {
  const raw = await env.BOT_KV.get(pendingKey(chatId));
  if (!raw) throw new Error('没有待发布草稿，请先发送 /new 主题');
  const draft = JSON.parse(raw);
  const filename = `${draft.slug || slugify(draft.title)}.md`;
  const path = `src/content/blog/${filename}`;
  const content = makeMarkdown(draft);

  const result = await githubRequest(env, `/repos/${env.GITHUB_REPO}/contents/${path}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: `post: ${draft.title}`,
      content: base64(content),
      branch: env.GITHUB_BRANCH || 'main',
    }),
  });

  await env.BOT_KV.delete(pendingKey(chatId));
  await sendMessage(env, chatId, `已发布：${draft.title}\n文件：${path}\nGitHub 已触发 Cloudflare Pages 构建。`);
  return result;
}

function systemPrompt() {
  return [
    '你是 VCATBLOG 的中文技术博客编辑。只输出 JSON，不要 Markdown 代码围栏。',
    'JSON 字段必须是 title、description、tags、content。',
    'title 是简洁中文标题；description 不超过 100 字；tags 是 2 到 5 个字符串；content 是完整 Markdown 正文。',
    '正文使用 ##/### 标题，适合实际阅读，必要时包含代码示例；不要写 frontmatter，不要在正文重复标题。',
  ].join('\n');
}

function parsePost(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('AI 返回格式不正确，请重试');
  const post = JSON.parse(match[0]);
  if (!post.title || !post.description || !post.content || !Array.isArray(post.tags)) {
    throw new Error('AI 返回内容缺少必要字段，请重试');
  }
  return { title: String(post.title), description: String(post.description), tags: post.tags.map(String), content: String(post.content) };
}

function makeMarkdown(post) {
  const tags = post.tags.map((tag) => `"${String(tag).replaceAll('"', '\\"')}"`).join(', ');
  return `---\ntitle: "${yaml(post.title)}"\ndescription: "${yaml(post.description)}"\npubDate: ${new Date().toISOString().slice(0, 10)}\ntags: [${tags}]\ncover: ""\ndraft: false\n---\n\n${post.content.trim()}\n`;
}

function yaml(value) {
  return String(value).replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', ' ');
}

function formatDraft(post) {
  return `草稿已生成：\n\n标题：${post.title}\n简介：${post.description}\n标签：${post.tags.join('、')}\n\n${post.content.slice(0, 2600)}\n\n确认发布请发送 /publish；放弃请发送 /cancel。`;
}

function helpText() {
  return ['VCATBLOG 发布机器人', '', '/new 主题 生成 AI 草稿', '/publish 发布最近一篇草稿', '/cancel 删除最近一篇草稿', '/help 查看帮助'].join('\n');
}

async function sendMessage(env, chatId, text) {
  const chunks = text.match(new RegExp(`[\\s\\S]{1,${MAX_TELEGRAM_MESSAGE}}`, 'g')) || [''];
  for (const chunk of chunks) {
    await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chatId, text: chunk }),
    });
  }
}

async function githubRequest(env, path, init) {
  const response = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${env.GITHUB_TOKEN}`, 'X-GitHub-Api-Version': '2022-11-28', ...(init.headers || {}) },
  });
  if (!response.ok) throw new Error(`GitHub API ${response.status}: ${await response.text()}`);
  return response.json();
}

function pendingKey(chatId) { return `pending:${chatId}`; }
function base64(value) { return btoa(unescape(encodeURIComponent(value))); }
function json(value, init = {}) { return new Response(JSON.stringify(value), { ...init, headers: { 'Content-Type': 'application/json', ...(init.headers || {}) } }); }
function slugify(value) { return String(value).toLowerCase().replace(/[^\w\u4e00-\u9fff]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || `post-${Date.now()}`; }
