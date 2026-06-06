export function formatDate(date: Date): string {
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function formatDateShort(date: Date): string {
  return date.toLocaleDateString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
  });
}

export function groupByYear(posts: { data: { pubDate: Date } }[]) {
  const groups: Record<number, typeof posts> = {};
  for (const post of posts) {
    const year = post.data.pubDate.getFullYear();
    if (!groups[year]) groups[year] = [];
    groups[year].push(post);
  }
  return Object.entries(groups)
    .sort(([a], [b]) => Number(b) - Number(a))
    .map(([year, posts]) => ({ year: Number(year), posts }));
}
