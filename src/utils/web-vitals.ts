/**
 * Real User Monitoring for Web Vitals.
 * Sends metrics to a configurable analytics endpoint.
 */

interface MetricData {
  name: string;
  value: number;
  id: string;
  rating: string;
  delta: number;
  entries?: unknown[];
  navigationType: string;
}

function sendToAnalytics(metric: MetricData) {
  const body = {
    name: metric.name,
    value: Math.round(metric.value),
    id: metric.id,
    rating: metric.rating,
    delta: Math.round(metric.delta * 1000) / 1000,
  };

  try {
    navigator.sendBeacon('/api/analytics', JSON.stringify(body));
  } catch {
    // Fallback: use fetch if sendBeacon is unavailable
    fetch('/api/analytics', {
      method: 'POST',
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => {});
  }
}

export function initWebVitals() {
  // We load the web-vitals library dynamically to avoid bundling it
  // unless the user explicitly installs it
  const script = document.createElement('script');
  script.src = 'https://unpkg.com/web-vitals@4/dist/web-vitals.iife.js';
  script.onload = function() {
    // @ts-ignore - web-vitals global
    if (typeof window.webVitals !== 'undefined') {
      // @ts-ignore
      const { onLCP, onCLS, onINP, onFCP, onTTFB } = window.webVitals;
      onLCP(sendToAnalytics);
      onCLS(sendToAnalytics);
      onINP(sendToAnalytics);
      onFCP(sendToAnalytics);
      onTTFB(sendToAnalytics);
    }
  };
  document.head.appendChild(script);
}
