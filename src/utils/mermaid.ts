/**
 * Lazy-render Mermaid diagrams in the page.
 * Call this after the DOM is ready on post pages.
 */
export async function initMermaid() {
  const diagrams = document.querySelectorAll('.language-mermaid');
  if (diagrams.length === 0) return;

  // Only render diagrams that are near the viewport
  const nearViewport = Array.from(diagrams).filter(function(el) {
    const rect = el.getBoundingClientRect();
    return rect.top < window.innerHeight + 400;
  });

  if (nearViewport.length === 0) return;

  try {
    const mermaid = await import('mermaid');
    mermaid.default.initialize({ startOnLoad: false });
    for (const el of nearViewport) {
      try {
        const id = 'mermaid-' + Math.random().toString(36).slice(2, 10);
        const { svg } = await mermaid.default.render(id, el.textContent);
        const wrapper = document.createElement('div');
        wrapper.className = 'mermaid-diagram';
        wrapper.innerHTML = svg;
        el.replaceWith(wrapper);
      } catch (e) {
        console.warn('Mermaid render failed:', e);
      }
    }
  } catch (e) {
    console.warn('Mermaid load failed:', e);
  }
}

/**
 * Set up IntersectionObserver to lazily render Mermaid diagrams
 * as they scroll into view.
 */
export function observeMermaid() {
  const observer = new IntersectionObserver(function(entries) {
    entries.forEach(function(entry) {
      if (entry.isIntersecting) {
        entry.target.classList.remove('language-mermaid');
        const div = document.createElement('div');
        div.className = 'mermaid-diagram';
        div.textContent = entry.target.textContent;
        entry.target.replaceWith(div);
        observer.unobserve(entry.target);
      }
    });
  }, { rootMargin: '200px' });

  document.querySelectorAll('.language-mermaid').forEach(function(el) {
    observer.observe(el);
  });
}
