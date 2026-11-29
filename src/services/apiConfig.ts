declare global {
  interface Window {
    __CHARMA_API_BASE__?: string;
  }
}

function getApiBase(): string {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    // Always use same-origin /api paths when running locally or on the hosted AI Studio / Cloud Run service
    if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.run.app')) {
      return '';
    }
    if (typeof window.__CHARMA_API_BASE__ === 'string' && window.__CHARMA_API_BASE__.trim()) {
      return window.__CHARMA_API_BASE__.trim().replace(/\/+$/, '');
    }
  }
  return (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
}

export function apiUrl(path: string): string {
  const base = getApiBase();
  if (!base) return path;
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export function rewriteApiAssetUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('/api/')) {
    return apiUrl(url);
  }
  return url;
}
