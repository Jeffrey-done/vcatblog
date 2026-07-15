import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwind from '@astrojs/tailwind';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

export default defineConfig({
  site: 'https://vcatblog.pages.dev',
  trailingSlash: 'ignore',
  compressHTML: true,
  integrations: [
    mdx(),
    sitemap(),
    tailwind(),
  ],
  markdown: {
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeKatex],
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      wrap: true,
    },
    syntaxHighlight: 'shiki',
  },
  build: {
    // Optimize asset handling
    assetsPrefix: true,
    // Minify HTML, CSS, JS
    minify: {
      collapseWhitespace: true,
    },
  },
});
