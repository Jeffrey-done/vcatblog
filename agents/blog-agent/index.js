import OpenAI from 'openai';
import matter from 'gray-matter';
import simpleGit from 'simple-git';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const BLOG_DIR = path.join(ROOT, 'src/content/blog');
const git = simpleGit(ROOT);

const args = process.argv.slice(2);
const command = args[0];

// ---- config ----
// Agnes AI: free API, OpenAI-compatible
// Register at https://platform.agnes-ai.com to get your API key
// Set AGNES_API_KEY env var (or OPENAI_API_KEY as fallback)
const AGNES_BASE_URL = 'https://apihub.agnes-ai.com/v1';
const AGNES_MODEL = 'agnes-2.0-flash';

// ---- helpers ----

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\\w\\u4e00-\\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function listPosts() {
  const files = fs.readdirSync(BLOG_DIR).filter(f => f.endsWith('.md') || f.endsWith('.mdx'));
  return files.map(f => {
    const raw = fs.readFileSync(path.join(BLOG_DIR, f), 'utf-8');
    const { data } = matter(raw);
    return { file: f, ...data };
  });
}

function validateFrontmatter(data) {
  const errors = [];
  if (!data.title || typeof data.title !== 'string') errors.push('missing title');
  if (!data.description || typeof data.description !== 'string') errors.push('missing description');
  if (!data.pubDate) errors.push('missing pubDate');
  if (data.tags && !Array.isArray(data.tags)) errors.push('tags must be array');
  return errors;
}

// ---- AI generation ----

async function generatePost(topic, existingTags) {
  const apiKey = process.env.AGNES_API_KEY || process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error('[agent] error: set AGNES_API_KEY or OPENAI_API_KEY env var');
    console.error('[agent] register at https://platform.agnes-ai.com to get a free key');
    process.exit(1);
  }

  const client = new OpenAI({
    apiKey: apiKey,
    baseURL: AGNES_BASE_URL,
  });

  const tagHint = existingTags.length > 0 ? existingTags.join(', ') : '(none yet)';
  const systemPrompt = [
    'You are a blog writing agent for a Chinese-language tech blog called VCATBLOG.',
    'Write engaging, well-structured Markdown blog posts.',
    'Always respond with ONLY a valid JSON object (no markdown fences) with these keys:',
    '- title: string (Chinese title)',
    '- description: string (one-line Chinese summary, <100 chars)',
    '- tags: array of 2-5 Chinese tag strings',
    '- content: string (the full Markdown body, in Chinese)',
    '',
    'Rules for content:',
    '- Use ## and ### headings',
    '- Include practical code examples when relevant',
    '- Keep paragraphs concise',
    '- Aim for 800-1500 words',
    '- Write in a friendly, knowledgeable tone',
    '- Do NOT include frontmatter (---) in content',
    '- Do NOT include title as a heading in content (it goes in frontmatter)',
    '',
    'Existing tags in the blog (reuse when relevant): ' + tagHint,
  ].join('\n');

  console.log('[agent] calling ' + AGNES_MODEL + ' at ' + AGNES_BASE_URL + ' ...');

  const response = await client.chat.completions.create({
    model: AGNES_MODEL,
    temperature: 0.7,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: 'Write a blog post about: ' + topic },
    ],
  });

  const text = response.choices[0].message.content;

  // Try to parse JSON from response (handle markdown fences if present)
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    console.error('[agent] failed to extract JSON from response');
    console.error('[agent] raw response:', text.slice(0, 500));
    process.exit(1);
  }

  return JSON.parse(jsonMatch[0]);
}

// ---- commands ----

async function cmdGenerate(topic) {
  if (!topic) {
    console.error('Usage: blog-agent generate <topic>');
    process.exit(1);
  }

  console.log('[agent] generating post: "' + topic + '" ...');

  const posts = listPosts();
  const existingTags = [...new Set(posts.flatMap(p => p.tags || []))];

  const result = await generatePost(topic, existingTags);
  const slug = slugify(result.title || topic);
  const filename = slug + '.md';

  const filepath = path.join(BLOG_DIR, filename);
  if (fs.existsSync(filepath)) {
    console.error('[agent] file already exists: ' + filename);
    process.exit(1);
  }

  const frontmatter = {
    title: result.title,
    description: result.description,
    pubDate: today(),
    tags: result.tags || [],
    cover: '',
    draft: false,
  };

  const fmErrors = validateFrontmatter(frontmatter);
  if (fmErrors.length) {
    console.error('[agent] frontmatter validation failed:', fmErrors);
    process.exit(1);
  }

  const fileContent = matter.stringify(result.content || '', frontmatter);
  fs.writeFileSync(filepath, fileContent, 'utf-8');

  console.log('[agent] created: src/content/blog/' + filename);
  console.log('[agent] title: ' + frontmatter.title);
  console.log('[agent] tags: ' + frontmatter.tags.join(', '));

  // auto-commit
  await git.add('src/content/blog/' + filename);
  await git.commit('post: ' + frontmatter.title);
  console.log('[agent] committed to git');

  return filename;
}

async function cmdList() {
  const posts = listPosts();
  if (!posts.length) {
    console.log('[agent] no posts found');
    return;
  }
  console.log('[agent] ' + posts.length + ' posts:\n');
  for (const p of posts) {
    const draft = p.draft ? ' [draft]' : '';
    const tags = (p.tags || []).join(', ');
    console.log('  ' + p.file + draft);
    console.log('    title: ' + p.title);
    console.log('    date:  ' + p.pubDate);
    console.log('    tags:  ' + tags);
    console.log();
  }
}

async function cmdEdit(slug, field, ...valueParts) {
  if (!slug || !field) {
    console.error('Usage: blog-agent edit <slug> <field> <value>');
    console.error('Fields: title, description, tags, draft');
    process.exit(1);
  }

  const files = fs.readdirSync(BLOG_DIR).filter(f => f.includes(slug));
  if (!files.length) {
    console.error('[agent] no post matching slug: ' + slug);
    process.exit(1);
  }

  const filepath = path.join(BLOG_DIR, files[0]);
  const raw = fs.readFileSync(filepath, 'utf-8');
  const parsed = matter(raw);

  const value = valueParts.join(' ');

  if (field === 'tags') {
    parsed.data.tags = value.split(',').map(t => t.trim()).filter(Boolean);
  } else if (field === 'draft') {
    parsed.data.draft = value === 'true';
  } else {
    parsed.data[field] = value;
  }

  const updated = matter.stringify(parsed.content, parsed.data);
  fs.writeFileSync(filepath, updated, 'utf-8');

  await git.add(filepath);
  await git.commit('edit(' + field + '): ' + slug);
  console.log('[agent] updated ' + field + ' in ' + files[0]);
}

async function cmdCheck() {
  const posts = listPosts();
  let issues = 0;

  for (const p of posts) {
    const errors = validateFrontmatter(p);
    if (errors.length) {
      console.log('[issue] ' + p.file + ': ' + errors.join(', '));
      issues++;
    }
  }

  if (issues === 0) {
    console.log('[agent] all posts pass validation');
  } else {
    console.log('[agent] ' + issues + ' post(s) have issues');
  }
}

async function cmdPush() {
  console.log('[agent] pushing to remote...');
  await git.push();
  console.log('[agent] pushed');
}

// ---- main ----

async function main() {
  switch (command) {
    case 'generate':
    case 'gen':
    case 'new':
      await cmdGenerate(args.slice(1).join(' '));
      break;
    case 'list':
    case 'ls':
      await cmdList();
      break;
    case 'edit':
      await cmdEdit(args[1], args[2], ...args.slice(3));
      break;
    case 'check':
      await cmdCheck();
      break;
    case 'push':
      await cmdPush();
      break;
    default:
      console.log('VCATBLOG Blog Agent (powered by Agnes AI - free)');
      console.log('');
      console.log('Usage:');
      console.log('  npm run blog:generate -- <topic>     Generate a new post with AI');
      console.log('  npm run blog:list                    List all posts');
      console.log('  npm run blog -- edit <slug> <field> <value>');
      console.log('  npm run blog:check                   Validate all posts');
      console.log('  npm run blog:push                    Push to remote (triggers deploy)');
      console.log('');
      console.log('Config:');
      console.log('  Set AGNES_API_KEY env var (get one free at https://platform.agnes-ai.com)');
      console.log('  Model: ' + AGNES_MODEL + ' @ ' + AGNES_BASE_URL);
      console.log();
  }
}

main().catch(err => {
  console.error('[agent] error:', err.message);
  process.exit(1);
});
